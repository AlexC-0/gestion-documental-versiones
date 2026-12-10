import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import pg from 'pg';
import {buildApp} from '../apps/api/src/app.js';
import {setAccess} from '../apps/api/src/access.js';
import {createRevision} from '../apps/api/src/revisions.js';
import {validateRevisionUpload} from '../apps/api/src/uploads.js';
import {sha256} from '../apps/api/src/security.js';
import {environment} from '../scripts/environment.mjs';
import {assertTestDatabase,login,multipart,accounts} from './helpers.js';
let app:Awaited<ReturnType<typeof buildApp>>,base:string,pool:pg.Pool,owner:pg.Pool,ana:Awaited<ReturnType<typeof login>>,bruno:typeof ana,carla:typeof ana;
const run=randomUUID(),application='collaboration-http-'+run,directory='.local/evidence/collaboration-'+run;
const evidence:Record<string,unknown>={baseline:'79f121856d04d9425997f0f07f7035e267c99674',environment:environment(),run};
const png=readFileSync('tests/fixtures/muestra-color.png'),txt=readFileSync('tests/fixtures/guia-archivo.txt');
type Receipt={id:string;revision_id:string;revision:number};
let doc:Receipt,editorReceipt:Receipt,editorKey:string;
const headers=(a=ana)=>({Cookie:a.cookie,Origin:base,'X-P13-Request':'1','X-CSRF-Token':a.csrf});
const actor=(a:typeof ana)=>({id:a.user.id,username:a.user.username,sessionHash:sha256(a.cookie.split('=')[1]!)});
async function create() {
 const r=await fetch(base+'/api/documents',{method:'POST',headers:{...headers(),'Idempotency-Key':randomUUID()},body:multipart('Documento compartido '+randomUUID(),png,'muestra-color.png','image/png')});
 assert.equal(r.status,201);return r.json() as Promise<Receipt>;
}
const access=(id:string,target:string,permission:'reader'|'editor'|null,a=ana)=>fetch(base+'/api/documents/'+id+'/access/'+target,{method:permission===null?'DELETE':'PUT',headers:{...headers(a),...(permission===null?{}:{'Content-Type':'application/json'})},...(permission===null?{}:{body:JSON.stringify({permission})})});
function revision(id:string,basis:string,key:string,a=bruno,reason='Corrección compartida') {
 const f=new FormData();f.append('reason',reason);f.append('base_revision_id',basis);f.append('file',new Blob([new Uint8Array(txt)],{type:'text/plain'}),'guia-archivo.txt');
 return fetch(base+'/api/documents/'+id+'/revisions',{method:'POST',headers:{...headers(a),'Idempotency-Key':key},body:f});
}
const get=(path:string,a=ana)=>fetch(base+path,{headers:headers(a)});
async function state(id:string) {
 return (await pool.query(`SELECT (SELECT current_revision_id FROM p13.documents WHERE id=$1) current,
 (SELECT count(*)::int FROM p13.revisions WHERE document_id=$1) revisions,
 (SELECT count(*)::int FROM p13.idempotency WHERE document_id=$1) receipts,
 (SELECT count(*)::int FROM p13.audit_events WHERE document_id=$1 AND event IN ('document.created','revision.created')) events`,[id])).rows[0];
}
function gate() {
 let enter:()=>void=()=>{},release:()=>void=()=>{};
 const entered=new Promise<void>(resolve=>{enter=resolve;}),waiting=new Promise<void>(resolve=>{release=resolve;});
 return {entered,release,hold:async()=>{enter();await waiting;}};
}
async function blocked() {
 for(let i=0;i<250;i++) {
  const row=await owner.query("SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND application_name=$1 AND wait_event_type='Lock' AND query LIKE '%FOR UPDATE%'",[application]);
  if(row.rowCount)return;await delay(20);
 }
 throw Error('No se observó la espera PostgreSQL esperada.');
}
before(async()=>{
 const url=await assertTestDatabase();pool=new pg.Pool({connectionString:url});owner=new pg.Pool({connectionString:process.env.TEST_MIGRATION_DATABASE_URL});
 const appUrl=new URL(url);appUrl.searchParams.set('application_name',application);
 const cfg={databaseUrl:appUrl.href,origin:'http://127.0.0.1',csrfSecret:process.env.CSRF_SECRET!,secureCookie:false,staticFiles:false};
 app=await buildApp(cfg);base=await app.listen({host:'127.0.0.1',port:0});cfg.origin=base;
 ana=await login(base,0);bruno=await login(base,1);carla=await login(base,accounts.findIndex(account=>account.username==='carla.demo'));
});
after(async()=>{await app?.close();await pool?.end();await owner?.end();mkdirSync(directory,{recursive:true});writeFileSync(directory+'/collaboration.json',JSON.stringify(evidence,null,2)+'\n');console.log('Evidencias de colaboración: '+directory);});
test('Documentos privados por defecto y destinatarios acotados con datos mínimos',async()=>{
 doc=await create();
 assert.equal((await get('/api/documents/'+doc.id,bruno)).status,404);
 assert.ok(!(await (await get('/api/documents?limit=100',bruno)).text()).includes(doc.id));
 const recipients=await get('/api/documents/'+doc.id+'/recipients?q=br');assert.equal(recipients.status,200);
 const result=await recipients.json() as any;assert.ok(result.recipients.length<=10);
 assert.deepEqual(Object.keys(result.recipients[0]).sort(),['id','username']);assert.equal(result.recipients[0].username,'bruno.demo');
 assert.equal((await get('/api/documents/'+doc.id+'/recipients?q=b')).status,400);
 assert.equal((await get('/api/documents/'+doc.id+'/recipients?q=br',bruno)).status,404);
 assert.equal((await access(doc.id,ana.user.id.toUpperCase(),'reader')).status,400);
 evidence.privateDefault=true;evidence.directory={minimum:2,maximum:10,fields:['id','username']};
});
test('Lector consulta, descarga e historial; no añade revisiones ni administra accesos',async()=>{
 assert.equal((await access(doc.id,bruno.user.id,'reader')).status,200);
 const detail=await (await get('/api/documents/'+doc.id,bruno)).json() as any;assert.equal(detail.permission,'reader');assert.equal(detail.owned,false);
 const listed=await (await get('/api/documents?limit=100',bruno)).json() as any;assert.ok(listed.documents.some((row:any)=>row.id===doc.id&&row.permission==='reader'&&!row.owned));
 assert.equal((await get('/api/documents/'+doc.id+'/revisions',bruno)).status,200);
 const dl=await get('/api/documents/'+doc.id+'/revisions/'+doc.revision_id+'/download',bruno);assert.equal(dl.status,200);assert.deepEqual(Buffer.from(await dl.arrayBuffer()),png);
 assert.equal((await revision(doc.id,doc.revision_id,randomUUID())).status,403);
 assert.equal((await get('/api/documents/'+doc.id+'/access',bruno)).status,403);
 assert.equal((await get('/api/documents/'+doc.id+'/recipients?q=ca',bruno)).status,403);
 assert.equal((await access(doc.id,carla.user.id,'editor',bruno)).status,403);
 assert.equal((await access(doc.id,bruno.user.id,null,bruno)).status,403);
 evidence.reader={read:true,download:true,revision:403,manage:403};
});
test('Editor añade revisión, las tres cuentas ven el mismo historial y solo el propietario comparte',async()=>{
 assert.equal((await access(doc.id,bruno.user.id,'editor')).status,200);
 assert.equal((await access(doc.id,carla.user.id,'reader')).status,200);
 editorKey=randomUUID();const r=await revision(doc.id,doc.revision_id,editorKey);assert.equal(r.status,201);editorReceipt=await r.json() as Receipt;assert.equal(editorReceipt.revision,2);
 const histories=await Promise.all([ana,bruno,carla].map(async a=>(await (await get('/api/documents/'+doc.id+'/revisions',a)).json()) as any));
 assert.deepEqual(histories[0].revisions,histories[1].revisions);assert.deepEqual(histories[1].revisions,histories[2].revisions);
 assert.equal(histories[0].permission,'owner');assert.equal(histories[1].permission,'editor');assert.equal(histories[2].permission,'reader');
 assert.equal(histories[0].revisions[0].author.id,bruno.user.id);
 assert.equal((await access(doc.id,carla.user.id,'editor',bruno)).status,403);
 assert.equal((await get('/api/documents/'+doc.id+'/access',ana)).status,200);
 evidence.editor={revision:2,manage:403,sameHistory:true};
});
test('Reducción y revocación se aplican antes del replay y ocultan UUID conocidos',async()=>{
 const before=await state(doc.id);
 assert.equal((await access(doc.id,bruno.user.id,'reader')).status,200);
 assert.equal((await revision(doc.id,doc.revision_id,editorKey)).status,403);
 assert.equal((await get('/api/documents/'+doc.id,bruno)).status,200);
 assert.deepEqual(await state(doc.id),before);
 assert.equal((await access(doc.id,bruno.user.id,null)).status,204);
 for(const suffix of ['', '/revisions','/revisions/'+editorReceipt.revision_id+'/download']) {
  const denied=await get('/api/documents/'+doc.id+suffix,bruno),missing=await get('/api/documents/'+randomUUID()+suffix,bruno);
  assert.equal(denied.status,404);assert.equal(missing.status,404);assert.deepEqual(await denied.json(),await missing.json());
 }
 assert.equal((await revision(doc.id,doc.revision_id,editorKey)).status,404);
 assert.ok(!(await (await get('/api/documents?limit=100',bruno)).text()).includes(doc.id));
 assert.deepEqual(await state(doc.id),before);
 assert.equal((await get('/api/documents/'+doc.id,ana)).status,200);
 evidence.revocation={downgradedReplay:403,revokedReplay:404,knownUuid:404,hidden:true,countsUnchanged:true};
});
test('Auditoría de accesos inmutable, permiso único e idempotencia del estado deseado',async()=>{
 const d=await create();
 await access(d.id,bruno.user.id,'reader');await access(d.id,bruno.user.id,'reader');
 await access(d.id,bruno.user.id,'editor');await access(d.id,bruno.user.id,'editor');
 assert.equal((await pool.query('SELECT count(*)::int n FROM p13.document_access WHERE document_id=$1',[d.id])).rows[0].n,1);
 await access(d.id,bruno.user.id,null);await access(d.id,bruno.user.id,null);
 const audit=(await pool.query(`SELECT e.event,x.previous_permission,x.permission FROM p13.audit_events e JOIN p13.access_audit_details x ON x.event_id=e.id WHERE e.document_id=$1 ORDER BY e.occurred_at,e.id`,[d.id])).rows;
 assert.deepEqual(audit,[{event:'access.granted',previous_permission:null,permission:'reader'},{event:'access.changed',previous_permission:'reader',permission:'editor'},{event:'access.revoked',previous_permission:'editor',permission:null}]);
 for(const command of ['UPDATE p13.access_audit_details SET permission=permission WHERE false','DELETE FROM p13.access_audit_details WHERE false','TRUNCATE p13.access_audit_details'])await assert.rejects(pool.query(command),(e:any)=>e.code==='42501');
 await assert.rejects(pool.query('UPDATE p13.document_access SET recipient_id=recipient_id WHERE false'),(e:any)=>e.code==='42501');
 evidence.audit={immutable:true,events:3,onePermission:true,repeatedDesiredStateNoExtraEvent:true};
});
test('Fallo de concesión revierte permiso y ambas piezas de auditoría; sesión se relee antes del commit',async()=>{
 const d=await create();
 const count=async()=>(await pool.query("SELECT (SELECT count(*)::int FROM p13.document_access WHERE document_id=$1) access,(SELECT count(*)::int FROM p13.audit_events WHERE document_id=$1 AND event LIKE 'access.%' AND event<>'access.denied') events",[d.id])).rows[0];
 const before=await count();
 await assert.rejects(setAccess(pool,actor(ana),d.id,bruno.user.id,'editor',randomUUID(),async()=>{throw Error('fallo controlado');}),/fallo controlado/);
 assert.deepEqual(await count(),before);
 const active=(await owner.query('SELECT active FROM p13.users WHERE id=$1',[ana.user.id])).rows[0].active;
 try {
  await assert.rejects(setAccess(pool,actor(ana),d.id,bruno.user.id,'reader',randomUUID(),async()=>{await owner.query('UPDATE p13.users SET active=false WHERE id=$1',[ana.user.id]);}),(e:any)=>e.statusCode===401);
 }finally{await owner.query('UPDATE p13.users SET active=$1 WHERE id=$2',[active,ana.user.id]);}
 assert.deepEqual(await count(),before);evidence.rollback={noPartialGrant:true,sessionRechecked:true};
});
test('Revocación confirmada primero deniega la revisión que esperaba el bloqueo PostgreSQL',async()=>{
 const d=await create();await access(d.id,bruno.user.id,'editor');const before=await state(d.id),g=gate();
 const revocation=setAccess(pool,actor(ana),d.id,bruno.user.id,null,randomUUID(),g.hold);await g.entered;
 const pending=revision(d.id,d.revision_id,randomUUID());
 try{await blocked();}finally{g.release();}
 await revocation;assert.equal((await pending).status,404);assert.deepEqual(await state(d.id),before);
 evidence.revokeFirst={postgresWaitObserved:true,result:404,noRevision:true};
});
test('Reducción a lector confirmada primero deniega la revisión que esperaba el bloqueo',async()=>{
 const d=await create();await access(d.id,bruno.user.id,'editor');const before=await state(d.id),g=gate();
 const reduction=setAccess(pool,actor(ana),d.id,bruno.user.id,'reader',randomUUID(),g.hold);await g.entered;
 const pending=revision(d.id,d.revision_id,randomUUID());
 try{await blocked();}finally{g.release();}
 await reduction;assert.equal((await pending).status,403);assert.deepEqual(await state(d.id),before);
 evidence.downgradeFirst={postgresWaitObserved:true,result:403,noRevision:true};
});
test('Revisión que bloquea primero puede confirmar; la revocación posterior deniega todo replay',async()=>{
 const d=await create();await access(d.id,bruno.user.id,'editor');const key=randomUUID(),g=gate();
 const upload=await validateRevisionUpload({reason:'Corrección compartida',base_revision_id:d.revision_id},txt,'guia-archivo.txt','text/plain');
 const pending=createRevision(pool,actor(bruno),d.id,key,upload,randomUUID(),g.hold);await g.entered;
 const revocation=access(d.id,bruno.user.id,null);
 try{await blocked();}finally{g.release();}
 assert.equal((await pending).revision,2);assert.equal((await revocation).status,204);
 assert.equal((await revision(d.id,d.revision_id,key)).status,404);
 assert.equal((await state(d.id)).revisions,2);evidence.revisionFirst={postgresWaitObserved:true,revision:2,thenReplay:404};
});
test('Las rutas de acceso mantienen 401 sin sesión y 404 sin descubrimiento',async()=>{
 for(const path of ['/api/documents/'+doc.id+'/access','/api/documents/'+doc.id+'/recipients?q=br','/api/documents/'+doc.id+'/revisions'])assert.equal((await fetch(base+path)).status,401);
 const d=await create();
 assert.equal((await access(d.id,carla.user.id,'reader',bruno)).status,404);
 const row=await (await get('/api/documents/'+d.id)).json() as any;assert.equal(row.permission,'owner');assert.equal(row.owned,true);
 evidence.anonymous=401;
});

