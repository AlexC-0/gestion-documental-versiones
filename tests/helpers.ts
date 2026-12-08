import assert from 'node:assert/strict';
import pg from 'pg';
import { readFileSync } from 'node:fs';
export const accounts=JSON.parse(readFileSync('.local/credentials.json','utf8')).accounts as {username:string;password:string}[];
export async function assertTestDatabase() {
 const url=process.env.TEST_DATABASE_URL;
 assert.ok(url);assert.equal(new URL(url).pathname,'/p13_test');
 const client=new pg.Client({connectionString:url});await client.connect();
 try {
  const x=(await client.query("SELECT current_database() db,current_user usr,(SELECT project FROM p13.project_identity) marker")).rows[0];
  assert.deepEqual(x,{db:'p13_test',usr:'p13_runtime',marker:'p13-documentos'});
  const ownership=(await client.query("SELECT pg_get_userbyid(datdba) owner FROM pg_database WHERE datname=current_database()")).rows[0];
  assert.equal(ownership.owner,'p13_owner');
 } finally{await client.end();}
 return url;
}
export async function login(base:string,index=0) {
 const response=await fetch(base+'/api/auth/login',{method:'POST',headers:{Origin:base,'X-P13-Request':'1','Content-Type':'application/json'},body:JSON.stringify(accounts[index])});
 assert.equal(response.status,200);
 const cookie=response.headers.get('set-cookie')!.split(';')[0]!;
 const data=await response.json() as {user:{id:string;username:string};csrf:string};
 return {...data,cookie};
}
export function multipart(title:string,bytes:Buffer,name='patron.png',mime='image/png',description='Prueba ficticia') {
 const form=new FormData();form.append('title',title);form.append('description',description);form.append('file',new Blob([new Uint8Array(bytes)],{type:mime}),name);return form;
}
