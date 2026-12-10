import type {Pool} from 'pg';
import {lockDocument,requirePermission,recordDenial,type Actor} from './authorization.js';
import {HttpError} from './errors.js';

export async function listAccess(pool:Pool,actor:Actor,id:string,correlation:string,query?:string) {
 id=id.toLowerCase();
 const c=await pool.connect();
 try {
  await c.query('BEGIN');
  const doc=await lockDocument(c,actor,id,'owner',false);
  let result;
  if(query!==undefined) {
   result={recipients:(await c.query(`SELECT id,username FROM p13.users WHERE active AND id<>$1
    AND left(lower(username),length($2))=lower($2) ORDER BY username,id LIMIT 10`,[doc.owner_id,query])).rows};
  }else result={access:(await c.query(`SELECT a.recipient_id,u.username,a.permission,a.created_at,a.updated_at
   FROM p13.document_access a JOIN p13.users u ON u.id=a.recipient_id WHERE a.document_id=$1 ORDER BY u.username,u.id`,[id])).rows};
  await requirePermission(c,actor,doc,'owner');
  await c.query('COMMIT');return result;
 }catch(e){await c.query('ROLLBACK');await recordDenial(c,e,actor,id,correlation);throw e;}finally{c.release();}
}
export async function setAccess(pool:Pool,actor:Actor,id:string,recipient:string,permission:'reader'|'editor'|null,correlation:string,afterWrites?:()=>Promise<void>) {
 recipient=recipient.toLowerCase();
 id=id.toLowerCase();
 const c=await pool.connect();
 try {
  await c.query('BEGIN');
  const doc=await lockDocument(c,actor,id,'owner');
  if(doc.owner_id===recipient)throw new HttpError(400,'El propietario conserva siempre el control del documento.');
  if(permission!==null) {
   const user=await c.query('SELECT id FROM p13.users WHERE id=$1 AND active',[recipient]);
   if(!user.rowCount)throw new HttpError(404,'Cuenta no disponible.');
  }
  const previous=(await c.query('SELECT permission FROM p13.document_access WHERE document_id=$1 AND recipient_id=$2',[id,recipient])).rows[0]?.permission??null;
  if(previous!==permission) {
   if(permission===null)await c.query('DELETE FROM p13.document_access WHERE document_id=$1 AND recipient_id=$2',[id,recipient]);
   else if(previous===null)await c.query('INSERT INTO p13.document_access(document_id,recipient_id,permission,granted_by) VALUES($1,$2,$3,$4)',[id,recipient,permission,actor.id]);
   else await c.query('UPDATE p13.document_access SET permission=$1,updated_at=now() WHERE document_id=$2 AND recipient_id=$3',[permission,id,recipient]);
   const event=permission===null?'access.revoked':previous===null?'access.granted':'access.changed';
   const row=(await c.query('INSERT INTO p13.audit_events(event,actor_id,document_id,correlation_id) VALUES($1,$2,$3,$4) RETURNING id',[event,actor.id,id,correlation])).rows[0];
   await c.query('INSERT INTO p13.access_audit_details(event_id,recipient_id,previous_permission,permission) VALUES($1,$2,$3,$4)',[row.id,recipient,previous,permission]);
  }
  if(afterWrites)await afterWrites();
  await requirePermission(c,actor,doc,'owner');
  await c.query('COMMIT');
  return {recipient_id:recipient,permission};
 }catch(e){await c.query('ROLLBACK');await recordDenial(c,e,actor,id,correlation);throw e;}finally{c.release();}
}
