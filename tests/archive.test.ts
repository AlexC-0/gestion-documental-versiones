import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import pg from 'pg';
import {buildApp} from '../apps/api/src/app.js';
import {editMetadata,metadataSchema} from '../apps/api/src/metadata.js';
import {createDocument} from '../apps/api/src/documents.js';
import {setAccess} from '../apps/api/src/access.js';
import {createRevision} from '../apps/api/src/revisions.js';
import {validateUpload,validateRevisionUpload} from '../apps/api/src/uploads.js';
import {sha256,token} from '../apps/api/src/security.js';
import {environment} from '../scripts/environment.mjs';
import {assertTestDatabase,login} from './helpers.js';
let app:Awaited<ReturnType<typeof buildApp>>,base:string,pool:pg.Pool,owner:pg.Pool,ana:Awaited<ReturnType<typeof login>>,bruno:typeof ana,carla:typeof ana;
const run=randomUUID(),application='archive-http-'+run,directory='.local/evidence/archive-'+run;
const evidence:Record<string,unknown>={baseline:'d7e83de5dcf0fb959d85682ee46c8def9036421d',environment:environment(),run};
const png=readFileSync('tests/fixtures/muestra-color.png'),txt=readFileSync('tests/fixtures/guia-archivo.txt');
const headers=(a=ana)=>({Cookie:a.cookie,Origin:base,'X-P13-Request':'1','X-CSRF-Token':a.csrf});
const actor=(a=ana)=>({id:a.user.id,username:a.user.username,sessionHash:sha256(a.cookie.split('=')[1]!)});
const get=(path:string,a=ana)=>fetch(base+path,{headers:headers(a)});
const values=(title='Guía de archivo',version=0)=>({title,description:'Contexto del archivo',tags:['archivo'],base_version:version});
const put=(id:string,data:unknown,key=randomUUID(),a=ana,extra={})=>fetch(base+'/api/documents/'+id+'/metadata',{method:'PUT',headers:{...headers(a),'Content-Type':'application/json','Idempotency-Key':key,...extra},body:JSON.stringify(data)});
async function create(a=ana,title='Documento '+randomUUID(),description='Archivo de prueba') {
 const upload=await validateUpload({title,description},png,'muestra-color.png','image/png');
 return createDocument(pool,actor(a),randomUUID(),upload,randomUUID());
}
const grant=(id:string,a:typeof ana,role:'reader'|'editor'|null)=>setAccess(pool,actor(),id,a.user.id,role,randomUUID());
async function state(id:string) {return (await pool.query(`SELECT d.title,d.description,d.tags,d.current_revision_id,d.updated_at,
 COALESCE(v.version,0) version,(SELECT count(*)::int FROM p13.metadata_receipts WHERE document_id=d.id) receipts,
 (SELECT count(*)::int FROM p13.metadata_audit_details m JOIN p13.audit_events e ON e.id=m.event_id WHERE e.document_id=d.id) events
 FROM p13.documents d LEFT JOIN p13.document_metadata_versions v ON v.document_id=d.id WHERE d.id=$1`,[id])).rows[0];}
async function files(id:string) {const result=[];for(const table of ['revisions','idempotency'])result.push((await pool.query('SELECT to_jsonb(t) row FROM p13.'+table+' t WHERE document_id=$1 ORDER BY 1',[id])).rows);return result;}
function gate(){let enter=()=>{},release=()=>{};const entered=new Promise<void>(r=>{enter=r;}),wait=new Promise<void>(r=>{release=r;});return {entered,release,hold:async()=>{enter();await wait;}};}
async function blocked(){for(let i=0;i<250;i++){if((await owner.query("SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND application_name=$1 AND wait_event_type='Lock' AND query LIKE '%FOR UPDATE%'",[application])).rowCount)return;await delay(20);}throw Error('No se observó el bloqueo documental.');}
before(async()=>{
 const url=await assertTestDatabase();pool=new pg.Pool({connectionString:url});owner=new pg.Pool({connectionString:process.env.TEST_MIGRATION_DATABASE_URL});
 const u=new URL(url);u.searchParams.set('application_name',application);
 const cfg={databaseUrl:u.href,origin:'http://127.0.0.1',csrfSecret:process.env.CSRF_SECRET!,secureCookie:false,staticFiles:false};
 app=await buildApp(cfg);app.addHook('onSend',async(request,reply,payload)=>{if(request.headers['x-test-drop-response']==='1'&&reply.statusCode===200)reply.raw.destroy();return payload;});
 base=await app.listen({host:'127.0.0.1',port:0});cfg.origin=base;ana=await login(base,0);bruno=await login(base,1);carla=await login(base,2);
});
after(async()=>{await app?.close();await pool?.end();await owner?.end();mkdirSync(directory,{recursive:true});writeFileSync(directory+'/archive.json',JSON.stringify(evidence,null,2)+'\n');console.log('Evidencias del archivo documental: '+directory);});

