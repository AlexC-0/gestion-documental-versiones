import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {api,ApiError,permissionName,type Session,type Document} from './api';
import './style.css';
import {RevisionHistory} from './RevisionHistory';
import {AccessManager} from './AccessManager';

function App() {
 const [session,setSession]=useState<Session|null>(null),[checking,setChecking]=useState(true);
 const [documents,setDocuments]=useState<Document[]>([]),[selected,setSelected]=useState<Document|null>(null);
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false);
 const [offset,setOffset]=useState(0);
 const [revisionPending,setRevisionPending]=useState(false);
 const fileRef=useRef<HTMLInputElement>(null),formRef=useRef<HTMLFormElement>(null);
 const pending=useRef<{key:string;body:FormData}|null>(null);
 const [hasPending,setHasPending]=useState(false);
 const [downloadBusy,setDownloadBusy]=useState(false);
 useEffect(()=>{api<Session>('/api/auth/session').then(setSession).catch(e=>{if(!(e instanceof ApiError&&e.status===401))setError(e.message);}).finally(()=>setChecking(false));},[]);
 useEffect(()=>{if(session)void list(0);else{setDocuments([]);setSelected(null);setOffset(0);pending.current=null;setHasPending(false);}},[session?.user.id]);
 function failure(e:unknown) {
  const err=e instanceof TypeError?new Error('No se pudo conectar con el servidor. Reintenta en unos segundos.'):e instanceof Error?e:new Error('No se pudo completar la operación.');
  setError(err.message);
  if(e instanceof ApiError&&e.status===401)setSession(null);
  if(e instanceof ApiError&&e.status===404&&selected){setSelected(null);setRevisionPending(false);setDocuments(rows=>rows.filter(row=>row.id!==selected.id));setNotice('El documento ya no está disponible para tu cuenta.');void list(offset);}
  if(e instanceof ApiError&&e.status===403&&selected){void api<Document>('/api/documents/'+selected.id).then(doc=>{setSelected(doc);setNotice('Tu acceso actual es '+permissionName[doc.permission].toLowerCase()+'.');}).catch(failure);}
 }
 async function list(page:number) {
  setLoading(true);
  try {const result=await api<{documents:Document[]}>('/api/documents?limit=20&offset='+page);setDocuments(result.documents);setOffset(page);}
  catch(e){failure(e);}finally{setLoading(false);}
 }
 useEffect(()=>{
  if(!session)return;
  const refresh=()=>{void list(offset);if(selected)void detail(selected.id);};
  window.addEventListener('focus',refresh);return()=>window.removeEventListener('focus',refresh);
 },[session?.user.id,selected?.id,offset]);
 async function login(event:React.FormEvent<HTMLFormElement>) {
  event.preventDefault();if(busy)return;setBusy(true);setError('');setNotice('');
  const form=event.currentTarget,data=new FormData(form);
  const credentials={username:String(data.get('username')),password:String(data.get('password'))};
  form.reset();
  try{setSession(await api<Session>('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(credentials)}));}
  catch(e){failure(e);}finally{setBusy(false);}
 }
 async function logout() {
  setBusy(true);setError('');setNotice('');
  try{await api('/api/auth/logout',{method:'POST'},session?.csrf);setSession(null);}
  catch(e){failure(e);}finally{setBusy(false);}
 }
 async function detail(id:string) {
  setLoading(true);setError('');
  try{setSelected(await api<Document>('/api/documents/'+id));}
  catch(e){failure(e);}finally{setLoading(false);}
 }
 async function upload(event?:React.FormEvent<HTMLFormElement>) {
  event?.preventDefault();if(busy)return;
  if(!pending.current) {
   if(!formRef.current||!fileRef.current?.files?.length)return;
   pending.current={key:crypto.randomUUID(),body:new FormData(formRef.current)};
  }
  setHasPending(true);setBusy(true);setError('');setNotice('');
  try{
   const result=await api<{id:string;revision_id:string;revision:number}>('/api/documents',{method:'POST',headers:{'Idempotency-Key':pending.current.key},body:pending.current.body},session?.csrf);
   // La intención se mantiene hasta recibir el éxito confirmado.
   pending.current=null;setHasPending(false);formRef.current?.reset();
   setNotice('Documento creado · '+result.id+' · Revisión '+result.revision);
   await list(0);await detail(result.id);
  }catch(e){
   if(e instanceof ApiError&&e.status<500&&e.status!==429){pending.current=null;setHasPending(false);}
   failure(e);
  }finally{setBusy(false);}
 }
 async function downloadFile() {
  if(!selected||downloadBusy)return;setDownloadBusy(true);setError('');
  try{
   const response=await fetch('/api/documents/'+selected.id+'/revisions/'+selected.revision_id+'/download',{credentials:'same-origin'});
   if(!response.ok){const data=await response.json();throw new ApiError(response.status,data.error);}
   const blob=await response.blob(),url=URL.createObjectURL(blob),a=document.createElement('a');
   a.href=url;a.download=selected.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){failure(e);}finally{setDownloadBusy(false);}
 }
 if(checking)return <main className="loading" role="status">Comprobando sesión…</main>;
 return <><header className="top"><a className="brand" href="/" aria-label="Gestión documental"><span className="mark" aria-hidden="true">GD</span><span>Gestión documental<small>ARCHIVO PRIVADO</small></span></a>{session&&<div className="account"><span>{session.user.username}</span><button className="quiet" onClick={logout} disabled={busy}>Cerrar sesión</button></div>}</header>
 {!session?<main className="welcome"><section><p className="eyebrow">UN ORIGINAL. UNA REFERENCIA.</p><h1>Tus documentos,<br/>con su origen intacto.</h1><p className="intro">Conserva cada revisión y recupera exactamente el archivo que subiste. Acceso controlado para cada cuenta.</p><div className="principles"><span>01 <b>Archivo original</b></span><span>02 <b>Acceso autorizado</b></span><span>03 <b>Integridad SHA-256</b></span></div></section><section className="login panel"><p className="eyebrow">ACCESO AL ARCHIVO</p><h2>Iniciar sesión</h2><p>Utiliza una cuenta de demostración habilitada.</p><form onSubmit={login}><label>Usuario<input name="username" autoComplete="username" required maxLength={80}/></label><label>Contraseña<input name="password" type="password" autoComplete="current-password" required maxLength={256}/></label><button className="primary" disabled={busy}>{busy?'Verificando…':'Entrar al archivo'}<span aria-hidden="true">→</span></button></form>{error&&<p className="error" role="alert">{error}</p>}</section></main>
 :<main className="workspace"><div className="page-heading"><div><p className="eyebrow">BIBLIOTECA PRIVADA</p><h1>Mis documentos<span className="dot">.</span></h1><p>Originales conservados, acceso bajo tu cuenta.</p></div><span className="badge">VERSIONES DEL DOCUMENTO</span></div>
 {error&&<div className="error" role="alert">{error}</div>}{notice&&<div className="success" role="status">{notice}</div>}
 <div className="columns"><section className="library panel" aria-labelledby="library-title"><div className="section-heading"><h2 id="library-title">Archivo</h2><button className="quiet" disabled={loading} onClick={()=>list(offset)}>Actualizar</button></div>
 {loading&&<p role="status">Cargando documentos…</p>}{!documents.length&&!loading?<div className="empty"><span aria-hidden="true">▤</span><h3>Tu archivo empieza aquí</h3><p>Carga un documento para guardar su primera revisión.</p></div>:<ul className="document-list">{documents.map(d=><li key={d.id}><button className={selected?.id===d.id?'document active':'document'} disabled={revisionPending} onClick={()=>detail(d.id)}><span className="file-icon" aria-hidden="true">{d.filename.split('.').pop()?.toUpperCase()}</span><span className="document-label"><strong>{d.title}</strong><small>{d.owned?'Propio':'Compartido'} · {permissionName[d.permission]}</small><small>{d.filename} · {d.size.toLocaleString('es-ES')} bytes</small></span><span className="revision">R{d.revision}</span></button></li>)}</ul>}
 <div className="pagination"><button className="quiet" disabled={offset===0||loading} onClick={()=>list(Math.max(0,offset-20))}>Anterior</button><small>Página {offset/20+1}</small><button className="quiet" disabled={documents.length<20||loading} onClick={()=>list(offset+20)}>Siguiente</button></div>
 {selected&&<article className="detail" aria-labelledby="detail-title"><p className="eyebrow">REVISIÓN VIGENTE · {selected.revision}</p><h2 id="detail-title">{selected.title}</h2><p className="caption">{selected.owned?'Documento propio':'Documento compartido'} · Acceso: {permissionName[selected.permission]}</p><button className="quiet" onClick={async()=>{await list(offset);await detail(selected.id);}}>Actualizar documento</button>{selected.description&&<p className="description">{selected.description}</p>}<dl><dt>Documento</dt><dd className="mono">{selected.id}</dd><dt>Nombre original saneado</dt><dd>{selected.filename}</dd><dt>Tamaño</dt><dd>{selected.size.toLocaleString('es-ES')} bytes</dd><dt>Formato</dt><dd>{selected.mime}</dd><dt>SHA-256</dt><dd className="mono hash">{selected.sha256}</dd></dl><button className="primary" onClick={downloadFile} disabled={downloadBusy}>{downloadBusy?'Verificando y descargando…':'Descargar archivo'}<span aria-hidden="true">↓</span></button><p className="caption">La integridad se comprueba antes de cada descarga.</p><RevisionHistory key={selected.id} document={selected} csrf={session.csrf} onChanged={async()=>{await list(offset);await detail(selected.id);}} onAuthError={failure} onIntentChange={setRevisionPending}/>{selected.permission==='owner'&&<AccessManager documentId={selected.id} csrf={session.csrf} onAccessError={failure}/>}</article>}</section>
 <aside className="upload panel"><p className="eyebrow">AÑADIR AL ARCHIVO</p><h2>Nuevo documento</h2><p>El archivo se conserva sin alterar sus bytes.</p><form aria-label="Nuevo documento" ref={formRef} onSubmit={upload}><fieldset disabled={busy||hasPending||revisionPending}><label>Título<input name="title" required maxLength={160} placeholder="Ej. Guía de bienvenida"/></label><label>Descripción <span className="optional">opcional</span><textarea name="description" rows={3} maxLength={2000} placeholder="Un poco de contexto para este documento"/></label><label className="file-label">Archivo<input ref={fileRef} name="file" type="file" accept=".pdf,.txt,.png,.jpg,.jpeg" required/><small>PDF, TXT UTF-8, PNG o JPEG · Hasta 10 MiB<br/>Un archivo por carga.</small></label></fieldset><button className="primary" disabled={busy||revisionPending}>{busy?'Guardando revisión…':hasPending?'Reintentar la misma carga':'Guardar primera revisión'}<span aria-hidden="true">↑</span></button></form>{hasPending&&!busy&&<p className="caption">La solicitud y su clave se conservan en esta pestaña para reintentar sin duplicados. Evita recargar hasta resolverla.</p>}<div className="privacy"><span aria-hidden="true">◈</span><p><strong>Privado al crearlo</strong><br/>Después puedes compartirlo como propietario.</p></div></aside></div></main>}
 <footer>Gestión documental <span>Originales conservados · Historial de revisiones</span></footer></>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
