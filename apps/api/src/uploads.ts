import type { FastifyRequest } from 'fastify';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import { z } from 'zod';
import { HttpError } from './errors.js';
import { sha256 } from './security.js';
export const MAX_FILE=10*1024*1024;
const normalized=(value:string)=>value.normalize('NFC').replace(/\r\n?/g,'\n').trim();
const fieldsSchema=z.object({
 title:z.string().transform(normalized).pipe(z.string().min(1).max(160).regex(/^[^\u0000-\u001f\u007f]*$/u)),
 description:z.string().transform(normalized).pipe(z.string().max(2000).regex(/^[^\u0000-\u0008\u000b-\u001f\u007f]*$/u))
}).strict();
export interface FilePayload {content:Buffer;filename:string;mime:string;size:number;sha256:string}
export interface Upload extends FilePayload {title:string;description:string;fingerprint:string}
export interface RevisionUpload extends FilePayload {reason:string;base_revision_id:string}
const revisionFields=z.object({
 reason:z.string().transform(normalized).pipe(z.string().min(1).max(500).regex(/^[^\u0000-\u0008\u000b-\u001f\u007f]*$/u)),
 base_revision_id:z.uuid().transform(value=>value.toLowerCase())
}).strict();
export function safeFilename(raw:string) {
 const base=raw.replace(/\\/g,'/').split('/').pop()||'archivo';
 const clean=base.normalize('NFC').replace(/[^\p{L}\p{N}._ -]/gu,'_').replace(/^\.+/,'');
 return Array.from(clean).slice(-180).join('')||'archivo';
}
export async function validateFile(content:Buffer,rawName:string,declaredMime:string):Promise<FilePayload> {
 if(!content.length) throw new HttpError(400,'El archivo no puede estar vacío.');
 if(content.length>MAX_FILE) throw new HttpError(413,'El archivo supera el límite de 10 MiB.');
 const filename=safeFilename(rawName), extension=filename.toLowerCase().split('.').pop();
 const mimeByExt:Record<string,string>={pdf:'application/pdf',txt:'text/plain',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg'};
 const mime=extension?mimeByExt[extension]:undefined;
 if(!mime||declaredMime!==mime) throw new HttpError(415,'Formato no admitido o incoherente. Usa PDF, TXT UTF-8, PNG o JPEG.');
 try {
  if(mime==='text/plain') {
   const text=new TextDecoder('utf-8',{fatal:true}).decode(content);
   if(/[\u0000-\u0008\u000b\u000e-\u001f]/u.test(text)) throw Error('control');
  } else {
   const detected=await fileTypeFromBuffer(content);
   if(detected?.mime!==mime) throw Error('firma');
   if(mime==='application/pdf') {
    const pdf=await PDFDocument.load(content,{ignoreEncryption:false,updateMetadata:false});
    if(pdf.getPageCount()<1||!content.subarray(-2048).includes(Buffer.from('%%EOF'))) throw Error('pdf');
   } else {
    await sharp(content,{limitInputPixels:40_000_000,failOn:'warning'}).stats();
   }
  }
 } catch { throw new HttpError(415,'El contenido del archivo no corresponde a un formato válido admitido.'); }
 return {content,filename,mime,size:content.length,sha256:sha256(content)};
}
export async function validateUpload(fields:Record<string,string>,content:Buffer,rawName:string,declaredMime:string):Promise<Upload> {
 const parsed=fieldsSchema.safeParse({description:'',...fields});
 if(!parsed.success)throw new HttpError(400,'Revisa el título (1–160 caracteres) y la descripción (máximo 2000).');
 const file=await validateFile(content,rawName,declaredMime),metadata=parsed.data;
 return {...metadata,...file,fingerprint:sha256(JSON.stringify([metadata.title,metadata.description,file.filename,file.mime,file.size,file.sha256]))};
}
export async function validateRevisionUpload(fields:Record<string,string>,content:Buffer,rawName:string,declaredMime:string):Promise<RevisionUpload> {
 const parsed=revisionFields.safeParse(fields);
 if(!parsed.success)throw new HttpError(400,'Indica un motivo de 1–500 caracteres y una revisión de partida válida.');
 return {...parsed.data,...await validateFile(content,rawName,declaredMime)};
}
async function parseUpload(request:FastifyRequest,kind:'document'|'revision') {
 if(!request.isMultipart()) throw new HttpError(415,'La carga requiere multipart/form-data.');
 const fields:Record<string,string>={};
 let content:Buffer|undefined,filename='',mime='';
 for await(const part of request.parts({limits:{fileSize:MAX_FILE,files:1,fields:2,parts:3,fieldNameSize:32,fieldSize:8000,headerPairs:24,headerSize:4096}})) {
  if(part.type==='file') {
   if(part.fieldname!=='file'||content) throw new HttpError(400,'Selecciona un único archivo.');
   content=await part.toBuffer(); filename=part.filename;mime=part.mimetype;
   if(part.file.truncated) throw new HttpError(413,'El archivo supera el límite de 10 MiB.');
  } else {
   if(!(kind==='document'?['title','description']:['reason','base_revision_id']).includes(part.fieldname)||Object.hasOwn(fields,part.fieldname)||part.valueTruncated||part.fieldnameTruncated||typeof part.value!=='string') throw new HttpError(400,'Campos de carga no válidos.');
   fields[part.fieldname]=part.value;
  }
 }
 if(!content) throw new HttpError(400,'Selecciona un archivo.');
 return kind==='document'?validateUpload(fields,content,filename,mime):validateRevisionUpload(fields,content,filename,mime);
}

export function receiveUpload(request:FastifyRequest):Promise<Upload>;
export function receiveUpload(request:FastifyRequest,kind:'revision'):Promise<RevisionUpload>;
export async function receiveUpload(request:FastifyRequest,kind:'document'|'revision'='document') {
 let received=0;
 let rejectLimit:(error:Error)=>void=()=>{};
 const limit=new Promise<never>((_resolve,reject)=>{rejectLimit=reject;});
 const count=(chunk:Buffer)=>{received+=chunk.length;if(received>MAX_FILE+32768)rejectLimit(new HttpError(413,'La carga supera el límite permitido.'));};
 request.raw.on('data',count);
 try {
  const upload=await Promise.race([parseUpload(request,kind),limit]);
  if(received-upload.size>32768)throw new HttpError(413,'La sobrecarga multipart supera el límite permitido.');
  return upload;
 } finally {request.raw.off('data',count);}
}