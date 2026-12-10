import type {Pool,PoolClient} from 'pg';
import {HttpError} from './errors.js';
export interface Actor {id:string;username:string;sessionHash:string}
export type Permission='owner'|'editor'|'reader';
export interface LockedDocument {id:string;owner_id:string;current_revision_id:string}
export async function authorize(c:Pool|PoolClient,actor:Actor) {
 const result=await c.query(`SELECT u.id FROM p13.sessions s JOIN p13.users u ON u.id=s.user_id
 WHERE s.token_hash=$1 AND u.id=$2 AND u.active AND s.expires_at>now()`,[actor.sessionHash,actor.id]);
 if(!result.rowCount)throw new HttpError(401,'La sesión ha caducado. Inicia sesión de nuevo.');
}
export async function audit(c:Pool|PoolClient,event:string,actor:string|null,document:string|null,revision:string|null,correlation:string) {
 await c.query('INSERT INTO p13.audit_events(event,actor_id,document_id,revision_id,correlation_id) VALUES($1,$2,$3,$4,$5)',[event,actor,document,revision,correlation]);
}
export async function requirePermission(c:Pool|PoolClient,actor:Actor,document:LockedDocument,required:'read'|'edit'|'owner'):Promise<Permission> {
 await authorize(c,actor);
 const permission:Permission|undefined=document.owner_id===actor.id?'owner':
  (await c.query('SELECT permission FROM p13.document_access WHERE document_id=$1 AND recipient_id=$2',[document.id,actor.id])).rows[0]?.permission;
 if(!permission)throw new HttpError(404,'Recurso no disponible.');
 if(required==='owner'&&permission!=='owner')throw new HttpError(403,'Solo el propietario puede administrar los accesos.');
 if(required==='edit'&&permission==='reader')throw new HttpError(403,'Tu acceso es de lector. No puedes modificar el documento.');
 return permission;
}
export async function lockDocument(c:PoolClient,actor:Actor,id:string,required:'read'|'edit'|'owner',write=true) {
 await authorize(c,actor);
 // Compartido por revisiones, concesiones, cambios y revocaciones.
 const document=(await c.query('SELECT id,owner_id,current_revision_id FROM p13.documents WHERE id=$1 FOR '+(write?'UPDATE':'SHARE'),[id])).rows[0] as LockedDocument|undefined;
 if(!document)throw new HttpError(404,'Recurso no disponible.');
 await requirePermission(c,actor,document,required);
 return document;
}
export async function recordDenial(c:PoolClient,error:unknown,actor:Actor,document:string,correlation:string) {
 if(error instanceof HttpError&&[403,404].includes(error.statusCode))await audit(c,'access.denied',actor.id,document,null,correlation);
}
export const visibleDocument="(d.owner_id=$1 OR a.permission IN ('reader','editor'))";