test('Propietario edita y normaliza metadatos sin alterar archivos, revisiones ni recibos previos',async()=>{
 const d=await create(),before=await files(d.id);const r=await put(d.id,{title:'  Gui\u0301a 100%_\\  ',description:'  Línea\r\nSegunda  ',tags:[' Archivo ','ARCHIVO','Revisio\u0301n','revisión'],base_version:0});
 assert.equal(r.status,200);const result=await r.json() as any;
 assert.equal(result.title,'Guía 100%_\\');assert.equal(result.description,'Línea\nSegunda');assert.deepEqual(result.tags,['archivo','revisión']);assert.equal(result.metadata_version,1);
 assert.deepEqual(await files(d.id),before);assert.equal((await state(d.id)).current_revision_id,d.revision_id);
 const detail=await (await get('/api/documents/'+d.id)).json() as any;assert.deepEqual(detail.tags,result.tags);assert.equal(detail.metadata_version,1);
 evidence.preservation={revisions:true,bytes:true,originalNames:true,previousReceipts:true,currentRevision:true};
});

test('Validación de límites, controles, claves y campos desconocidos sin filas parciales',async()=>{
 const d=await create(),before=await state(d.id);
 for(const body of [{...values(),title:''},{...values(),title:'a'.repeat(161)},{...values(),description:'a'.repeat(2001)},{...values(),tags:Array(13).fill('a')},{...values(),tags:['a'.repeat(41)]},{...values(),tags:['']},{...values(),title:'malo\u0000'},{...values(),base_version:-1},{...values(),owner_id:ana.user.id}])assert.equal((await put(d.id,body)).status,400);
 assert.equal((await put(d.id,values(),'incorrecta')).status,400);assert.deepEqual(await state(d.id),before);evidence.validation=true;
});

test('Editor modifica; lector y cuenta revocada no escriben ni recuperan recibos confirmados',async()=>{
 const d=await create();await grant(d.id,bruno,'editor');await grant(d.id,carla,'reader');
 const key=randomUUID(),input=values('Edición compartida');assert.equal((await put(d.id,input,key,bruno)).status,200);
 assert.equal((await put(d.id,values('Lector',1),randomUUID(),carla)).status,403);
 await grant(d.id,bruno,'reader');assert.equal((await put(d.id,input,key,bruno)).status,403);
 await grant(d.id,bruno,null);assert.equal((await put(d.id,input,key,bruno)).status,404);
 assert.equal((await put(randomUUID(),input,key,bruno)).status,404);
 assert.equal((await fetch(base+'/api/documents/'+d.id+'/metadata',{method:'PUT',headers:{Origin:base,'X-P13-Request':'1','Content-Type':'application/json'},body:JSON.stringify(input)})).status,401);
 assert.equal((await state(d.id)).receipts,1);evidence.permissions={owner:200,editor:200,reader:403,reducedReplay:403,revokedReplay:404,anonymous:401};
});

