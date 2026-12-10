import {useEffect,useRef,useState,type FormEvent} from 'react';
import {api,ApiError,type Document} from './api';

export interface Revision {
 id:string;number:number;created_at:string;author:{id:string;username:string};
 reason:string;filename:string;mime:string;size:number;sha256:string;current:boolean;
}
interface History {permission:'owner'|'reader'|'editor';document_id:string;current_revision_id:string;revisions:Revision[]}
interface Props {
 document:Document;csrf:string;onChanged:()=>Promise<void>;
 onAuthError:(error:unknown)=>void;onIntentChange:(pending:boolean)=>void;
}
export function RevisionHistory({document,csrf,onChanged,onAuthError,onIntentChange}:Props) {
 const [history,setHistory]=useState<History|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[pending,setPending]=useState(false);
 const [conflict,setConflict]=useState(false),[reviewed,setReviewed]=useState(false),[downloading,setDownloading]=useState<string|null>(null);
 const form=useRef<HTMLFormElement>(null);
 const intent=useRef<{key:string;body:FormData;base:string}|null>(null);
 const latest=history?.revisions.find(row=>row.current);
 function fail(e:unknown) {
  setError(e instanceof TypeError?'No se pudo conectar con el servidor. Conserva este documento abierto y reintenta.':e instanceof Error?e.message:'No se pudo completar la solicitud.');
  if(e instanceof ApiError&&[401,403,404].includes(e.status))onAuthError(e);
 }
 async function load() {
  setLoading(true);
  try {
   const result=await api<History>('/api/documents/'+document.id+'/revisions');
   setHistory(result);
   if(result.permission!==document.permission)await onChanged();
   return result;
  }finally{setLoading(false);}
 }
 useEffect(()=>{void load().catch(fail);},[document.id,document.revision_id,document.permission]);
 useEffect(()=>{onIntentChange(pending||busy);return()=>onIntentChange(false);},[pending,busy,onIntentChange]);
 useEffect(()=>{if(document.permission==='reader'){intent.current=null;setPending(false);setConflict(false);}},[document.permission]);
 async function submit(event:FormEvent<HTMLFormElement>) {
  event.preventDefault();if(busy||conflict)return;
  if(!intent.current) {
   const body=new FormData(event.currentTarget);
   const base=history?.current_revision_id??document.revision_id;
   body.set('base_revision_id',base);
   intent.current={key:crypto.randomUUID(),body,base};
  }
  setPending(true);setBusy(true);setError('');setNotice('');
  try {
   const result=await api<{id:string;revision_id:string;revision:number}>('/api/documents/'+document.id+'/revisions',{
    method:'POST',headers:{'Idempotency-Key':intent.current.key},body:intent.current.body
   },csrf);
   intent.current=null;setPending(false);form.current?.reset();
   const current=await load();await onChanged();
   const number=current.revisions.find(row=>row.current)!.number;
   setNotice('Revisión '+result.revision+' guardada. Revisión vigente: '+number+'.');
  }catch(e) {
   if(e instanceof ApiError&&e.status===409){setConflict(true);setReviewed(false);}
   else if(e instanceof ApiError&&e.status<500&&e.status!==429){intent.current=null;setPending(false);}
   fail(e);
  }finally{setBusy(false);}
 }
 async function reviewCurrent() {
  setBusy(true);setError('');
  try{await load();await onChanged();setReviewed(true);}
  catch(e){fail(e);}finally{setBusy(false);}
 }
 function prepareOnCurrent() {
  if(!reviewed)return;
  intent.current=null;setPending(false);setConflict(false);setReviewed(false);setError('');
  setNotice('Revisa el motivo y el archivo antes de guardar sobre la revisión '+latest?.number+'.');
 }
 async function download(row:Revision) {
  if(downloading)return;setDownloading(row.id);setError('');
  try {
   const response=await fetch('/api/documents/'+document.id+'/revisions/'+row.id+'/download',{credentials:'same-origin'});
   if(!response.ok){const data=await response.json();throw new ApiError(response.status,data.error);}
   const blob=await response.blob(),url=URL.createObjectURL(blob),link=window.document.createElement('a');
   link.href=url;link.download=row.filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){fail(e);}finally{setDownloading(null);}
 }
 return <section className="revision-history" aria-labelledby="history-title">
  <div className="section-heading"><h2 id="history-title">Historial de revisiones</h2><button className="quiet" disabled={loading||busy} onClick={()=>{void load().catch(fail);}}>Actualizar historial</button></div>
  {loading&&<p role="status">Consultando revisiones…</p>}
  {error&&<p className="error" role="alert">{error}</p>}
  {notice&&<p className="success" role="status">{notice}</p>}
  <ol className="revision-list">{history?.revisions.map(row=><li key={row.id} data-revision-number={row.number}>
   <div className="section-heading"><h3>Revisión {row.number}</h3>{row.current&&<strong className="revision">Vigente</strong>}</div>
   <dl><dt>Fecha</dt><dd><time dateTime={row.created_at}>{new Date(row.created_at).toLocaleString('es-ES')}</time></dd>
    <dt>Autor</dt><dd>{row.author.username}</dd><dt>Motivo</dt><dd className="description">{row.reason}</dd>
    <dt>Archivo</dt><dd>{row.filename}</dd><dt>Tamaño</dt><dd>{row.size.toLocaleString('es-ES')} bytes</dd>
    <dt>SHA-256</dt><dd className="mono hash">{row.sha256}</dd></dl>
   <button className="quiet" disabled={downloading!==null} onClick={()=>download(row)}>{downloading===row.id?'Descargando…':'Descargar revisión '+row.number}</button>
  </li>)}</ol>
  {document.permission!=='reader'?<section className="new-revision" aria-labelledby="new-revision-title">
   <h2 id="new-revision-title">Añadir revisión</h2>
   <p className="caption">Revisión de partida: {pending?history?.revisions.find(row=>row.id===intent.current?.base)?.number??document.revision:latest?.number??document.revision}. Se conservarán todas las revisiones anteriores.</p>
   <form ref={form} onSubmit={submit} aria-label="Añadir revisión">
    <fieldset disabled={busy||pending||loading}>
     <label>Motivo de la revisión<textarea name="reason" required maxLength={500} rows={3}/></label>
     <label>Archivo de la nueva revisión<input name="file" type="file" accept=".pdf,.txt,.png,.jpg,.jpeg" required/></label>
     <input type="hidden" name="base_revision_id" value={history?.current_revision_id??document.revision_id}/>
    </fieldset>
    {!conflict&&<button className="primary" disabled={busy||loading}>{busy?'Guardando revisión…':pending?'Reintentar revisión pendiente':'Guardar nueva revisión'}</button>}
   </form>
   {pending&&!conflict&&<p className="caption">La clave y el archivo pendientes se conservan en esta pestaña. Mantén este documento abierto hasta resolver la solicitud.</p>}
   {conflict&&<div className="conflict" role="group" aria-label="Resolver conflicto de revisión">
    <p>La solicitud no se ha reenviado automáticamente. Consulta la vigente y decide si quieres preparar el cambio sobre ella.</p>
    <button className="quiet" disabled={busy} onClick={reviewCurrent}>Consultar revisión vigente</button>
    <button className="quiet" disabled={busy||!reviewed} onClick={prepareOnCurrent}>Preparar cambio sobre la vigente</button>
   </div>}
  </section>:<p className="caption">Tienes acceso de lector: puedes consultar y descargar este historial.</p>}
 </section>;
}
