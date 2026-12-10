import {useEffect,useRef,useState} from 'react';
import {api,permissionName} from './api';
interface Metadata {title:string;description:string;tags:string[]}
interface Event {id:string;occurred_at:string;action:string;actor:{id:string;username:string}|null;revision:{number:number;reason:string;filename:string;size:number;sha256:string}|null;access:{recipient:{username:string};previous_permission:'reader'|'editor'|null;permission:'reader'|'editor'|null}|null;metadata:{version:number;previous:Metadata;current:Metadata}|null}
const actions:Record<string,string>={'document.created':'Documento creado','revision.created':'Revisión añadida','metadata.updated':'Metadatos modificados','access.granted':'Acceso concedido','access.changed':'Acceso modificado','access.revoked':'Acceso revocado','download.authorized':'Descarga autorizada','access.denied':'Acceso denegado','download.integrity_error':'Error de integridad'};
export function DocumentActivity({documentId,onAuthError}:{documentId:string;onAuthError:(e:unknown)=>void}) {
 const [events,setEvents]=useState<Event[]>([]),[offset,setOffset]=useState(0),[total,setTotal]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const sequence=useRef(0);
 async function load(page:number){const run=++sequence.current;setBusy(true);setError('');try{const data=await api<{events:Event[];total:number}>('/api/documents/'+documentId+'/activity?limit=10&offset='+page);if(run!==sequence.current)return;setEvents(data.events);setTotal(data.total);setOffset(page);}catch(e){if(run!==sequence.current)return;setError(e instanceof Error?e.message:'No se pudo consultar la actividad.');onAuthError(e);}finally{if(run===sequence.current)setBusy(false);}}
 useEffect(()=>{void load(0);return()=>{sequence.current++;};},[documentId]);
 const role=(value:'reader'|'editor'|null)=>value?permissionName[value]:'Sin acceso';
 return <section className="document-activity" aria-labelledby="activity-title"><div className="section-heading"><h2 id="activity-title">Actividad del documento</h2><button className="quiet" disabled={busy} onClick={()=>load(0)}>Actualizar actividad</button></div>
 <p className="caption">Solo el propietario consulta esta actividad, incluidos los cambios de acceso.</p>
 {busy&&<p role="status">Consultando actividad…</p>}{error&&<p className="error" role="alert">{error}</p>}
 <ol className="activity-list">{events.map(row=><li key={row.id}><h3>{actions[row.action]??'Actividad registrada'}</h3><p><time dateTime={row.occurred_at}>{new Date(row.occurred_at).toLocaleString('es-ES')}</time> · {row.actor?.username??'Sin sesión'}</p>
 {row.revision&&<p>Revisión {row.revision.number} · {row.revision.filename} · {row.revision.size} bytes<br/>{row.revision.reason}<br/><span className="mono">{row.revision.sha256}</span></p>}
 {row.access&&<p>{row.access.recipient.username} · {role(row.access.previous_permission)} → {role(row.access.permission)}</p>}
 {row.metadata&&<div><p>Versión de metadatos {row.metadata.version}</p><dl>{(['previous','current'] as const).map(key=><div key={key}><dt>{key==='previous'?'Antes':'Después'}</dt><dd><strong>{row.metadata![key].title}</strong><p className="description">{row.metadata![key].description}</p>Etiquetas: {row.metadata![key].tags.join(', ')||'Sin etiquetas'}</dd></div>)}</dl></div>}
 </li>)}</ol>{!busy&&!error&&!events.length&&<p>No hay actividad registrada.</p>}
 <div className="pagination"><button className="quiet" disabled={busy||offset===0} onClick={()=>load(Math.max(0,offset-10))}>Actividad anterior</button><small>Página {offset/10+1} · {total} registros</small><button className="quiet" disabled={busy||offset+10>=total} onClick={()=>load(offset+10)}>Actividad siguiente</button></div></section>;
}