test('Dos ediciones concurrentes con la misma base: un commit y un conflicto sin sobrescritura',async()=>{
 const d=await create();const responses=await Promise.all([put(d.id,values('Cambio A')),put(d.id,values('Cambio B'))]);
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);const winner=await responses.find(r=>r.status===200)!.json() as any;
 const current=await state(d.id);assert.equal(current.title,winner.title);assert.equal(current.events,1);assert.equal(current.receipts,1);
 const latest=await (await get('/api/documents/'+d.id)).json() as any;assert.equal((await put(d.id,values('Decisión explícita',latest.metadata_version))).status,200);
 evidence.concurrentEdit={confirmed:1,conflict:409,explicitRebase:true};
});

test('Pérdida de respuesta tras commit y replay antiguo después de otra edición, sin duplicados',async()=>{
 const d=await create(),key=randomUUID(),body=values('Edición con respuesta perdida');
 await assert.rejects(put(d.id,body,key,ana,{'X-Test-Drop-Response':'1'}));assert.equal((await state(d.id)).version,1);
 assert.equal((await put(d.id,values('Estado posterior',1))).status,200);const before=await state(d.id);
 const r=await put(d.id,body,key);assert.equal(r.status,200);const old=await r.json() as any;assert.equal(old.metadata_version,1);assert.equal(old.title,body.title);
 assert.deepEqual(await state(d.id),before);assert.equal((await put(d.id,{...body,title:'Distinto'},key)).status,409);assert.deepEqual(await state(d.id),before);
 evidence.lostResponse={afterCommit:true,replayedVersion:1,currentVersion:2,unchangedCounts:true,changedBody:409};
});

test('Reintentos simultáneos de una misma clave producen un solo evento y recibo',async()=>{
 const d=await create(),key=randomUUID(),body=values();const replies=await Promise.all([put(d.id,body,key),put(d.id,body,key)]);
 assert.deepEqual(replies.map(r=>r.status),[200,200]);assert.deepEqual(await replies[0]!.json(),await replies[1]!.json());assert.equal((await state(d.id)).events,1);assert.equal((await state(d.id)).receipts,1);evidence.concurrentReplay=true;
});

test('Rollback conserva cabecera, versión, evento y recibo; revalida sesión antes del commit',async()=>{
 const d=await create(),before=await state(d.id),input=metadataSchema.parse(values());
 await assert.rejects(editMetadata(pool,actor(),d.id,randomUUID(),input,randomUUID(),async()=>{throw Error('fallo controlado');}),/fallo controlado/);assert.deepEqual(await state(d.id),before);
 const active=(await owner.query('SELECT active FROM p13.users WHERE id=$1',[ana.user.id])).rows[0].active;
 try{await assert.rejects(editMetadata(pool,actor(),d.id,randomUUID(),input,randomUUID(),async()=>{await owner.query('UPDATE p13.users SET active=false WHERE id=$1',[ana.user.id]);}),(e:any)=>e.statusCode===401);}finally{await owner.query('UPDATE p13.users SET active=$1 WHERE id=$2',[active,ana.user.id]);}
 assert.deepEqual(await state(d.id),before);evidence.rollback={noPartialRows:true,sessionRechecked:true};
});
for(const role of [null,'reader'] as const)test(role===null?'Revocación confirmada primero deniega edición pendiente bajo bloqueo real':'Reducción a lector confirmada primero deniega edición pendiente',async()=>{
 const d=await create();await grant(d.id,bruno,'editor');const before=await state(d.id),g=gate();
 const change=setAccess(pool,actor(),d.id,bruno.user.id,role,randomUUID(),g.hold);await g.entered;
 const pending=put(d.id,values(),randomUUID(),bruno);try{await blocked();}finally{g.release();}
 await change;assert.equal((await pending).status,role===null?404:403);assert.deepEqual(await state(d.id),before);
 evidence[role===null?'revokeFirst':'downgradeFirst']={postgresWaitObserved:true,status:role===null?404:403};
});

test('Revisión nueva y edición de metadatos usan versiones independientes y conservan la vigente',async()=>{
 const d=await create(),next=await validateRevisionUpload({reason:'Corrección',base_revision_id:d.revision_id},txt,'guia-archivo.txt','text/plain');
 const rev=await createRevision(pool,actor(),d.id,randomUUID(),next,randomUUID());const before=await files(d.id);
 assert.equal((await put(d.id,values())).status,200);assert.equal((await state(d.id)).current_revision_id,rev.revision_id);assert.deepEqual(await files(d.id),before);evidence.independentVersions=true;
});

