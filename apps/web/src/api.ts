export interface Session {user:{id:string;username:string};csrf:string}
export interface Document {permission:'owner'|'editor'|'reader';owned:boolean;metadata_version:number;id:string;title:string;description:string;tags:string[];created_at:string;updated_at:string;revision_id:string;revision:number;filename:string;mime:string;size:number;sha256:string}
export class ApiError extends Error {constructor(public status:number,message:string){super(message);}}
export async function api<T>(url:string,options:RequestInit={},csrf?:string):Promise<T> {
 const headers=new Headers(options.headers);
 if(options.method&&options.method!=='GET') {headers.set('X-P13-Request','1');if(csrf)headers.set('X-CSRF-Token',csrf);}
 const response=await fetch(url,{...options,headers,credentials:'same-origin'}).catch(()=>{throw new Error('No se pudo conectar con el servidor. Conserva esta pestaña y reintenta.');});
 if(!response.ok) {
  const data=await response.json().catch(()=>({error:'No se pudo completar la solicitud.'}));
  throw new ApiError(response.status,data.error??'No se pudo completar la solicitud.');
 }
 return response.status===204?undefined as T:response.json();
}

export const permissionName={owner:'Propietario',editor:'Editor',reader:'Lector'};
