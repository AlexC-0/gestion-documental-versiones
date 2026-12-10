import {randomUUID} from 'node:crypto';
import type {Pool} from 'pg';
import {authorize,audit,lockDocument,requirePermission,recordDenial,type Actor} from './authorization.js';
import {HttpError} from './errors.js';
import {sha256} from './security.js';
import type {RevisionUpload} from './uploads.js';

export async function createRevision(pool:Pool,actor:Actor,document:string,key:string,upload:RevisionUpload,correlation:string,afterWrites?:()=>Promise<void>) {
 document=document.toLowerCase();key=key.toLowerCase();
 const fingerprint=sha256(JSON.stringify([document,upload.base_revision_id,upload.reason,upload.filename,upload.mime,upload.size,upload.sha256]));
 const c=await pool.connect();
 try {
  await c.query('BEGIN');
  await authorize(c,actor);
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[actor.id+':revision.create:'+key]);
  const doc=await lockDocument(c,actor,document,'edit');
  const current={current_revision_id:doc.current_revision_id};
  // El recibo confirmado se reconoce antes de comparar la base con la vigente.
  const prior=(await c.query(`SELECT i.document_id,i.revision_id,i.fingerprint,r.number
   FROM p13.idempotency i JOIN p13.revisions r ON r.id=i.revision_id AND r.document_id=i.document_id
   WHERE i.actor_id=$1 AND i.operation='revision.create' AND i.key=$2`,[actor.id,key])).rows[0];
  if(prior) {
   if(prior.document_id!==document||prior.fingerprint!==fingerprint)throw new HttpError(409,'La clave ya se utilizó con otros datos. Revisa la revisión vigente antes de preparar otra solicitud.');
   await requirePermission(c,actor,doc,'edit');
   await c.query('COMMIT');
   return {id:document,revision_id:prior.revision_id as string,revision:prior.number as number};
  }
  if(current.current_revision_id!==upload.base_revision_id)throw new HttpError(409,'La revisión vigente ha cambiado. Consulta la actual antes de decidir si vuelves a enviar el cambio.');
  const previous=(await c.query('SELECT number FROM p13.revisions WHERE document_id=$1 AND id=$2',[document,current.current_revision_id])).rows[0];
  const id=randomUUID(),number=(previous.number as number)+1;
  await c.query(`INSERT INTO p13.revisions(id,document_id,number,content,filename,mime,size,sha256,author_id,reason)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[id,document,number,upload.content,upload.filename,upload.mime,upload.size,upload.sha256,actor.id,upload.reason]);
  await c.query('UPDATE p13.documents SET current_revision_id=$1,updated_at=now() WHERE id=$2',[id,document]);
  await audit(c,'revision.created',actor.id,document,id,correlation);
  await c.query(`INSERT INTO p13.idempotency(actor_id,operation,key,fingerprint,document_id,revision_id)
   VALUES($1,'revision.create',$2,$3,$4,$5)`,[actor.id,key,fingerprint,document,id]);
  if(afterWrites)await afterWrites();
  await requirePermission(c,actor,doc,'edit');
  await c.query('COMMIT');
  return {id:document,revision_id:id,revision:number};
 }catch(e){await c.query('ROLLBACK');await recordDenial(c,e,actor,document,correlation);throw e;}finally{c.release();}
}
export async function history(pool:Pool,actor:Actor,document:string,correlation:string) {
 const rows=(await pool.query(`SELECT d.current_revision_id,r.id,r.number,r.created_at,
  jsonb_build_object('id',u.id,'username',u.username) author,r.reason,r.filename,r.mime,r.size,r.sha256,
  r.id=d.current_revision_id AS current, CASE WHEN d.owner_id=$2 THEN 'owner' ELSE a.permission END permission
  FROM p13.documents d JOIN p13.revisions r ON r.document_id=d.id JOIN p13.users u ON u.id=r.author_id
  LEFT JOIN p13.document_access a ON a.document_id=d.id AND a.recipient_id=$2
  WHERE d.id=$1 AND (d.owner_id=$2 OR a.permission IN ('reader','editor')) ORDER BY r.number DESC`,[document,actor.id])).rows;
 if(!rows.length) {
  await audit(pool,'access.denied',actor.id,document,null,correlation);
  throw new HttpError(404,'Recurso no disponible.');
 }
 return {document_id:document,current_revision_id:rows[0].current_revision_id,permission:rows[0].permission,revisions:rows.map(({current_revision_id,permission,...row})=>row)};
}