test('Búsqueda literal, etiquetas AND, filtros de propiedad y paginación sin descubrimiento',async()=>{
 const prefix='Catálogo '+run,ids=[];
 for(let i=0;i<5;i++){const d=await create(ana,prefix+' '+i);ids.push(d.id);await editMetadata(pool,actor(),d.id,randomUUID(),metadataSchema.parse({...values(prefix+' '+i),description:i===0?'Señal 100%_\\ exacta':'Descripción común',tags:i<3?['archivo','común']:['archivo']}),randomUUID());}
 const shared=await create(bruno,prefix+' compartido');await setAccess(pool,actor(bruno),shared.id,ana.user.id,'reader',randomUUID());
 const before=(await (await get('/api/documents?q='+encodeURIComponent(prefix)+'&limit=2')).json()) as any;
 const hidden=await create(carla,prefix+' secreto');await editMetadata(pool,actor(carla),hidden.id,randomUUID(),metadataSchema.parse({...values(prefix+' secreto'),tags:['reservado']}),randomUUID());
 const first=await (await get('/api/documents?q='+encodeURIComponent(prefix)+'&limit=2')).json() as any;assert.deepEqual(first,before);assert.equal(first.total,6);assert.equal(first.documents.length,2);
 const all=[];for(let page=0;page<3;page++){const data=await (await get('/api/documents?q='+encodeURIComponent(prefix)+'&limit=2&offset='+page*2)).json() as any;all.push(...data.documents.map((d:any)=>d.id));}
 assert.equal(new Set(all).size,6);assert.ok(!all.includes(hidden.id));
 const query=async(extra:string)=>(await (await get('/api/documents?q='+encodeURIComponent(prefix)+extra)).json()) as any;
 assert.equal((await query('&scope=owned')).total,5);assert.equal((await query('&scope=shared')).total,1);assert.equal((await query('&tag=ARCHIVO&tag=COMÚN')).total,3);
 const literal=await (await get('/api/documents?q='+encodeURIComponent('100%_\\'))).json() as any;assert.ok(literal.documents.some((d:any)=>d.id===ids[0]));
 assert.equal((await query('&tag=reservado')).total,0);assert.equal((await query('&offset=999')).total,6);assert.deepEqual((await query('&offset=999')).documents,[]);
 assert.equal((await query('&tag=archivo&tag=no-existe')).total,0);assert.equal((await get('/api/documents?scope=ajenos')).status,400);
 const secret=await (await get('/api/documents?q='+encodeURIComponent(prefix+' secreto'))).json() as any;assert.equal(secret.total,0);assert.deepEqual(secret.documents,[]);
 evidence.search={accessible:6,owned:5,shared:1,allTags:3,literal:true,noPrivateCounts:true,stablePages:true};
});

test('Actividad paginada solo del propietario, con eventos históricos y detalles mínimos',async()=>{
 const d=await create();await grant(d.id,bruno,'editor');await grant(d.id,carla,'reader');await put(d.id,values());
 const history=(await (await get('/api/documents/'+d.id+'/revisions')).json()) as any;assert.equal(history.revisions.length,1);
 const result=await (await get('/api/documents/'+d.id+'/activity?limit=2')).json() as any;assert.equal(result.total,4);assert.equal(result.events.length,2);
 const second=await (await get('/api/documents/'+d.id+'/activity?limit=2&offset=2')).json() as any;const events=[...result.events,...second.events];assert.equal(new Set(events.map((e:any)=>e.id)).size,4);
 const initial=events.find((e:any)=>e.action==='document.created');assert.equal(initial.revision.filename,'muestra-color.png');const metadata=events.find((e:any)=>e.action==='metadata.updated');assert.equal(metadata.metadata.current.title,'Guía de archivo');assert.equal(metadata.actor.username,'ana.demo');
 assert.equal(JSON.stringify(events).includes('password'),false);assert.equal(JSON.stringify(events).includes('fingerprint'),false);assert.equal(JSON.stringify(events).includes('session'),false);
 assert.equal((await get('/api/documents/'+d.id+'/activity',bruno)).status,403);assert.equal((await get('/api/documents/'+d.id+'/activity',carla)).status,403);
 await grant(d.id,bruno,null);const denied=await get('/api/documents/'+d.id+'/activity',bruno),missing=await get('/api/documents/'+randomUUID()+'/activity',bruno);assert.equal(denied.status,404);assert.deepEqual(await denied.json(),await missing.json());
 assert.equal((await fetch(base+'/api/documents/'+d.id+'/activity')).status,401);evidence.activity={owner:200,reader:403,editor:403,revoked:404,anonymous:401,pagination:true,historicalEvents:true,minimalFields:true};
});

