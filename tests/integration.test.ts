import test,{before,after} from 'node:test';
import {environment} from '../scripts/environment.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync,writeFileSync,mkdirSync } from 'node:fs';
import { spawn,type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { request as httpRequest } from 'node:http';
import pg from 'pg';
import { buildApp } from '../apps/api/src/app.js';
import { createDocument } from '../apps/api/src/documents.js';
import { validateUpload,safeFilename,MAX_FILE } from '../apps/api/src/uploads.js';
import { sha256 } from '../apps/api/src/security.js';
import { assertTestDatabase,login,multipart } from './helpers.js';
let app:Awaited<ReturnType<typeof buildApp>>,base:string,pool:pg.Pool,owner:pg.Pool,ana:Awaited<ReturnType<typeof login>>,bruno:typeof ana;
const run=randomUUID(),bytes=readFileSync('tests/fixtures/patron.png');
let created:{id:string;revision_id:string},key=randomUUID();
const evidenceDir='.local/evidence/integration-'+run;
const evidence:Record<string,unknown>={run,baseline:'592991c561f095290af63a247ade8cc71a9d86bb',evidenceDirectory:evidenceDir,environment:environment()};
const headers=(a=ana)=>({Cookie:a.cookie,Origin:base,'X-P13-Request':'1','X-CSRF-Token':a.csrf});
const post=(k:string,title='Integración '+run,body=bytes,name='patron.png',mime='image/png')=>fetch(base+'/api/documents',{method:'POST',headers:{...headers(),'Idempotency-Key':k},signal:AbortSignal.timeout(10000),body:multipart(title,body,name,mime)});
const counts=async()=> {
 const r=await pool.query(`SELECT (SELECT count(*)::int FROM p13.documents) documents,
 (SELECT count(*)::int FROM p13.revisions) revisions,(SELECT count(*)::int FROM p13.idempotency) idempotency,
 (SELECT count(*)::int FROM p13.audit_events WHERE event='document.created') events`);
 return r.rows[0];
};
before(async()=>{
 const url=await assertTestDatabase();
 const ownerUrl=process.env.TEST_MIGRATION_DATABASE_URL!;
 assert.equal(new URL(ownerUrl).pathname,'/p13_test');
 pool=new pg.Pool({connectionString:url});owner=new pg.Pool({connectionString:ownerUrl});
 const cfg={databaseUrl:url,origin:'http://127.0.0.1',csrfSecret:process.env.CSRF_SECRET!,secureCookie:false,staticFiles:false};
 app=await buildApp(cfg);base=await app.listen({host:'127.0.0.1',port:0});cfg.origin=base;
 ana=await login(base,0);bruno=await login(base,1);
});
after(async()=>{await app?.close();await pool?.end();await owner?.end();mkdirSync(evidenceDir,{recursive:true});writeFileSync(evidenceDir+'/integration.json',JSON.stringify(evidence,null,2)+'\n');console.log('Evidencias de integración: '+evidenceDir);});

test('Alta atómica, metadatos separados y descarga binaria exacta',async()=>{
 const before=await counts(),r=await post(key);assert.equal(r.status,201);created=await r.json() as typeof created;
 const detail=await fetch(base+'/api/documents/'+created.id,{headers:headers()});
 assert.equal(detail.status,200);const metadata=await detail.json() as any;
 assert.equal(metadata.revision,1);assert.equal(metadata.size,bytes.length);assert.equal(metadata.sha256,sha256(bytes));assert.equal(metadata.content,undefined);
 const download=await fetch(base+'/api/documents/'+created.id+'/revisions/'+created.revision_id+'/download',{headers:headers()});
 assert.equal(download.status,200);assert.match(download.headers.get('content-disposition')!,/^attachment;/);
 assert.equal(download.headers.get('x-content-type-options'),'nosniff');assert.match(download.headers.get('cache-control')!,/private, no-store/);
 const actual=Buffer.from(await download.arrayBuffer());assert.deepEqual(actual,bytes);
 const after=await counts();for(const name of Object.keys(before))assert.equal(after[name],before[name]+1);
 evidence.binary={document:created.id,revision:created.revision_id,size:bytes.length,sha256:sha256(bytes),equal:actual.equals(bytes)};
});
test('Sin sesión 401; otra cuenta e inexistente 404 equivalentes, sin bytes ni metadatos',async()=>{
 const path='/api/documents/'+created.id+'/revisions/'+created.revision_id+'/download';
 const anonymous=await fetch(base+path);assert.equal(anonymous.status,401);assert.match(anonymous.headers.get('content-type')!,/json/);
 const other=await fetch(base+path,{headers:headers(bruno)});assert.equal(other.status,404);
 const missing=await fetch(base+'/api/documents/'+randomUUID()+'/revisions/'+randomUUID()+'/download',{headers:headers(bruno)});
 assert.equal(missing.status,404);assert.deepEqual(await other.json(),await missing.json());
 const detail=await fetch(base+'/api/documents/'+created.id,{headers:headers(bruno)});assert.equal(detail.status,404);
 const list=await fetch(base+'/api/documents?limit=100',{headers:headers(bruno)});const body=await list.text();
 assert.equal(list.status,200);assert.ok(!body.includes(created.id));assert.ok(!body.includes(sha256(bytes)));
 evidence.authorization={anonymous:401,otherDownload:404,otherDetail:404,listHidden:true,binaryOnDenial:false};
});
test('Idempotencia confirmada, cuerpo multipart nuevo y conflicto de datos',async()=>{
 const before=await counts();
 const replay=await post(key);assert.equal(replay.status,201);assert.deepEqual(await replay.json(),{...created,revision:1});
 assert.deepEqual(await counts(),before);
 const conflict=await post(key,'Título distinto '+run);assert.equal(conflict.status,409);
 assert.deepEqual(await counts(),before);evidence.idempotency={replaySame:true,conflict:409,extraRows:0};
});
test('Dos solicitudes simultáneas con igual clave producen un único documento y evento',async()=>{
 const before=await counts(),k=randomUUID();
 const responses=await Promise.all([post(k,'Concurrente '+run),post(k,'Concurrente '+run)]);
 assert.deepEqual(responses.map(r=>r.status),[201,201]);const values=await Promise.all(responses.map(r=>r.json()));
 assert.deepEqual(values[0],values[1]);const after=await counts();
 for(const name of Object.keys(before))assert.equal(after[name],before[name]+1);
 evidence.concurrency={requests:2,documents:1,events:1};
});
test('Rollback inducido después de todas las escrituras; reintento legítimo con la misma clave',async()=>{
 const before=await counts(),k=randomUUID();
 const actor={id:ana.user.id,username:ana.user.username,sessionHash:sha256(ana.cookie.split('=')[1]!)};
 const upload=await validateUpload({title:'Rollback '+run,description:'Prueba ficticia'},bytes,'patron.png','image/png');
 await assert.rejects(createDocument(pool,actor,k,upload,randomUUID(),async()=>{throw Error('fallo controlado antes de commit');}),/fallo controlado/);
 assert.deepEqual(await counts(),before);
 const residue=await pool.query('SELECT id FROM p13.documents WHERE title=$1',[upload.title]);assert.equal(residue.rowCount,0);
 const retry=await post(k,upload.title);assert.equal(retry.status,201);const after=await counts();
 for(const name of Object.keys(before))assert.equal(after[name],before[name]+1);
 evidence.rollback={afterWrites:true,residualDocuments:0,residualRevisions:0,residualEvents:0,residualIdempotency:0,retry:201};
});
test('Validación: vacío, exceso, MIME incoherente, binario no admitido y UTF-8 inválido',async()=>{
 const before=await counts();
 const cases:[Buffer,string,string,number][]=[
 [Buffer.alloc(0),'vacio.txt','text/plain',400],
 [Buffer.alloc(MAX_FILE+1,65),'grande.txt','text/plain',413],
 [bytes,'imagen.jpg','image/jpeg',415],
 [Buffer.from('MZ ejecutable ficticio'),'archivo.exe','application/octet-stream',415],
 [Buffer.from([0xff,0xfe,0,1]),'texto.txt','text/plain',415],
 [Buffer.from('Esto no es un PDF'),'falso.pdf','application/pdf',415]
 ];
 for(const [b,name,mime,status] of cases)assert.equal((await post(randomUUID(),'Validación '+run,b,name,mime)).status,status,name);
 assert.equal((await post(randomUUID(),'Control'+String.fromCharCode(0)+run)).status,400);
 assert.doesNotThrow(()=>encodeURIComponent(safeFilename('𐐀'.repeat(100)+'a.txt')));
 const extra=multipart('Campos '+run,bytes);extra.append('extra','no');
 assert.equal((await fetch(base+'/api/documents',{method:'POST',headers:{...headers(),'Idempotency-Key':randomUUID()},body:extra})).status,413);
 assert.deepEqual(await counts(),before);evidence.validation={empty:400,oversize:413,unsupported:415,incoherent:415,invalidUtf8:415,extraFields:413};
});
test('Los cuatro formatos válidos conservan exactamente su contenido',async()=>{
 for(const [name,mime] of [['guia-archivo.pdf','application/pdf'],['guia-archivo.txt','text/plain'],['muestra-color.png','image/png'],['muestra-color.jpg','image/jpeg']]) {
  const b=readFileSync('tests/fixtures/'+name),r=await post(randomUUID(),'Formato '+name+' '+run,b,name,mime);
  assert.equal(r.status,201,name);const d=await r.json() as typeof created;
  const dl=await fetch(base+'/api/documents/'+d.id+'/revisions/'+d.revision_id+'/download',{headers:headers()});
  assert.equal(dl.status,200);assert.deepEqual(Buffer.from(await dl.arrayBuffer()),b);
 }
 evidence.formats=['PDF','TXT UTF-8','PNG','JPEG'];
});
test('CSRF, sesión revocada/expirada e inactiva antes de recuperar una clave confirmada',async()=>{
 const noCsrf=await fetch(base+'/api/auth/logout',{method:'POST',headers:{Cookie:ana.cookie,Origin:base,'X-P13-Request':'1'}});assert.equal(noCsrf.status,403);
 const foreign=await fetch(base+'/api/auth/logout',{method:'POST',headers:{...headers(),Origin:'http://otro.invalid'}});assert.equal(foreign.status,403);
 const fresh=await login(base,0);
 const revoked=await fetch(base+'/api/auth/logout',{method:'POST',headers:headers(fresh)});assert.equal(revoked.status,204);
 const replay=await fetch(base+'/api/documents',{method:'POST',headers:{...headers(fresh),'Idempotency-Key':key},body:multipart('Integración '+run,bytes)});assert.equal(replay.status,401);
 const expired=await login(base,0);
 await owner.query("UPDATE p13.sessions SET expires_at=now()-interval '1 second' WHERE token_hash=$1",[sha256(expired.cookie.split('=')[1]!)]);
 assert.equal((await fetch(base+'/api/auth/session',{headers:headers(expired)})).status,401);
 try {
  await owner.query('UPDATE p13.users SET active=false WHERE id=$1',[ana.user.id]);
  assert.equal((await post(key)).status,401);
 } finally {await owner.query('UPDATE p13.users SET active=true WHERE id=$1',[ana.user.id]);}
 evidence.session={csrf:403,foreignOrigin:403,revokedReplay:401,expired:401,inactiveReplay:401};
});
test('Permisos SQL de ejecución e invariantes de referencia, número y tamaño',async()=>{
 for(const table of ['revisions','audit_events']) {
  for(const sql of ['UPDATE p13.'+table+' SET id=id WHERE false','DELETE FROM p13.'+table+' WHERE false','TRUNCATE p13.'+table]) {
   await assert.rejects(pool.query(sql),(e:any)=>e.code==='42501');
  }
 }
 const c=await owner.connect();
 try {
  await c.query('BEGIN');
  const first=(await c.query('SELECT * FROM p13.revisions WHERE id=$1',[created.revision_id])).rows[0];
  const duplicate=c.query(`INSERT INTO p13.revisions(id,document_id,number,content,filename,mime,size,sha256,author_id,reason)
   VALUES($1,$2,1,$3,$4,$5,$6,$7,$8,'Prueba')`,[randomUUID(),created.id,first.content,first.filename,first.mime,first.size,first.sha256,first.author_id]);
  await assert.rejects(duplicate,(e:any)=>e.code==='23505');await c.query('ROLLBACK');
  await c.query('BEGIN');await c.query('UPDATE p13.documents SET current_revision_id=$1 WHERE id=$2',[randomUUID(),created.id]);
  await assert.rejects(c.query('COMMIT'),(e:any)=>e.code==='23503');
  await c.query('BEGIN');
  await assert.rejects(c.query('UPDATE p13.revisions SET filename=filename WHERE id=$1',[created.revision_id]),(e:any)=>e.code==='55000');
  await c.query('ROLLBACK');
 } finally {await c.query('ROLLBACK');c.release();}
 evidence.database={immutableRuntime:true,duplicateRevisionRejected:true,currentReferenceChecked:true,ownerTriggerImmutable:true};
});
test('Límite real de cuatro cargas simultáneas y recuperación de plazas',async()=>{
 const held:ReturnType<typeof httpRequest>[]=[];
 const boundary='upload-hold-'+randomUUID();
 try {
  for(let i=0;i<4;i++) {
   const req=httpRequest(base+'/api/documents',{method:'POST',headers:{...headers(),'Idempotency-Key':randomUUID(),'Content-Type':'multipart/form-data; boundary='+boundary}});
   req.on('error',()=>{});req.on('response',r=>r.resume());
   req.write('--'+boundary+'\r\nContent-Disposition: form-data; name="title"\r\n\r\nEsperando\r\n--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="a.txt"\r\nContent-Type: text/plain\r\n\r\nA');
   held.push(req);await new Promise(r=>setTimeout(r,80));
  }
  assert.equal((await post(randomUUID(),'Quinta '+run)).status,429);
 }finally{held.forEach(r=>r.destroy());}
 await new Promise(r=>setTimeout(r,200));
 // Las desconexiones no deben consumir plazas permanentemente.
 assert.equal((await post(randomUUID(),'Tras desconexiones '+run)).status,201);
 evidence.uploadSlots={limit:4,fifth:429,releasedAfterDisconnect:true};
});
test('Reinicio de un proceso API independiente: mismos bytes y sesión persistida',async()=>{
 const port=await new Promise<number>(resolve=>{const s=createServer();s.listen(0,'127.0.0.1',()=>{const p=(s.address() as any).port;s.close(()=>resolve(p));});});
 const origin='http://127.0.0.1:'+port;
 async function start() {
  const child=spawn(process.execPath,['--env-file=.env','apps/api/dist/server.js'],{env:{...process.env,DATABASE_URL:process.env.TEST_DATABASE_URL!,APP_ORIGIN:origin,PORT:String(port)},stdio:['ignore','pipe','pipe']});
  await new Promise<void>((resolve,reject)=>{
   const timeout=setTimeout(()=>{child.kill();reject(Error('API no arrancó en 15 s'));},15000);
   child.stdout!.on('data',data=>{if(data.toString().includes('Gestión documental disponible')){clearTimeout(timeout);resolve();}});
   child.once('exit',code=>{clearTimeout(timeout);reject(Error('API terminó: '+code));});
   child.stderr!.on('data',()=>{});
  });return child;
 }
 const stop=async(child:ChildProcess)=>{await new Promise<void>(resolve=>{child.once('exit',()=>resolve());child.kill();});};
 let child=await start();
 const session=await login(origin,0);
 await stop(child);child=await start();
 try {
  const r=await fetch(origin+'/api/documents/'+created.id+'/revisions/'+created.revision_id+'/download',{headers:{Cookie:session.cookie}});
  assert.equal(r.status,200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),bytes);
  evidence.apiRestart={differentProcess:true,sameSession:true,bytesEqual:true,size:bytes.length,sha256:sha256(bytes)};
 } finally {await stop(child);}
});

