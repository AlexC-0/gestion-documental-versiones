import { createHash,createHmac,randomBytes,scrypt,timingSafeEqual } from 'node:crypto';
export const sha256=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
export const token=()=>randomBytes(32).toString('base64url');
export const csrf=(session:string,secret:string)=>createHmac('sha256',secret).update(session).digest('hex');
export async function verifyPassword(password:string,encoded:string) {
 const [algorithm,salt,hex]=encoded.split('$');
 if(algorithm!=='scrypt'||!salt||!hex) return false;
 const derived=await new Promise<Buffer>((resolve,reject)=>scrypt(password,salt,64,{N:16384,r:8,p:1,maxmem:64*1024*1024},(e,key)=>e?reject(e):resolve(key)));
 const stored=Buffer.from(hex,'hex');
 return stored.length===derived.length&&timingSafeEqual(stored,derived);
}
export function equal(a:string,b:string) {
 const x=Buffer.from(a),y=Buffer.from(b); return x.length===y.length&&timingSafeEqual(x,y);
}
