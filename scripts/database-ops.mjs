import {readFileSync,readdirSync} from 'node:fs';
import {ensureDemoAccounts} from './demo-accounts.mjs';
import {createHash,randomBytes,scrypt as derive} from 'node:crypto';
import {promisify} from 'node:util';
const scrypt=promisify(derive);
export async function migrate(c,database,through) {
 if(!/^p13_(dev|test|test_(upgrade|install)_[a-f0-9]{8})$/.test(database))throw Error('Destino documental no permitido.');
 await c.query('BEGIN');
 try {
  await c.query('SELECT pg_advisory_xact_lock(130013)');
  await c.query('CREATE TABLE IF NOT EXISTS public.p13_migrations(name text PRIMARY KEY, sha256 text NOT NULL)');
  const names=readdirSync('db/migrations').filter(x=>x.endsWith('.sql')).sort();
  if(through&&!names.includes(through))throw Error('Migración límite desconocida.');
  for(const name of names) {
   if(through&&name>through)break;
   const source=readFileSync('db/migrations/'+name,'utf8');
   const hash=createHash('sha256').update(source).digest('hex');
   const prior=(await c.query('SELECT sha256 FROM public.p13_migrations WHERE name=$1',[name])).rows[0];
   if(prior) {if(prior.sha256!==hash)throw Error('Migración aplicada modificada: '+name);continue;}
   await c.query(source.replace('CURRENT_DATABASE_PLACEHOLDER',database));
   await c.query('INSERT INTO public.p13_migrations VALUES($1,$2)',[name,hash]);
  }
  await c.query('COMMIT');
 }catch(e){await c.query('ROLLBACK');throw e;}
}
export async function seed(c) {
 const marker=await c.query('SELECT project FROM p13.project_identity');
 if(marker.rows[0]?.project!=='p13-documentos')throw Error('Marcador de Gestión documental ausente.');
 const accounts=ensureDemoAccounts();
 for(const account of accounts) {
  const salt=randomBytes(16).toString('hex');
  const hash=await scrypt(account.password,salt,64,{N:16384,r:8,p:1,maxmem:64*1024*1024});
  await c.query('INSERT INTO p13.users(username,password_hash) VALUES($1,$2) ON CONFLICT(username) DO NOTHING',[account.username,'scrypt$'+salt+'$'+hash.toString('hex')]);
 }
}
