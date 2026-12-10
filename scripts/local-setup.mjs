import { randomBytes } from 'node:crypto';
import {ensureDemoAccounts} from './demo-accounts.mjs';
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = new URL('../', import.meta.url);
process.chdir(fileURLToPath(root));
mkdirSync('.local', { recursive: true });
if (!existsSync('.env')) {
 const owner = randomBytes(32).toString('hex'), runtime = randomBytes(32).toString('hex');
 const creds = { accounts: [{username:'ana.demo', password:randomBytes(18).toString('base64url')},{username:'bruno.demo',password:randomBytes(18).toString('base64url')}] };
 writeFileSync('.local/credentials.json', JSON.stringify(creds,null,2)+'\n');
 writeFileSync('.env', [
  'P13_OWNER_PASSWORD='+owner, 'P13_RUNTIME_PASSWORD='+runtime,
  'MIGRATION_DATABASE_URL=postgresql://p13_owner:'+owner+'@127.0.0.1:55413/p13_dev',
  'DATABASE_URL=postgresql://p13_runtime:'+runtime+'@127.0.0.1:55413/p13_dev',
  'TEST_MIGRATION_DATABASE_URL=postgresql://p13_owner:'+owner+'@127.0.0.1:55413/p13_test',
  'TEST_DATABASE_URL=postgresql://p13_runtime:'+runtime+'@127.0.0.1:55413/p13_test',
  'CSRF_SECRET='+randomBytes(32).toString('hex'), 'APP_ORIGIN=http://127.0.0.1:3013',
  'PORT=3013','COOKIE_SECURE=false',''
 ].join('\n'));
}
if (!existsSync('.local/credentials.json')) throw Error('Faltan credenciales locales; no se sobrescribe configuración existente.');
ensureDemoAccounts();
if(process.argv.includes('--docker')||process.platform!=='win32') execFileSync('docker',['compose','--env-file','.env','up','-d','--wait'],{stdio:'inherit'});
else execFileSync(process.execPath,['scripts/portable-db.mjs','start'],{stdio:'inherit'});
process.loadEnvFile('.env');
const { default: pg } = await import('pg');
const bootstrapUrl=new URL(process.env.MIGRATION_DATABASE_URL);
if(bootstrapUrl.hostname!=='127.0.0.1'||bootstrapUrl.port!=='55413'||bootstrapUrl.username!=='p13_owner'||bootstrapUrl.pathname!=='/p13_dev'||!/^[a-f0-9]{64}$/.test(process.env.P13_RUNTIME_PASSWORD??'')) throw Error('Configuración del clúster documental no reconocida.');
bootstrapUrl.pathname='/postgres';
const client = new pg.Client({connectionString:bootstrapUrl.href});
await client.connect();
try {
 const role = await client.query("SELECT rolname FROM pg_roles WHERE rolname='p13_runtime'");
 if (!role.rowCount) await client.query("CREATE ROLE p13_runtime LOGIN PASSWORD '"+process.env.P13_RUNTIME_PASSWORD+"'");
 const dev=await client.query("SELECT datname FROM pg_database WHERE datname='p13_dev'");
 if(!dev.rowCount) await client.query('CREATE DATABASE p13_dev OWNER p13_owner');
 const db = await client.query("SELECT datname FROM pg_database WHERE datname='p13_test'");
 if (!db.rowCount) await client.query('CREATE DATABASE p13_test OWNER p13_owner');
 console.log('PostgreSQL de Gestión documental preparado: p13_dev y p13_test. Credenciales solo en .local/credentials.json.');
} finally { await client.end(); }
