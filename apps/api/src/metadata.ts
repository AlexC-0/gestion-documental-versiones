import {z} from 'zod';
import type {Pool} from 'pg';
import {authorize,lockDocument,requirePermission,recordDenial,type Actor} from './authorization.js';
import {HttpError} from './errors.js';
import {sha256} from './security.js';
const normalized=(value:string)=>value.normalize('NFC').replace(/\r\n?/g,'\n').trim();
const tag=z.string().transform(value=>normalized(value).toLowerCase().replace(/\s+/gu,' ')).pipe(z.string().min(1).max(40).regex(/^[^\u0000-\u001f\u007f]*$/u));
export const metadataSchema=z.object({
 title:z.string().transform(normalized).pipe(z.string().min(1).max(160).regex(/^[^\u0000-\u001f\u007f]*$/u)),
 description:z.string().transform(normalized).pipe(z.string().max(2000).regex(/^[^\u0000-\u0008\u000b-\u001f\u007f]*$/u)),
 tags:z.array(tag).max(12).transform(tags=>[...new Set(tags)].sort()),
 base_version:z.number().int().min(0).max(2147483646)
}).strict();
export type MetadataChange=z.infer<typeof metadataSchema>;
export const filtersSchema=z.object({
 q:z.string().transform(normalized).pipe(z.string().max(160).regex(/^[^\u0000-\u001f\u007f]*$/u)).default(''),
 tag:z.union([tag,z.array(tag).max(12)]).optional().transform(value=>value===undefined?[]:[...new Set(Array.isArray(value)?value:[value])].sort()),
 scope:z.enum(['all','owned','shared']).default('all'),
 limit:z.coerce.number().int().min(1).max(100).default(50),offset:z.coerce.number().int().min(0).max(100000).default(0)
}).strict();
export async function editMetadata(pool:Pool,actor:Actor,id:string,key:string,input:MetadataChange,correlation:string,afterWrites?:()=>Promise<void>) {
 id=id.toLowerCase();key=key.toLowerCase();
 const {base_version,...metadata}=input;
 const fingerprint=sha256(JSON.stringify([id,base_version,metadata.title,metadata.description,metadata.tags]));
 const c=await pool.connect();
 try {
  await c.query('BEGIN');await authorize(c,actor);
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[actor.id+':metadata.update:'+key]);
  const doc=await lockDocument(c,actor,id,'edit');
  const prior=(await c.query('SELECT document_id,fingerprint,metadata_version,metadata FROM p13.metadata_receipts WHERE actor_id=$1 AND key=$2',[actor.id,key])).rows[0];
  if(prior) {
   if(prior.document_id!==id||prior.fingerprint!==fingerprint)throw new HttpError(409,'La clave ya se utilizó con otros metadatos. Consulta el estado actual.');
   await requirePermission(c,actor,doc,'edit');await c.query('COMMIT');
   return {id,metadata_version:prior.metadata_version,...prior.metadata};
  }
  const current=(await c.query('SELECT d.title,d.description,d.tags,COALESCE(m.version,0) version FROM p13.documents d LEFT JOIN p13.document_metadata_versions m ON m.document_id=d.id WHERE d.id=$1',[id])).rows[0];
  if(current.version!==base_version)throw new HttpError(409,'Los metadatos han cambiado. Consulta el estado actual antes de decidir.');
  const version=base_version+1,previous={title:current.title,description:current.description,tags:current.tags};
  await c.query('UPDATE p13.documents SET title=$1,description=$2,tags=$3,updated_at=now() WHERE id=$4',[metadata.title,metadata.description,metadata.tags,id]);
  await c.query('INSERT INTO p13.document_metadata_versions(document_id,version) VALUES($1,$2) ON CONFLICT(document_id) DO UPDATE SET version=EXCLUDED.version',[id,version]);
  const event=(await c.query("INSERT INTO p13.audit_events(event,actor_id,document_id,correlation_id) VALUES('metadata.updated',$1,$2,$3) RETURNING id",[actor.id,id,correlation])).rows[0];
  await c.query('INSERT INTO p13.metadata_audit_details(event_id,version,previous,current) VALUES($1,$2,$3,$4)',[event.id,version,previous,metadata]);
  await c.query('INSERT INTO p13.metadata_receipts(actor_id,key,fingerprint,document_id,metadata_version,metadata) VALUES($1,$2,$3,$4,$5,$6)',[actor.id,key,fingerprint,id,version,metadata]);
  if(afterWrites)await afterWrites();
  await requirePermission(c,actor,doc,'edit');await c.query('COMMIT');
  return {id,metadata_version:version,...metadata};
 }catch(e){await c.query('ROLLBACK');await recordDenial(c,e,actor,id,correlation);throw e;}finally{c.release();}
}