test('Migración de accesos conserva revisiones y recibos previos y no comparte documentos implícitamente',async()=>{
 const {migrate,seed}=await import('../scripts/database-ops.mjs');
 const {createDocument,metadataSQL}=await import('../apps/api/src/documents.js');
 const {validateUpload}=await import('../apps/api/src/uploads.js');
 const name='p13_test_upgrade_'+randomUUID().replaceAll('-','').slice(0,8);
 assert.match(name,/^p13_test_upgrade_[a-f0-9]{8}$/);
 await owner.query('CREATE DATABASE '+name+' OWNER p13_owner');
 const ownerUrl=new URL(process.env.TEST_MIGRATION_DATABASE_URL!);ownerUrl.pathname='/'+name;
 const runtimeUrl=new URL(process.env.TEST_DATABASE_URL!);runtimeUrl.pathname='/'+name;
 const c=new pg.Client({connectionString:ownerUrl.href});await c.connect();
 const runtime=new pg.Pool({connectionString:runtimeUrl.href});
 try {
  assert.equal((await c.query('SELECT current_database() db')).rows[0].db,name);
  await migrate(c,name,'002_revision_history.sql');await seed(c);
  const users=(await runtime.query('SELECT id,username FROM p13.users ORDER BY username')).rows;
  const user=users.find(row=>row.username==='ana.demo'),recipient=users.find(row=>row.username==='bruno.demo');
  const hash=sha256(randomUUID());
  await runtime.query("INSERT INTO p13.sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",[hash,user.id]);
  const a={...user,sessionHash:hash};
  const upload=await validateUpload({title:'Documento privado conservado',description:''},png,'muestra-color.png','image/png');
  const first=await createDocument(runtime,a,randomUUID(),upload,randomUUID());
  const next=await validateRevisionUpload({reason:'Revisión previa',base_revision_id:first.revision_id},txt,'guia-archivo.txt','text/plain');
  await createRevision(runtime,a,first.id,randomUUID(),next,randomUUID());
  const snapshot=async()=>{const result=[];for(const table of ['documents','revisions','audit_events','idempotency'])result.push((await c.query('SELECT to_jsonb(t) row FROM p13.'+table+' t ORDER BY 1')).rows);return result;};
  const before=await snapshot();await migrate(c,name);assert.deepEqual(await snapshot(),before);
  assert.equal((await runtime.query('SELECT count(*)::int n FROM p13.document_access')).rows[0].n,0);
  assert.equal((await runtime.query(metadataSQL+" WHERE d.id=$2 AND (d.owner_id=$1 OR a.permission IN ('reader','editor'))",[recipient.id,first.id])).rowCount,0);
  const owned=(await runtime.query(metadataSQL+' WHERE d.id=$2',[user.id,first.id])).rows[0];
  assert.equal(owned.permission,'owner');assert.equal(owned.revision,2);
  evidence.migration={database:name,previousRowsPreserved:true,privateByDefault:true};
 }finally{await runtime.end();await c.end();}
});

