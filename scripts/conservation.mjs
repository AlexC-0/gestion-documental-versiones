import pg from 'pg';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const dir=process.env.CONSERVATION_DIR??'.local/revisions-review';
const file=dir+'/before.json';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
async function snapshot(url) {
 const c=new pg.Client({connectionString:url});await c.connect();
 try {
  const identity=(await c.query('SELECT current_database() db,current_user usr,(SELECT project FROM p13.project_identity) marker')).rows[0];
  if(!['p13_dev','p13_test'].includes(identity.db)||identity.usr!=='p13_runtime'||identity.marker!=='p13-documentos')throw Error('Identidad documental incorrecta.');
  const tables={};
  for(const name of ['documents','revisions','idempotency','audit_events','document_access','access_audit_details','document_metadata_versions','metadata_receipts','metadata_audit_details']) {
   if(!(await c.query('SELECT to_regclass($1) present',['p13.'+name])).rows[0].present)continue;
   const query=name==='revisions'?"SELECT to_jsonb(r)-'content' || jsonb_build_object('content_sha256',encode(sha256(content),'hex')) row FROM p13.revisions r":"SELECT to_jsonb(t) row FROM p13."+name+" t";
   const rows=(await c.query(query)).rows.map(x=>x.row);
   tables[name]=rows;
  }
  return {identity,tables};
 }finally{await c.end();}
}
const databases=await Promise.all([snapshot(process.env.DATABASE_URL),snapshot(process.env.TEST_DATABASE_URL)]);
const paths=execFileSync('git',['ls-files','db/migrations','tests/fixtures','docs/history','docs/EVIDENCE.md'],{encoding:'utf8'}).trim().split('\n');
if(process.argv[2]==='capture') {
 if(existsSync(file))throw Error('Ya existe la instantánea de conservación.');
 mkdirSync(dir,{recursive:true});
 writeFileSync(file,JSON.stringify({baseline:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),files:paths.map(path=>({path,sha256:sha(readFileSync(path))})),databases},null,2)+'\n');
 console.log('Instantánea conservada: '+file);
}else if(process.argv[2]==='verify') {
 const before=JSON.parse(readFileSync(file,'utf8'));
 for(const f of before.files)if(sha(readFileSync(f.path))!==f.sha256)throw Error('Archivo histórico cambiado: '+f.path);
 for(const previous of before.databases) {
  const current=databases.find(x=>x.identity.db===previous.identity.db);
  for(const [table,rows] of Object.entries(previous.tables)) {
   const key=row=>table==='idempotency'?JSON.stringify([row.actor_id,row.operation,row.key]):table==='metadata_receipts'?JSON.stringify([row.actor_id,row.key]):table==='document_access'?JSON.stringify([row.document_id,row.recipient_id]):row.id??row.event_id??row.document_id;
   const lookup=new Map(current.tables[table].map(row=>[key(row),JSON.stringify(row)]));
   for(const row of rows)if(lookup.get(key(row))!==JSON.stringify(row))throw Error('Registro previo modificado: '+table);
  }
 }
 console.log('UUID, cabeceras previas, revisiones, bytes, eventos, recibos y archivos históricos conservados.');
}else throw Error('Usar capture o verify.');
