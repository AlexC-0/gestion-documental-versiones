import { randomUUID } from 'node:crypto';
import type { Pool,PoolClient } from 'pg';
import { HttpError } from './errors.js';
import type { Upload } from './uploads.js';
import { sha256 } from './security.js';
import {authorize,audit,lockDocument,requirePermission,recordDenial,type Actor} from './authorization.js';
export {authorize,audit,type Actor} from './authorization.js';
export const metadataSQL=`SELECT d.id,d.title,d.description,d.tags,d.created_at,d.updated_at,COALESCE(m.version,0) metadata_version,
 r.id AS revision_id,r.number AS revision,r.filename,r.mime,r.size,r.sha256,
 CASE WHEN d.owner_id=$1 THEN 'owner' ELSE a.permission END permission,(d.owner_id=$1) owned
 FROM p13.documents d JOIN p13.revisions r ON r.document_id=d.id AND r.id=d.current_revision_id
 LEFT JOIN p13.document_access a ON a.document_id=d.id AND a.recipient_id=$1
 LEFT JOIN p13.document_metadata_versions m ON m.document_id=d.id`;
export async function createDocument(pool:Pool,actor:Actor,key:string,upload:Upload,correlation:string,afterWrites?:()=>Promise<void>) {
 const c=await pool.connect();
 try {
  await c.query('BEGIN');
  await authorize(c,actor);
  await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",[actor.id+':document.create:'+key]);
  // Se revalida también después de esperar por otra solicitud de la misma clave.
  await authorize(c,actor);
  const old=(await c.query("SELECT * FROM p13.idempotency WHERE actor_id=$1 AND operation='document.create' AND key=$2",[actor.id,key])).rows[0];
  if(old) {
   const allowed=await c.query('SELECT id FROM p13.documents WHERE id=$1 AND owner_id=$2',[old.document_id,actor.id]);
   if(!allowed.rowCount) throw new HttpError(404,'Recurso no disponible.');
   if(old.fingerprint!==upload.fingerprint) throw new HttpError(409,'La clave ya se utilizó con otros datos. Inicia una carga nueva.');
   await c.query('COMMIT');
   return {id:old.document_id as string,revision_id:old.revision_id as string,revision:1};
  }
  const id=randomUUID(),revisionId=randomUUID();
  await c.query('INSERT INTO p13.documents(id,owner_id,title,description,current_revision_id) VALUES($1,$2,$3,$4,$5)',[id,actor.id,upload.title,upload.description,revisionId]);
  await c.query(`INSERT INTO p13.revisions(id,document_id,number,content,filename,mime,size,sha256,author_id,reason)
   VALUES($1,$2,1,$3,$4,$5,$6,$7,$8,'Alta inicial')`,[revisionId,id,upload.content,upload.filename,upload.mime,upload.size,upload.sha256,actor.id]);
  await audit(c,'document.created',actor.id,id,revisionId,correlation);
  await c.query(`INSERT INTO p13.idempotency(actor_id,operation,key,fingerprint,document_id,revision_id)
   VALUES($1,'document.create',$2,$3,$4,$5)`,[actor.id,key,upload.fingerprint,id,revisionId]);
  if(afterWrites) await afterWrites();
  await c.query('COMMIT');
  return {id,revision_id:revisionId,revision:1};
 } catch(e) { await c.query('ROLLBACK');throw e; } finally { c.release(); }
}
export async function download(pool:Pool,actor:Actor,document:string,revision:string,correlation:string) {
 const c=await pool.connect();let committed=false;
 try {
  await c.query('BEGIN');
  const doc=await lockDocument(c,actor,document,'read',false);
  const row=(await c.query('SELECT content,size,sha256,filename,mime FROM p13.revisions WHERE document_id=$1 AND id=$2',[document,revision])).rows[0];
  if(!row)throw new HttpError(404,'Recurso no disponible.');
  if(row.content.length!==row.size||sha256(row.content)!==row.sha256) {
   await audit(c,'download.integrity_error',actor.id,document,revision,correlation);
   await c.query('COMMIT');committed=true;
   throw new HttpError(500,'No se ha podido verificar la integridad del archivo.');
  }
  await requirePermission(c,actor,doc,'read');
  await audit(c,'download.authorized',actor.id,document,revision,correlation);
  await c.query('COMMIT');committed=true;
  return row as {content:Buffer;size:number;sha256:string;filename:string;mime:string};
 }catch(e){if(!committed){await c.query('ROLLBACK');await recordDenial(c,e,actor,document,correlation);}throw e;}finally{c.release();}
}
