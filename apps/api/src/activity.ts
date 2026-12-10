import type {Pool} from 'pg';
import {lockDocument,requirePermission,recordDenial,type Actor} from './authorization.js';
export async function activity(pool:Pool,actor:Actor,id:string,limit:number,offset:number,correlation:string) {
 const c=await pool.connect();
 try {
  await c.query('BEGIN');const doc=await lockDocument(c,actor,id,'owner',false);
  const result=(await c.query(`WITH events AS MATERIALIZED (
   SELECT e.id,e.occurred_at,e.event action,
    CASE WHEN u.id IS NULL THEN NULL ELSE jsonb_build_object('id',u.id,'username',u.username) END actor,
    CASE WHEN r.id IS NULL THEN NULL ELSE jsonb_build_object('id',r.id,'number',r.number,'reason',r.reason,'filename',r.filename,'size',r.size,'sha256',r.sha256) END revision,
    CASE WHEN x.event_id IS NULL THEN NULL ELSE jsonb_build_object('recipient',jsonb_build_object('id',recipient.id,'username',recipient.username),'previous_permission',x.previous_permission,'permission',x.permission) END access,
    CASE WHEN m.event_id IS NULL THEN NULL ELSE jsonb_build_object('version',m.version,'previous',m.previous,'current',m.current) END metadata
   FROM p13.audit_events e LEFT JOIN p13.users u ON u.id=e.actor_id
   LEFT JOIN p13.revisions r ON r.id=e.revision_id AND r.document_id=e.document_id
   LEFT JOIN p13.access_audit_details x ON x.event_id=e.id LEFT JOIN p13.users recipient ON recipient.id=x.recipient_id
   LEFT JOIN p13.metadata_audit_details m ON m.event_id=e.id WHERE e.document_id=$1
  ), page AS (SELECT * FROM events ORDER BY occurred_at DESC,id DESC LIMIT $2 OFFSET $3)
  SELECT (SELECT count(*)::int FROM events) total,COALESCE(jsonb_agg(to_jsonb(page) ORDER BY occurred_at DESC,id DESC),'[]'::jsonb) events FROM page`,[id,limit,offset])).rows[0];
  await requirePermission(c,actor,doc,'owner');await c.query('COMMIT');
  return {document_id:id,...result,limit,offset};
 }catch(e){await c.query('ROLLBACK');await recordDenial(c,e,actor,id,correlation);throw e;}finally{c.release();}
}
