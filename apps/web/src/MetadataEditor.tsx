import {useEffect,useRef,useState,type FormEvent} from 'react';
import {api,ApiError,type Document} from './api';
interface Values {title:string;description:string;tags:string[];metadata_version:number}
interface Props {document:Document;csrf:string;onChanged:()=>Promise<void>;onAuthError:(e:unknown)=>void;onIntentChange:(pending:boolean)=>void}
export function MetadataEditor({document,csrf,onChanged,onAuthError,onIntentChange}:Props) {
 const [title,setTitle]=useState(document.title),[description,setDescription]=useState(document.description),[tags,setTags]=useState(document.tags.join(', ')),[base,setBase]=useState(document.metadata_version);
 const [pending,setPending]=useState(false),[busy,setBusy]=useState(false),[conflict,setConflict]=useState(false),[current,setCurrent]=useState<Values|null>(null);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const dirty=useRef(false);
 const intent=useRef<{key:string;body:string}|null>(null);
 useEffect(()=>{if(!intent.current&&!dirty.current){setTitle(document.title);setDescription(document.description);setTags(document.tags.join(', '));setBase(document.metadata_version);}},[document.metadata_version]);
 useEffect(()=>{onIntentChange(pending||busy);return()=>onIntentChange(false);},[pending,busy,onIntentChange]);
 function fail(e:unknown){setError(e instanceof Error?e.message:'No se pudo completar la edición.');if(e instanceof ApiError&&[401,403,404].includes(e.status))onAuthError(e);}
 async function submit(event:FormEvent<HTMLFormElement>) {
  event.preventDefault();if(busy||conflict)return;
  if(!intent.current)intent.current={key:crypto.randomUUID(),body:JSON.stringify({title,description,tags:tags.trim()?tags.split(',').map(t=>t.trim()):[],base_version:base})};
  setPending(true);setBusy(true);setError('');setNotice('');
  try {
   await api<Values>('/api/documents/'+document.id+'/metadata',{method:'PUT',headers:{'Content-Type':'application/json','Idempotency-Key':intent.current.key},body:intent.current.body},csrf);
   intent.current=null;setPending(false);dirty.current=false;await onChanged();const current=await api<Document>('/api/documents/'+document.id);setTitle(current.title);setDescription(current.description);setTags(current.tags.join(', '));setBase(current.metadata_version);setNotice('Metadatos guardados.');
  }catch(e){if(e instanceof ApiError&&e.status===409){setConflict(true);setCurrent(null);}else if(e instanceof ApiError&&e.status<500&&e.status!==429){intent.current=null;setPending(false);}fail(e);}finally{setBusy(false);}
 }
 async function review(){setBusy(true);setError('');try{setCurrent(await api<Document>('/api/documents/'+document.id));}catch(e){fail(e);}finally{setBusy(false);}}
 function prepare(){if(!current)return;setBase(current.metadata_version);intent.current=null;setPending(false);setConflict(false);setCurrent(null);setError('');setNotice('Revisa tu edición antes de guardarla sobre los metadatos consultados.');}
 return <section className="metadata-editor" aria-labelledby="metadata-title"><h2 id="metadata-title">Editar metadatos</h2>
 <p className="caption">Se conservan los archivos y revisiones. Título de 1–160 caracteres, descripción de hasta 2000 y hasta 12 etiquetas de 1–40 caracteres, separadas por comas.</p>
 {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="success" role="status">{notice}</p>}
 <form aria-label="Editar metadatos" onSubmit={submit}><fieldset disabled={busy||pending}>
 <label>Título del documento<input required maxLength={160} value={title} onChange={e=>{dirty.current=true;setTitle(e.target.value);}}/></label>
 <label>Descripción del documento<textarea maxLength={2000} value={description} onChange={e=>{dirty.current=true;setDescription(e.target.value);}}/></label>
 <label>Etiquetas del documento<input value={tags} maxLength={500} onChange={e=>{dirty.current=true;setTags(e.target.value);}} placeholder="archivo, manual"/></label>
 </fieldset>{!conflict&&<button className="primary" disabled={busy}>{busy?'Guardando metadatos…':pending?'Reintentar edición pendiente':'Guardar metadatos'}</button>}</form>
 {pending&&!conflict&&<p className="caption">La edición y su clave se conservan en esta pestaña. Reintenta la misma operación para confirmar el resultado.</p>}
 {conflict&&<div className="conflict" role="group" aria-label="Resolver conflicto de metadatos"><p>No se ha sobrescrito el cambio confirmado. Consulta los metadatos actuales antes de decidir.</p>
 <button className="quiet" disabled={busy} onClick={review}>Consultar metadatos actuales</button>
 {current&&<div aria-label="Metadatos actuales"><p><strong>{current.title}</strong></p><p className="description">{current.description}</p><p>Etiquetas: {current.tags.join(', ')||'Sin etiquetas'}</p><p>Versión de metadatos: {current.metadata_version}</p></div>}
 <button className="quiet" disabled={busy||!current} onClick={prepare}>Preparar edición sobre los actuales</button></div>}
 </section>;
}
