import pg from 'pg';
import { readFileSync, readdirSync } from 'node:fs';
import { randomBytes, scrypt as derive } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt=promisify(derive);
const command=process.argv[2], test=command==='prepare-test';
if (!['migrate','seed','prepare-test'].includes(command)) throw Error('Comando no permitido.');
const url=process.env[test?'TEST_MIGRATION_DATABASE_URL':'MIGRATION_DATABASE_URL'];
const expected=test?'p13_test':'p13_dev';
if (!url || new URL(url).pathname!=='/'+expected) throw Error('Destino de Gestión documental no verificado.');
const c=new pg.Client({connectionString:url}); await c.connect();
try {
 const identity=(await c.query('SELECT current_database() db,current_user usr')).rows[0];
 if(identity.db!==expected || identity.usr!=='p13_owner') throw Error('Identidad de migración incorrecta.');
 if(command!=='seed') {
  await c.query('BEGIN');
  try {
   await c.query("SELECT pg_advisory_xact_lock(130013)");
   await c.query('CREATE TABLE IF NOT EXISTS public.p13_migrations(name text PRIMARY KEY, sha256 text NOT NULL)');
   const {createHash}=await import('node:crypto');
   for(const name of readdirSync('db/migrations').filter(x=>x.endsWith('.sql')).sort()) {
    const source=readFileSync('db/migrations/'+name,'utf8'), hash=createHash('sha256').update(source).digest('hex');
    const prior=(await c.query('SELECT sha256 FROM public.p13_migrations WHERE name=$1',[name])).rows[0];
    if(prior) { if(prior.sha256!==hash) throw Error('Migración aplicada modificada: '+name); continue; }
    await c.query(source.replace('CURRENT_DATABASE_PLACEHOLDER',expected));
    await c.query('INSERT INTO public.p13_migrations VALUES($1,$2)',[name,hash]);
   }
   await c.query('COMMIT');
  } catch(e) { await c.query('ROLLBACK'); throw e; }
 }
 if(command==='seed'||test) {
  const marker=await c.query("SELECT project FROM p13.project_identity");
  if(marker.rows[0]?.project!=='p13-documentos') throw Error('Marcador de Gestión documental ausente.');
  const credentials=JSON.parse(readFileSync('.local/credentials.json','utf8'));
  for(const a of credentials.accounts) {
   const salt=randomBytes(16).toString('hex');
   const hash=await scrypt(a.password,salt,64,{N:16384,r:8,p:1,maxmem:64*1024*1024});
   await c.query('INSERT INTO p13.users(username,password_hash) VALUES($1,$2) ON CONFLICT(username) DO NOTHING',[a.username,'scrypt$'+salt+'$'+hash.toString('hex')]);
  }
 }
 console.log(command+' correcto en '+expected+'; sin borrados ni sustitución de cuentas existentes.');
} finally { await c.end(); }
