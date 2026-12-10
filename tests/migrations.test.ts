import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import pg from 'pg';
import {migrate,seed} from '../scripts/database-ops.mjs';
import {environment} from '../scripts/environment.mjs';
import {assertTestDatabase} from './helpers.js';
import {createDocument} from '../apps/api/src/documents.js';
import {createRevision} from '../apps/api/src/revisions.js';
import {validateUpload,validateRevisionUpload} from '../apps/api/src/uploads.js';
import {sha256,token} from '../apps/api/src/security.js';
for(const mode of ['upgrade','install'])test('Migración '+(mode==='upgrade'?'sobre documentos previos':'en instalación nueva'),async()=>{
 await assertTestDatabase();
 const name='p13_test_'+mode+'_'+randomUUID().replaceAll('-','').slice(0,8);
 assert.match(name,/^p13_test_(upgrade|install)_[a-f0-9]{8}$/);
 const ownerUrl=new URL(process.env.TEST_MIGRATION_DATABASE_URL!);
 const admin=new pg.Client({connectionString:ownerUrl.href});await admin.connect();
 try {
  const identity=(await admin.query("SELECT current_database() db,current_user usr,(SELECT project FROM p13.project_identity) marker")).rows[0];
  assert.deepEqual(identity,{db:'p13_test',usr:'p13_owner',marker:'p13-documentos'});
  await admin.query('CREATE DATABASE '+name+' OWNER p13_owner');
 }finally{await admin.end();}
 ownerUrl.pathname='/'+name;
 const runtimeUrl=new URL(process.env.TEST_DATABASE_URL!);runtimeUrl.pathname='/'+name;
 const owner=new pg.Client({connectionString:ownerUrl.href});await owner.connect();
 const runtime=new pg.Pool({connectionString:runtimeUrl.href});
 const directory='.local/evidence/migration-'+randomUUID();mkdirSync(directory,{recursive:true});
 try {
  const identity=(await owner.query("SELECT current_database() db,current_user usr,(SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname=current_database()) owner")).rows[0];
  assert.deepEqual(identity,{db:name,usr:'p13_owner',owner:'p13_owner'});
  await migrate(owner,name,mode==='upgrade'?'001_initial.sql':undefined);
  await seed(owner);
  const marker=(await owner.query('SELECT project FROM p13.project_identity')).rows[0].project;
  assert.equal(marker,'p13-documentos');
  const account=(await runtime.query("SELECT id,username FROM p13.users WHERE username='ana.demo'")).rows[0];
  const raw=token(),actor={...account,sessionHash:sha256(raw)};
  await runtime.query("INSERT INTO p13.sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",[actor.sessionHash,actor.id]);
  const original=readFileSync('tests/fixtures/muestra-color.png');
  const upload=await validateUpload({title:'Documento conservado',description:'Instalación aislada'},original,'muestra-color.png','image/png');
  const key=randomUUID(),first=await createDocument(runtime,actor,key,upload,randomUUID());
  async function snapshot() {
   const result:Record<string,unknown>={};
   for(const table of ['documents','revisions','audit_events','idempotency'])
    result[table]=(await owner.query('SELECT to_jsonb(t) row FROM p13.'+table+' t ORDER BY 1')).rows;
   return result;
  }
  const before=await snapshot();
  const usersBefore=(await owner.query('SELECT id,password_hash FROM p13.users ORDER BY id')).rows;
  await migrate(owner,name);await seed(owner);
  assert.deepEqual(await snapshot(),before);
  const usersAfter=(await owner.query('SELECT id,password_hash FROM p13.users ORDER BY id')).rows;
  assert.ok(usersBefore.every((row,i)=>row.id===usersAfter[i].id&&row.password_hash===usersAfter[i].password_hash));
  const next=await validateRevisionUpload({reason:'Corrección documentada',base_revision_id:first.revision_id},readFileSync('tests/fixtures/guia-archivo.txt'),'guia-archivo.txt','text/plain');
  const second=await createRevision(runtime,actor,first.id,randomUUID(),next,randomUUID());
  assert.equal(second.revision,2);
  assert.deepEqual((await runtime.query('SELECT content FROM p13.revisions WHERE id=$1',[first.revision_id])).rows[0].content,original);
  const receipt=(await runtime.query("SELECT document_id,revision_id FROM p13.idempotency WHERE actor_id=$1 AND operation='document.create' AND key=$2",[actor.id,key])).rows[0];
  assert.deepEqual(receipt,{document_id:first.id,revision_id:first.revision_id});
  const result={baseline:'79f121856d04d9425997f0f07f7035e267c99674',environment:environment(),database:name,mode,originalDocument:first.id,originalRevision:first.revision_id,originalBytes:original.length,originalSha256:sha256(original),preservedRows:true,seedPreserved:true,newRevision:second.revision,migrations:(await owner.query('SELECT name,sha256 FROM public.p13_migrations ORDER BY name')).rows};
  writeFileSync(directory+'/migration.json',JSON.stringify(result,null,2)+'\n');
  console.log('Migración verificada; base conservada: '+name+'; evidencia: '+directory);
 }finally{await runtime.end();await owner.end();}
});
