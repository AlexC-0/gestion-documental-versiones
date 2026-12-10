import {useEffect,useState,type FormEvent} from 'react';
import {api,ApiError} from './api';
interface Grant {recipient_id:string;username:string;permission:'reader'|'editor';created_at:string;updated_at:string}
export function AccessManager({documentId,csrf,onAccessError}:{documentId:string;csrf:string;onAccessError:(error:unknown)=>void}) {
 const [access,setAccess]=useState<Grant[]>([]),[recipients,setRecipients]=useState<{id:string;username:string}[]>([]);
 const [query,setQuery]=useState(''),[recipient,setRecipient]=useState(''),[permission,setPermission]=useState<'reader'|'editor'>('reader');
 const [draft,setDraft]=useState<Record<string,'reader'|'editor'>>({}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const base='/api/documents/'+documentId;
 function fail(e:unknown) {
  setError(e instanceof Error?e.message:'No se pudo completar la solicitud.');
  if(e instanceof ApiError&&[401,403,404].includes(e.status))onAccessError(e);
 }
 async function load() {const result=await api<{access:Grant[]}>(base+'/access');setAccess(result.access);setDraft({});}
 useEffect(()=>{void load().catch(fail);},[documentId]);
 async function search(event:FormEvent<HTMLFormElement>) {
  event.preventDefault();setBusy(true);setError('');setNotice('');
  try {const result=await api<{recipients:{id:string;username:string}[]}>(base+'/recipients?q='+encodeURIComponent(query.trim()));setRecipients(result.recipients);setRecipient('');if(!result.recipients.length)setNotice('No hay cuentas activas que coincidan.');}
  catch(e){fail(e);}finally{setBusy(false);}
 }
 async function change(id:string,level:'reader'|'editor'|null,username:string) {
  setBusy(true);setError('');setNotice('');
  try {
   await api(base+'/access/'+id,{method:level===null?'DELETE':'PUT',...(level===null?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify({permission:level})})},csrf);
   await load();setNotice(level===null?'Acceso revocado a '+username+'.':'Acceso de '+(level==='reader'?'lector':'editor')+' guardado para '+username+'.');
  }catch(e){fail(e);void load().catch(()=>{});}finally{setBusy(false);}
 }
 return <section className="access-manager" aria-labelledby="access-title">
  <h2 id="access-title">Administrar accesos</h2>
  <p className="caption">Solo el propietario administra accesos. Lector permite consultar y descargar; editor también puede añadir revisiones y editar metadatos.</p>
  {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="success" role="status">{notice}</p>}
  <form onSubmit={search} aria-label="Buscar destinatario">
   <label>Cuenta destinataria<input value={query} onChange={event=>setQuery(event.target.value)} minLength={2} maxLength={80} required placeholder="Escribe el inicio de la cuenta"/></label>
   <button className="quiet" disabled={busy}>Buscar cuentas</button>
  </form>
  <div className="grant-form">
   <label>Destinatario<select aria-label="Destinatario" value={recipient} onChange={event=>setRecipient(event.target.value)} disabled={busy}><option value="">Selecciona una cuenta</option>{recipients.map(user=><option key={user.id} value={user.id}>{user.username}</option>)}</select></label>
   <label>Permiso<select aria-label="Permiso" value={permission} onChange={event=>setPermission(event.target.value as 'reader'|'editor')} disabled={busy}><option value="reader">Lector</option><option value="editor">Editor</option></select></label>
   <button className="primary" disabled={busy||!recipient} onClick={()=>change(recipient,permission,recipients.find(user=>user.id===recipient)!.username)}>Conceder acceso</button>
  </div>
  {!access.length&&<p className="caption">Este documento no tiene accesos compartidos.</p>}
  <ul className="access-list">{access.map(grant=><li key={grant.recipient_id}>
   <strong>{grant.username}</strong>
   <label>Nivel de acceso de {grant.username}<select aria-label={'Nivel de acceso de '+grant.username} value={draft[grant.recipient_id]??grant.permission} disabled={busy} onChange={event=>setDraft({...draft,[grant.recipient_id]:event.target.value as 'reader'|'editor'})}><option value="reader">Lector</option><option value="editor">Editor</option></select></label>
   <button className="quiet" disabled={busy} onClick={()=>change(grant.recipient_id,draft[grant.recipient_id]??grant.permission,grant.username)}>Guardar acceso de {grant.username}</button>
   <button className="quiet" disabled={busy} onClick={()=>change(grant.recipient_id,null,grant.username)}>Revocar acceso de {grant.username}</button>
  </li>)}</ul>
 </section>;
}
