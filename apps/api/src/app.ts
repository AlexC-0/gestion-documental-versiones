import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import staticPlugin from '@fastify/static';
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { z } from 'zod';
import type { Config } from './config.js';
import { HttpError } from './errors.js';
import { csrf,equal,sha256,token,verifyPassword } from './security.js';
import { receiveUpload,MAX_FILE } from './uploads.js';
import {createRevision,history} from './revisions.js';
import {activity} from './activity.js';
import {editMetadata,metadataSchema,filtersSchema} from './metadata.js';
import {listAccess,setAccess} from './access.js';
import {visibleDocument,requirePermission} from './authorization.js';
import { audit,createDocument,download,metadataSQL,type Actor } from './documents.js';
declare module 'fastify' { interface FastifyRequest { actor:Actor|null; correlation:string } }
const uuid=z.uuid();
const loginSchema=z.object({username:z.string().min(1).max(80),password:z.string().min(1).max(256)}).strict();
export async function buildApp(cfg:Config) {
 const pool=new pg.Pool({connectionString:cfg.databaseUrl,max:10});
 const identity=(await pool.query(`SELECT current_database() db,current_user usr,
  (SELECT project FROM p13.project_identity LIMIT 1) project,
  (SELECT rolsuper OR rolcreatedb OR rolcreaterole FROM pg_roles WHERE rolname=current_user) privileged`)).rows[0];
 if(!['p13_dev','p13_test'].includes(identity.db)||identity.usr!=='p13_runtime'||identity.project!=='p13-documentos'||identity.privileged) {
  await pool.end();throw Error('Base o rol de ejecución de Gestión documental incorrectos.');
 }
 for(const table of ['revisions','audit_events']) {
  const permissions=(await pool.query("SELECT has_table_privilege(current_user,$1,'UPDATE,DELETE,TRUNCATE') forbidden",['p13.'+table])).rows[0];
  if(permissions.forbidden) {await pool.end();throw Error('Permisos inmutables incorrectos.');}
 }
 const app=Fastify({logger:false,bodyLimit:MAX_FILE+32768,requestTimeout:30000,connectionTimeout:35000});
 app.decorateRequest('actor',null); app.decorateRequest('correlation','');
 app.addHook('onClose',async()=>{await pool.end();});
 await app.register(cookie);
 await app.register(multipart);
 await app.register(rateLimit,{max:180,timeWindow:'1 minute',errorResponseBuilder:()=>({error:'Demasiadas solicitudes. Espera un minuto.'})});
 const slots=new Set<string>();
 app.addHook('onResponse',async(request)=>{slots.delete(request.id);});
 app.addHook('onTimeout',async(request)=>{slots.delete(request.id);});
 app.addHook('onRequest',async(request,reply)=>{
  request.correlation=randomUUID();
  reply.header('X-Content-Type-Options','nosniff').header('X-Frame-Options','DENY')
   .header('Referrer-Policy','no-referrer').header('X-Correlation-ID',request.correlation)
   .header('Content-Security-Policy',"default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'");
  if(!request.url.startsWith('/api/')) return;
  reply.header('Cache-Control','private, no-store');
  const mutating=!['GET','HEAD','OPTIONS'].includes(request.method);
  if(mutating && (request.headers.origin!==cfg.origin||request.headers['x-p13-request']!=='1'))
   throw new HttpError(403,'La solicitud no procede del origen autorizado. Recarga la página.');
  if(request.url.split('?')[0]==='/api/auth/login') return;
  const raw=request.cookies.p13_session;
  if(raw&&/^[\w-]{43}$/.test(raw)) {
   const row=(await pool.query(`SELECT u.id,u.username FROM p13.sessions s JOIN p13.users u ON u.id=s.user_id
    WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active`,[sha256(raw)])).rows[0];
   if(row) request.actor={id:row.id,username:row.username,sessionHash:sha256(raw)};
  }
  if(!request.actor) {
   if(request.url.includes('/download')) await audit(pool,'access.denied',null,null,null,request.correlation);
   throw new HttpError(401,'Inicia sesión para continuar.');
  }
  if(mutating&&(!raw||typeof request.headers['x-csrf-token']!=='string'||!equal(request.headers['x-csrf-token'],csrf(raw,cfg.csrfSecret))))
   throw new HttpError(403,'La protección de sesión ha caducado. Recarga la página.');
  const scoped=/^\/api\/documents\/([^/]+)\/(revisions|metadata|activity|access(?:\/[^/]+)?|recipients)$/.exec(request.url.split('?')[0]!);
  if(scoped&&((scoped[2]==='revisions'&&request.method==='POST')||scoped[2]!=='revisions')) {
   const id=uuid.safeParse(scoped[1]);
   try {
    if(!id.success)throw new HttpError(404,'Recurso no disponible.');
    const doc=(await pool.query('SELECT id,owner_id,current_revision_id FROM p13.documents WHERE id=$1',[id.data])).rows[0];
    if(!doc)throw new HttpError(404,'Recurso no disponible.');
    await requirePermission(pool,request.actor!,doc,['revisions','metadata'].includes(scoped[2]!)?'edit':'owner');
   }catch(e){if(e instanceof HttpError&&[403,404].includes(e.statusCode))await audit(pool,'access.denied',request.actor!.id,id.success?id.data:null,null,request.correlation);throw e;}
  }
  if(request.method==='POST'&&(request.url.split('?')[0]==='/api/documents'||/^\/api\/documents\/[^/]+\/revisions$/.test(request.url.split('?')[0]!))) {
   if(slots.size>=4) throw new HttpError(429,'Hay cuatro cargas en curso. Reintenta en unos segundos.');
   const length=Number(request.headers['content-length']??0);
   if(length>MAX_FILE+32768) throw new HttpError(413,'La carga supera el límite permitido.');
   slots.add(request.id);
  }
 });
 app.post('/api/auth/login',{config:{rateLimit:{max:10,timeWindow:'1 minute'}}},async(request,reply)=>{
  const parsed=loginSchema.safeParse(request.body);
  if(!parsed.success) throw new HttpError(400,'Introduce usuario y contraseña válidos.');
  const row=(await pool.query('SELECT id,username,password_hash FROM p13.users WHERE username=$1 AND active',[parsed.data.username.trim().toLowerCase()])).rows[0];
  const dummy='scrypt$00000000000000000000000000000000$'+'00'.repeat(64);
  const valid=await verifyPassword(parsed.data.password,row?.password_hash??dummy);
  if(!row||!valid) throw new HttpError(401,'Usuario o contraseña incorrectos.');
  const raw=token(),client=await pool.connect();
  try {
   await client.query('BEGIN');
   const active=await client.query('SELECT id FROM p13.users WHERE id=$1 AND active',[row.id]);
   if(!active.rowCount) throw new HttpError(401,'Usuario o contraseña incorrectos.');
   if(request.cookies.p13_session) await client.query('DELETE FROM p13.sessions WHERE token_hash=$1',[sha256(request.cookies.p13_session)]);
   await client.query("INSERT INTO p13.sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '8 hours')",[sha256(raw),row.id]);
   await client.query('COMMIT');
  } catch(e) {await client.query('ROLLBACK');throw e;} finally {client.release();}
  reply.setCookie('p13_session',raw,{httpOnly:true,sameSite:'strict',secure:cfg.secureCookie,path:'/',maxAge:8*3600});
  return {user:{id:row.id,username:row.username},csrf:csrf(raw,cfg.csrfSecret)};
 });
 app.get('/api/auth/session',async(request)=>({user:{id:request.actor!.id,username:request.actor!.username},csrf:csrf(request.cookies.p13_session!,cfg.csrfSecret)}));
 app.post('/api/auth/logout',async(request,reply)=>{
  await pool.query('DELETE FROM p13.sessions WHERE token_hash=$1',[request.actor!.sessionHash]);
  reply.clearCookie('p13_session',{path:'/',httpOnly:true,sameSite:'strict',secure:cfg.secureCookie});
  return reply.code(204).send();
 });
 app.get('/api/documents',async(request)=>{
  const query=filtersSchema.safeParse(request.query);
  if(!query.success)throw new HttpError(400,'Filtros o paginación no válidos.');
  const {q,tag,scope,limit,offset}=query.data;
  const result=await pool.query(`WITH visible AS MATERIALIZED (${metadataSQL} WHERE ${visibleDocument}),
   filtered AS MATERIALIZED (SELECT * FROM visible WHERE ($2='' OR strpos(lower(title),lower($2))>0 OR strpos(lower(description),lower($2))>0)
    AND tags @> $3::text[] AND ($4='all' OR ($4='owned' AND owned) OR ($4='shared' AND NOT owned))),
   page AS (SELECT * FROM filtered ORDER BY created_at DESC,id LIMIT $5 OFFSET $6)
   SELECT COALESCE(jsonb_agg(to_jsonb(page) ORDER BY created_at DESC,id),'[]'::jsonb) documents,
    (SELECT count(*)::int FROM filtered) total,(SELECT count(*)::int FROM visible) visible_total FROM page`,[request.actor!.id,q,tag,scope,limit,offset]);
  return {...result.rows[0],limit,offset};
 });
 app.get<{Params:{id:string}}>('/api/documents/:id',async(request)=>{
  const id=uuid.safeParse(request.params.id);
  const row=id.success?(await pool.query(metadataSQL+' WHERE d.id=$2 AND '+visibleDocument,[request.actor!.id,id.data])).rows[0]:undefined;
  if(!row) {
   await audit(pool,'access.denied',request.actor!.id,id.success?id.data:null,null,request.correlation);
   throw new HttpError(404,'Recurso no disponible.');
  }
  return row;
 });
 app.post('/api/documents',async(request,reply)=>{
  try {
   const key=uuid.safeParse(request.headers['idempotency-key']);
   if(!key.success) throw new HttpError(400,'La carga requiere una clave de idempotencia UUID.');
   const upload=await receiveUpload(request);
   const result=await createDocument(pool,request.actor!,key.data.toLowerCase(),upload,request.correlation);
   return reply.code(201).send(result);
  } finally {slots.delete(request.id);}
 });
 app.get<{Params:{id:string}}>('/api/documents/:id/revisions',async(request)=>{
  const id=uuid.safeParse(request.params.id);
  if(!id.success) {
   await audit(pool,'access.denied',request.actor!.id,null,null,request.correlation);
   throw new HttpError(404,'Recurso no disponible.');
  }
  return history(pool,request.actor!,id.data.toLowerCase(),request.correlation);
 });
 app.post<{Params:{id:string}}>('/api/documents/:id/revisions',async(request,reply)=>{
  try {
   const id=uuid.safeParse(request.params.id);
   if(!id.success)throw new HttpError(404,'Recurso no disponible.');
   const key=uuid.safeParse(request.headers['idempotency-key']);
   if(!key.success)throw new HttpError(400,'La carga requiere una clave de idempotencia UUID.');
   const upload=await receiveUpload(request,'revision');
   return reply.code(201).send(await createRevision(pool,request.actor!,id.data,key.data,upload,request.correlation));
  }finally{slots.delete(request.id);}
 });
 app.put<{Params:{id:string}}>('/api/documents/:id/metadata',{bodyLimit:16384},async(request)=>{
  const id=uuid.safeParse(request.params.id),key=uuid.safeParse(request.headers['idempotency-key']);
  if(!id.success)throw new HttpError(404,'Recurso no disponible.');
  if(!key.success)throw new HttpError(400,'La edición requiere una clave de idempotencia UUID.');
  const body=metadataSchema.safeParse(request.body);
  if(!body.success)throw new HttpError(400,'Revisa el título (1–160), la descripción (hasta 2000), las etiquetas (hasta 12 de 1–40 caracteres) y la versión de partida.');
  return editMetadata(pool,request.actor!,id.data,key.data,body.data,request.correlation);
 });
 app.get<{Params:{id:string}}>('/api/documents/:id/activity',async(request)=>{
  const id=uuid.safeParse(request.params.id);
  if(!id.success)throw new HttpError(404,'Recurso no disponible.');
  const query=z.object({limit:z.coerce.number().int().min(1).max(100).default(20),offset:z.coerce.number().int().min(0).max(100000).default(0)}).strict().safeParse(request.query);
  if(!query.success)throw new HttpError(400,'Paginación no válida.');
  return activity(pool,request.actor!,id.data.toLowerCase(),query.data.limit,query.data.offset,request.correlation);
 });
 app.get<{Params:{id:string}}>('/api/documents/:id/access',async(request)=>{
  const id=uuid.safeParse(request.params.id);
  if(!id.success)throw new HttpError(404,'Recurso no disponible.');
  return listAccess(pool,request.actor!,id.data,request.correlation);
 });
 app.get<{Params:{id:string}}>('/api/documents/:id/recipients',async(request)=>{
  const id=uuid.safeParse(request.params.id);
  if(!id.success)throw new HttpError(404,'Recurso no disponible.');
  const query=z.object({q:z.string().trim().min(2).max(80)}).strict().safeParse(request.query);
  if(!query.success)throw new HttpError(400,'Escribe al menos dos caracteres de la cuenta.');
  return listAccess(pool,request.actor!,id.data,request.correlation,query.data.q);
 });
 app.put<{Params:{id:string;recipient:string}}>('/api/documents/:id/access/:recipient',{bodyLimit:1024},async(request)=>{
  const id=uuid.safeParse(request.params.id),recipient=uuid.safeParse(request.params.recipient);
  if(!id.success||!recipient.success)throw new HttpError(404,'Recurso no disponible.');
  const body=z.object({permission:z.enum(['reader','editor'])}).strict().safeParse(request.body);
  if(!body.success)throw new HttpError(400,'Selecciona lector o editor.');
  return setAccess(pool,request.actor!,id.data,recipient.data,body.data.permission,request.correlation);
 });
 app.delete<{Params:{id:string;recipient:string}}>('/api/documents/:id/access/:recipient',async(request,reply)=>{
  const id=uuid.safeParse(request.params.id),recipient=uuid.safeParse(request.params.recipient);
  if(!id.success||!recipient.success)throw new HttpError(404,'Recurso no disponible.');
  await setAccess(pool,request.actor!,id.data,recipient.data,null,request.correlation);
  return reply.code(204).send();
 });
 app.get<{Params:{id:string;revision:string}}>('/api/documents/:id/revisions/:revision/download',async(request,reply)=>{
  const id=uuid.safeParse(request.params.id),revision=uuid.safeParse(request.params.revision);
  if(!id.success||!revision.success) {
   await audit(pool,'access.denied',request.actor!.id,null,null,request.correlation);
   throw new HttpError(404,'Recurso no disponible.');
  }
  const file=await download(pool,request.actor!,id.data,revision.data,request.correlation);
  const ascii=file.filename.replace(/[^\x20-\x7e]|["\\]/g,'_');
  return reply.type(file.mime).header('Content-Length',file.size)
   .header('Content-Disposition',`attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.filename).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16))}`)
   .send(file.content);
 });
 app.setErrorHandler((error,request,reply)=>{
  const code=(error as {code?:string}).code??'';
  const status=error instanceof HttpError?error.statusCode:code.startsWith('FST_REQ_FILE_TOO_LARGE')||code==='FST_ERR_CTP_BODY_TOO_LARGE'?413:((error as {statusCode?:number}).statusCode??500)<500?((error as {statusCode?:number}).statusCode??400):500;
  if(status>=500) console.error(JSON.stringify({event:'request.error',correlation:request.correlation,code:code||'internal'}));
  if(status===413) {reply.header('Connection','close');reply.raw.once('finish',()=>{if(!request.raw.complete)request.raw.destroy();});}
  reply.code(status).send({error:error instanceof HttpError?error.message:status===413?'El archivo supera el límite de 10 MiB.':status<500?'La solicitud no es válida.':'No se pudo completar la operación. Puedes reintentar.'});
 });
 const web=fileURLToPath(new URL('../../web/dist/',import.meta.url));
 if(cfg.staticFiles&&existsSync(web)) {
  await app.register(staticPlugin,{root:web});
  app.setNotFoundHandler((request,reply)=>request.url.startsWith('/api/')?reply.code(404).send({error:'Recurso no disponible.'}):reply.sendFile('index.html'));
 }
 return app;
}
