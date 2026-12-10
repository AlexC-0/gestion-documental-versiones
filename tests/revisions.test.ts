import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {request as httpRequest} from 'node:http';
import pg from 'pg';
import {buildApp} from '../apps/api/src/app.js';
import {createRevision} from '../apps/api/src/revisions.js';
import {validateRevisionUpload,MAX_FILE} from '../apps/api/src/uploads.js';
import {sha256} from '../apps/api/src/security.js';
import {environment} from '../scripts/environment.mjs';
import {assertTestDatabase,login,multipart} from './helpers.js';
let app:Awaited<ReturnType<typeof buildApp>>,base:string,pool:pg.Pool,owner:pg.Pool,ana:Awaited<ReturnType<typeof login>>,bruno:typeof ana;
const png=readFileSync('tests/fixtures/muestra-color.png'),txt=readFileSync('tests/fixtures/guia-archivo.txt');
const run=randomUUID(),directory='.local/evidence/revisions-'+run;
const evidence:Record<string,unknown>={baseline:'592991c561f095290af63a247ade8cc71a9d86bb',environment:environment(),run};
type Receipt={id:string;revision_id:string;revision:number};
let first:Receipt,second:Receipt,third:Receipt,secondKey:string;
const headers=(a=ana)=>({Cookie:a.cookie,Origin:base,'X-P13-Request':'1','X-CSRF-Token':a.csrf});
function body(basis:string,reason:string,bytes=txt,name='guia-archivo.txt',mime='text/plain') {
 const f=new FormData();f.append('reason',reason);f.append('base_revision_id',basis);f.append('file',new Blob([new Uint8Array(bytes)],{type:mime}),name);return f;
}
const post=(doc:string,basis:string,key:string,reason='Corrección',bytes=txt,name='guia-archivo.txt',mime='text/plain',actor=ana)=>fetch(base+'/api/documents/'+doc+'/revisions',{method:'POST',headers:{...headers(actor),'Idempotency-Key':key},body:body(basis,reason,bytes,name,mime),signal:AbortSignal.timeout(10000)});
async function create() {
 const r=await fetch(base+'/api/documents',{method:'POST',headers:{...headers(),'Idempotency-Key':randomUUID()},body:multipart('Historial '+randomUUID(),png,'muestra-color.png','image/png')});
 assert.equal(r.status,201);return await r.json() as Receipt;
}
async function counts(id:string) {
 return (await pool.query(`SELECT (SELECT current_revision_id FROM p13.documents WHERE id=$1) current,
  (SELECT count(*)::int FROM p13.revisions WHERE document_id=$1) revisions,
  (SELECT count(*)::int FROM p13.audit_events WHERE document_id=$1 AND event IN ('document.created','revision.created')) events,
  (SELECT count(*)::int FROM p13.idempotency WHERE document_id=$1) receipts`,[id])).rows[0];
}
before(async()=>{
 const url=await assertTestDatabase();pool=new pg.Pool({connectionString:url});
 assert.equal(new URL(process.env.TEST_MIGRATION_DATABASE_URL!).pathname,'/p13_test');
 owner=new pg.Pool({connectionString:process.env.TEST_MIGRATION_DATABASE_URL});
 const cfg={databaseUrl:url,origin:'http://127.0.0.1',csrfSecret:process.env.CSRF_SECRET!,secureCookie:false,staticFiles:false};
 app=await buildApp(cfg);base=await app.listen({host:'127.0.0.1',port:0});cfg.origin=base;
 ana=await login(base,0);bruno=await login(base,1);
});
after(async()=>{await app?.close();await pool?.end();await owner?.end();mkdirSync(directory,{recursive:true});writeFileSync(directory+'/revisions.json',JSON.stringify(evidence,null,2)+'\n');console.log('Evidencias de revisiones: '+directory);});
test('Nueva revisión, historial descendente y dos descargas binarias distintas',async()=>{
 first=await create();secondKey=randomUUID();
 const r=await post(first.id,first.revision_id,secondKey,'Corrección de contenido');assert.equal(r.status,201);second=await r.json() as Receipt;assert.equal(second.revision,2);
 const history=await fetch(base+'/api/documents/'+first.id+'/revisions',{headers:headers()});assert.equal(history.status,200);
 const h=await history.json() as any;assert.deepEqual(h.revisions.map((x:any)=>x.number),[2,1]);assert.equal(h.current_revision_id,second.revision_id);
 assert.equal(h.revisions[0].reason,'Corrección de contenido');assert.equal(h.revisions[0].author.username,ana.user.username);assert.equal(h.revisions[0].current,true);assert.equal(h.revisions[1].current,false);
 assert.equal(h.revisions[0].content,undefined);assert.ok(h.revisions[0].created_at);
 const downloaded=[];
 for(const [receipt,original] of [[first,png],[second,txt]] as const) {
  const response=await fetch(base+'/api/documents/'+first.id+'/revisions/'+receipt.revision_id+'/download',{headers:headers()});
  assert.equal(response.status,200);const actual=Buffer.from(await response.arrayBuffer());assert.deepEqual(actual,original);
  downloaded.push({revision:receipt.revision,revisionId:receipt.revision_id,size:actual.length,sha256:sha256(actual),equal:true});
 }
 assert.notEqual(sha256(png),sha256(txt));assert.equal((await counts(first.id)).current,second.revision_id);
 evidence.downloads=downloaded;
});
test('Replay de revisión 2 después de crear 3: conserva vigente y recuentos',async()=>{
 const r=await post(first.id,second.revision_id,randomUUID(),'Tercera revisión');assert.equal(r.status,201);third=await r.json() as Receipt;assert.equal(third.revision,3);
 const before=await counts(first.id);
 const replay=await post(first.id,first.revision_id,secondKey,'Corrección de contenido');assert.equal(replay.status,201);assert.deepEqual(await replay.json(),second);
 assert.deepEqual(await counts(first.id),before);
 const conflict=await post(first.id,first.revision_id,secondKey,'Motivo diferente');assert.equal(conflict.status,409);
 assert.equal((await post(first.id,first.revision_id,secondKey,'Corrección de contenido',Buffer.from('Archivo diferente.'))).status,409);
 assert.deepEqual(await counts(first.id),before);
 evidence.oldReplay={returned:2,current:3,countsUnchanged:true,changedBody:409};
});
test('Dos cambios distintos con la misma base: uno confirma y otro recibe 409',async()=>{
 const keys=[randomUUID(),randomUUID()],reasons=['Corrección A','Corrección B'];
 const responses=await Promise.all(keys.map((key,i)=>post(first.id,third.revision_id,key,reasons[i])));
 assert.deepEqual(responses.map(r=>r.status).sort(),[201,409]);
 const winner=responses.findIndex(r=>r.status===201),loser=1-winner;
 const result=await responses[winner]!.json() as Receipt;assert.equal(result.revision,4);
 const before=await counts(first.id);
 assert.equal((await post(first.id,third.revision_id,keys[loser]!,reasons[loser])).status,409);assert.deepEqual(await counts(first.id),before);
 const current=await fetch(base+'/api/documents/'+first.id,{headers:headers()});assert.equal((await current.json() as any).revision,4);
 const retry=await post(first.id,result.revision_id,randomUUID(),reasons[loser]);assert.equal(retry.status,201);assert.equal((await retry.json() as Receipt).revision,5);
 evidence.concurrency={confirmed:1,stale:409,explicitRebase:5};
});
test('Dos reintentos concurrentes de una misma revisión producen un solo evento y recibo',async()=>{
 const doc=await create(),key=randomUUID(),before=await counts(doc.id);
 const responses=await Promise.all([post(doc.id,doc.revision_id,key),post(doc.id,doc.revision_id,key)]);
 assert.deepEqual(responses.map(r=>r.status),[201,201]);assert.deepEqual(await responses[0]!.json(),await responses[1]!.json());
 const after=await counts(doc.id);assert.equal(after.revisions,before.revisions+1);assert.equal(after.events,before.events+1);assert.equal(after.receipts,before.receipts+1);
 evidence.concurrentReplay=true;
});
test('Rollback después de insertar revisión, vigente, evento y recibo; reintento legítimo',async()=>{
 const doc=await create(),key=randomUUID(),before=await counts(doc.id);
 const actor={id:ana.user.id,username:ana.user.username,sessionHash:sha256(ana.cookie.split('=')[1]!)};
 const upload=await validateRevisionUpload({reason:'Rollback',base_revision_id:doc.revision_id},txt,'guia-archivo.txt','text/plain');
 await assert.rejects(createRevision(pool,actor,doc.id,key,upload,randomUUID(),async()=>{throw Error('fallo controlado antes del commit');}),/fallo controlado/);
 assert.deepEqual(await counts(doc.id),before);
 const retry=await post(doc.id,doc.revision_id,key,'Rollback');assert.equal(retry.status,201);assert.equal((await retry.json() as Receipt).revision,2);
 evidence.rollback={noPartialRows:true,headUnchanged:true,retry:2};
});
test('Historial, descarga y replay: 401 sin sesión, 404 ajeno/inexistente y usuario activo',async()=>{
 for(const path of ['/api/documents/'+first.id+'/revisions','/api/documents/'+first.id+'/revisions/'+second.revision_id+'/download']) {
  assert.equal((await fetch(base+path)).status,401);
  const other=await fetch(base+path,{headers:headers(bruno)});assert.equal(other.status,404);assert.match(other.headers.get('content-type')!,/json/);
  const missing=await fetch(base+path.replace(first.id,randomUUID()),{headers:headers(bruno)});assert.equal(missing.status,404);assert.deepEqual(await other.json(),await missing.json());
 }
 const foreign=await post(first.id,first.revision_id,secondKey,'Corrección de contenido',txt,'guia-archivo.txt','text/plain',bruno);assert.equal(foreign.status,404);
 const missing=await post(randomUUID(),first.revision_id,randomUUID());assert.equal(missing.status,404);
 const state=(await owner.query('SELECT active FROM p13.users WHERE id=$1',[ana.user.id])).rows[0].active;
 try {
  await owner.query('UPDATE p13.users SET active=false WHERE id=$1',[ana.user.id]);
  assert.equal((await post(first.id,first.revision_id,secondKey,'Corrección de contenido')).status,401);
 }finally{await owner.query('UPDATE p13.users SET active=$1 WHERE id=$2',[state,ana.user.id]);}
 evidence.authorization={anonymous:401,foreign:404,missing:404,inactiveReplay:401};
});
test('Validación de motivo, base y archivo sin crear filas parciales',async()=>{
 const doc=await create(),before=await counts(doc.id);
 for(const [basis,reason,bytes,name,mime,status] of [
  [doc.revision_id,'',txt,'guia-archivo.txt','text/plain',400],
  [doc.revision_id,'A'.repeat(501),txt,'guia-archivo.txt','text/plain',400],
  ['no-uuid','Motivo',txt,'guia-archivo.txt','text/plain',400],
  [doc.revision_id,'Motivo',Buffer.alloc(0),'vacio.txt','text/plain',400],
  [doc.revision_id,'Motivo',Buffer.alloc(MAX_FILE+1,65),'grande.txt','text/plain',413],
  [doc.revision_id,'Motivo',png,'falso.txt','text/plain',415]
 ] as const)assert.equal((await post(doc.id,basis,randomUUID(),reason,bytes,name,mime)).status,status);
 assert.deepEqual(await counts(doc.id),before);evidence.validation=true;
});
test('Permisos de cabecera limitados a revisión vigente, fecha y metadatos',async()=>{
 const permissions=(await pool.query(`SELECT
  has_column_privilege(current_user,'p13.documents','current_revision_id','UPDATE') pointer,
  has_column_privilege(current_user,'p13.documents','updated_at','UPDATE') timestamp,
  has_column_privilege(current_user,'p13.documents','title','UPDATE') title,
  has_column_privilege(current_user,'p13.documents','owner_id','UPDATE') owner,
  has_table_privilege(current_user,'p13.revisions','UPDATE,DELETE,TRUNCATE') revisions,
  has_table_privilege(current_user,'p13.audit_events','UPDATE,DELETE,TRUNCATE') events,
  has_table_privilege(current_user,'p13.idempotency','UPDATE,DELETE,TRUNCATE') receipts`)).rows[0];
 assert.deepEqual(permissions,{pointer:true,timestamp:true,title:true,owner:false,revisions:false,events:false,receipts:false});
 await assert.rejects(pool.query('UPDATE p13.documents SET owner_id=owner_id WHERE false'),(e:any)=>e.code==='42501');
 evidence.permissions=permissions;
});
test('Las cargas de revisiones comparten el máximo de cuatro cargas por proceso',async()=>{
 const doc=await create(),held:ReturnType<typeof httpRequest>[]=[];
 try {
  for(let i=0;i<4;i++) {
   const boundary='revision-hold-'+randomUUID();
   const req=httpRequest(base+'/api/documents/'+doc.id+'/revisions',{method:'POST',headers:{...headers(),'Idempotency-Key':randomUUID(),'Content-Type':'multipart/form-data; boundary='+boundary}});
   req.on('error',()=>{});req.on('response',r=>r.resume());
   req.write('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="a.txt"\r\nContent-Type: text/plain\r\n\r\nA');
   held.push(req);await new Promise(r=>setTimeout(r,80));
  }
  assert.equal((await post(doc.id,doc.revision_id,randomUUID())).status,429);
 }finally{held.forEach(req=>req.destroy());}
 await new Promise(r=>setTimeout(r,200));
 assert.equal((await post(doc.id,doc.revision_id,randomUUID())).status,201);
 evidence.uploadLimit={limit:4,released:true};
});