test('Selección limitada a diez cuentas y seed aditivo sin modificar cuentas existentes',async()=>{
 const {randomBytes,scrypt}=await import('node:crypto');
 const prefix='cuenta-'+randomUUID().replaceAll('-','').slice(0,8);
 for(let i=0;i<12;i++) {
  const salt=randomBytes(16).toString('hex'),password=randomBytes(24).toString('hex');
  const hash=await new Promise<Buffer>((resolve,reject)=>scrypt(password,salt,64,{N:16384,r:8,p:1,maxmem:64*1024*1024},(error,key)=>error?reject(error):resolve(key)));
  await owner.query('INSERT INTO p13.users(username,password_hash) VALUES($1,$2)',[prefix+'-'+String(i).padStart(2,'0'),'scrypt$'+salt+'$'+hash.toString('hex')]);
 }
 const response=await get('/api/documents/'+doc.id+'/recipients?q='+prefix);
 assert.equal(response.status,200);const result=await response.json() as any;assert.equal(result.recipients.length,10);
 assert.ok(result.recipients.every((row:any)=>Object.keys(row).sort().join(',')==='id,username'));
 const before=(await owner.query('SELECT id,username,password_hash,active FROM p13.users ORDER BY id')).rows;
 const client=await owner.connect();
 try{const {seed}=await import('../scripts/database-ops.mjs');await seed(client);}finally{client.release();}
 const after=(await owner.query('SELECT id,username,password_hash,active FROM p13.users ORDER BY id')).rows;
 assert.ok(before.every((row,i)=>row.id===after[i].id&&row.password_hash===after[i].password_hash&&row.username===after[i].username&&row.active===after[i].active));
 evidence.directoryBound=10;evidence.seedAdditive=true;
});