test('Recibos y detalles nuevos inmutables; ejecución no modifica propiedad ni revisiones',async()=>{
 for(const table of ['metadata_receipts','metadata_audit_details'])for(const command of ['UPDATE p13.'+table+' SET '+(table==='metadata_receipts'?'fingerprint=fingerprint':'version=version')+' WHERE false','DELETE FROM p13.'+table+' WHERE false','TRUNCATE p13.'+table])await assert.rejects(pool.query(command),(e:any)=>e.code==='42501');
 for(const field of ['owner_id','created_at'])await assert.rejects(pool.query('UPDATE p13.documents SET '+field+'='+field+' WHERE false'),(e:any)=>e.code==='42501');evidence.immutable=true;
});

test('Migración incremental sobre colaboración existente e instalación nueva conserva todas las filas previas',async()=>{
 const {migrate,seed}=await import('../scripts/database-ops.mjs');const outcomes=[];
 for(const mode of ['upgrade','install']){
  const name='p13_test_'+mode+'_'+randomUUID().replaceAll('-','').slice(0,8);assert.match(name,/^p13_test_(upgrade|install)_[a-f0-9]{8}$/);await owner.query('CREATE DATABASE '+name+' OWNER p13_owner');
  const u=new URL(process.env.TEST_MIGRATION_DATABASE_URL!);u.pathname='/'+name;const r=new URL(process.env.TEST_DATABASE_URL!);r.pathname='/'+name;
  const c=new pg.Client({connectionString:u.href});await c.connect();const runtime=new pg.Pool({connectionString:r.href});
  try{
   assert.deepEqual((await c.query('SELECT current_database() db,current_user usr,(SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname=current_database()) owner')).rows[0],{db:name,usr:'p13_owner',owner:'p13_owner'});
   await migrate(c,name,mode==='upgrade'?'003_document_access.sql':undefined);await seed(c);const users=(await c.query('SELECT id,username FROM p13.users ORDER BY username')).rows;
   const a={...users[0],sessionHash:sha256(token())};await runtime.query("INSERT INTO p13.sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",[a.sessionHash,a.id]);
   const upload=await validateUpload({title:'Registro conservado',description:'Metadatos originales'},png,'muestra-color.png','image/png');
   const d=await createDocument(runtime,a,randomUUID(),upload,randomUUID());await setAccess(runtime,a,d.id,users[1].id,'editor',randomUUID());
   const snapshot=async()=>{const result=[];for(const table of ['documents','revisions','idempotency','audit_events','document_access','access_audit_details'])result.push((await c.query('SELECT to_jsonb(t) row FROM p13.'+table+' t ORDER BY 1')).rows);return result;};
   const before=await snapshot();await migrate(c,name);assert.deepEqual(await snapshot(),before);assert.equal((await c.query('SELECT count(*)::int n FROM p13.document_metadata_versions')).rows[0].n,0);
   assert.equal((await editMetadata(runtime,a,d.id,randomUUID(),metadataSchema.parse(values('Documento actualizado')),randomUUID())).metadata_version,1);
   assert.deepEqual((await runtime.query('SELECT content FROM p13.revisions WHERE id=$1',[d.revision_id])).rows[0].content,png);outcomes.push({database:name,mode,previousRowsPreserved:true,metadataEdit:true});
  }finally{await runtime.end();await c.end();}
 }
 evidence.migrations=outcomes;
});