test('Normalización NFC, UUID y orden de campos independientes del multipart',async()=>{
 const k=randomUUID(),title='Equivalencia é '+run;
 const first=new FormData();first.append('title','  '+title.replace('é','e\u0301')+'  ');first.append('description','  Línea\r\nsegunda  ');first.append('file',new Blob([new Uint8Array(bytes)],{type:'image/png'}),'patron.png');
 const send=(form:FormData,key:string)=>fetch(base+'/api/documents',{method:'POST',headers:{...headers(),'Idempotency-Key':key},body:form});
 const a=await send(first,k.toUpperCase());assert.equal(a.status,201);
 const second=new FormData();second.append('file',new Blob([new Uint8Array(bytes)],{type:'image/png'}),'patron.png');second.append('description','Línea\nsegunda');second.append('title',title);
 const b=await send(second,k);assert.equal(b.status,201);assert.deepEqual(await a.json(),await b.json());
 evidence.normalization={nfc:true,lineEndings:true,trim:true,uuidCase:true,partOrder:true};
});
test('Máximo exacto de 10 MiB y límites de cuerpo/sobrecarga con transferencia chunked',async()=>{
 const large=Buffer.alloc(MAX_FILE,65),r=await post(randomUUID(),'Máximo exacto '+run,large,'maximo.txt','text/plain');assert.equal(r.status,201);
 const d=await r.json() as typeof created;
 const dl=await fetch(base+'/api/documents/'+d.id+'/revisions/'+d.revision_id+'/download',{headers:headers()});assert.equal(dl.status,200);assert.deepEqual(Buffer.from(await dl.arrayBuffer()),large);
 const before=await counts(),boundary='upload-budget-'+randomUUID();
 const tail=Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="title"\r\n\r\nSobrecarga\r\n--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="a.txt"\r\nContent-Type: text/plain\r\n\r\nA\r\n--'+boundary+'--\r\n');
 async function chunked(preamble:number) {
  return new Promise<number>((resolve,reject)=>{
   const req=httpRequest(base+'/api/documents',{method:'POST',signal:AbortSignal.timeout(10000),headers:{...headers(),'Idempotency-Key':randomUUID(),'Transfer-Encoding':'chunked','Content-Type':'multipart/form-data; boundary='+boundary}},res=>{res.resume();res.on('end',()=>resolve(res.statusCode!));});
   req.on('error',reject);req.end(Buffer.concat([Buffer.alloc(preamble,32),Buffer.from('\r\n'),tail]));
  });
 }
 assert.equal(await chunked(32769),413);assert.equal(await chunked(MAX_FILE+32769),413);assert.deepEqual(await counts(),before);
 evidence.bodyBudget={exact10MiB:201,downloadExact:true,chunkedOverhead:413,chunkedTotal:413};
});