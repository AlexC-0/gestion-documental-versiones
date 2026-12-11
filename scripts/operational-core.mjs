import pg from 'pg';
import {pg_ctl,initdb,postgres} from '@embedded-postgres/windows-x64';
import {execFileSync,spawnSync,spawn} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,writeFileSync,renameSync,unlinkSync,statSync,lstatSync,openSync,closeSync} from 'node:fs';
import {resolve,relative,isAbsolute,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseEnv} from 'node:util';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
export const root=fileURLToPath(new URL('../',import.meta.url));
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export function json(path,value){writeFileSync(path,JSON.stringify(value,null,2)+'\n',{flag:'wx'});}
export function local(path){
 const full=resolve(root,path),rel=relative(resolve(root,'.local'),full);
 if(!rel||rel.startsWith('..')||isAbsolute(rel))throw Error('Ruta operativa fuera de .local.');
 for(let p=full;p!==resolve(root);p=dirname(p))if(existsSync(p)&&lstatSync(p).isSymbolicLink())throw Error('Ruta operativa con enlace simbólico.');
 return full;
}
export async function freePort(){const s=createServer();await new Promise((ok,no)=>{s.once('error',no);s.listen(0,'127.0.0.1',ok);});const port=s.address().port;await new Promise(ok=>s.close(ok));return port;}
export function environment(path=resolve(root,'.env')){
 path=resolve(root,path);if(path!==resolve(root,'.env'))local(path);
 const env=parseEnv(readFileSync(path,'utf8'));const owner=new URL(env.MIGRATION_DATABASE_URL),runtime=new URL(env.DATABASE_URL);
 for(const [url,role] of [[owner,'p13_owner'],[runtime,'p13_runtime']])if(url.protocol!=='postgresql:'||url.hostname!=='127.0.0.1'||!url.port||!['/p13_dev','/p13_test'].includes(url.pathname)||url.username!==role||!url.password||url.search||url.hash)throw Error('Configuración documental no reconocida.');
 if(owner.host!==runtime.host||owner.pathname!==runtime.pathname)throw Error('Servidor o base de los roles no coinciden.');
 return {path,env,owner:owner.href,runtime:runtime.href,credentials:join(dirname(path),'.local/credentials.json')};
}
export async function identity(config){
 const url=new URL(config.owner),c=new pg.Client({connectionString:config.owner});await c.connect();
 try{
  const row=(await c.query(`SELECT host(inet_server_addr()) server,inet_server_port() port,current_database() database,current_user role,
   (SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname=current_database()) owner,
   (SELECT project FROM p13.project_identity) marker,current_setting('data_directory') data_directory,current_setting('server_version') version`)).rows[0];
  if(row.server!=='127.0.0.1'||row.port!==Number(url.port)||row.database!==url.pathname.slice(1)||row.owner!=='p13_owner'||row.role!=='p13_owner'||row.marker!=='p13-documentos')throw Error('Identidad del servidor documental incorrecta.');
  const r=new pg.Client({connectionString:config.runtime});await r.connect();
  try{const role=(await r.query("SELECT current_user role,rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls privileged FROM pg_roles WHERE rolname=current_user")).rows[0];if(role.role!=='p13_runtime'||role.privileged)throw Error('Rol de ejecución incorrecto.');row.runtime=role.role;}finally{await r.end();}
  return row;
 }finally{await c.end();}
}
const quoted=name=>'"'+name.replaceAll('"','""')+'"';
export async function state(client){
 const bad=(await client.query("SELECT count(*)::int n FROM p13.revisions WHERE size<>octet_length(content) OR sha256<>encode(sha256(content),'hex')")).rows[0].n;
 if(bad)throw Error('Hay revisiones con integridad incorrecta.');
 const tables=(await client.query("SELECT schemaname,tablename,tableowner FROM pg_tables WHERE schemaname IN ('p13','public') ORDER BY schemaname,tablename")).rows;
 if(!tables.some(t=>t.schemaname==='public'&&t.tablename==='p13_migrations'))throw Error('Falta el registro de migraciones.');
 const rows={};for(const table of tables){const name=table.schemaname+'.'+table.tablename;const expression=name==='p13.revisions'?"to_jsonb(t)-'content'||jsonb_build_object('content_sha256',encode(sha256(content),'hex'))":"to_jsonb(t)";rows[name]=(await client.query('SELECT '+expression+' row FROM '+quoted(table.schemaname)+'.'+quoted(table.tablename)+' t ORDER BY ('+expression+')::text')).rows.map(r=>r.row);}
 const catalog={tables};
 catalog.constraints=(await client.query("SELECT n.nspname schema,c.conname name,pg_get_constraintdef(c.oid) definition FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname IN ('p13','public') ORDER BY 1,2,3")).rows;
 catalog.triggers=(await client.query("SELECT n.nspname schema,t.tgname name,pg_get_triggerdef(t.oid) definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE NOT t.tgisinternal AND n.nspname IN ('p13','public') ORDER BY 1,2,3")).rows;
 catalog.indexes=(await client.query("SELECT schemaname,tablename,indexname,indexdef FROM pg_indexes WHERE schemaname IN ('p13','public') ORDER BY 1,2,3")).rows;
 catalog.tablePrivileges=(await client.query("SELECT table_schema,table_name,grantee,privilege_type,is_grantable FROM information_schema.role_table_grants WHERE table_schema IN ('p13','public') ORDER BY 1,2,3,4,5")).rows;
 catalog.columnPrivileges=(await client.query("SELECT table_schema,table_name,column_name,grantee,privilege_type,is_grantable FROM information_schema.column_privileges WHERE table_schema IN ('p13','public') ORDER BY 1,2,3,4,5,6")).rows;
 catalog.functions=(await client.query("SELECT n.nspname schema,p.proname name,pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('p13','public') ORDER BY 1,2,3")).rows;
 return {rows,catalog};
}
export function counts(snapshot){return Object.fromEntries(Object.entries(snapshot.rows).map(([name,rows])=>[name,rows.length]));}
export async function capture(config){const c=new pg.Client({connectionString:config.owner});await c.connect();try{await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const result=await state(c);await c.query('COMMIT');return result;}finally{await c.end();}}
function comparable(snapshot){const copy=structuredClone(snapshot);for(const c of copy.catalog.constraints)if(c.schema==='p13'&&c.name==='revisions_check'&&c.definition==='CHECK ((((size >= 1) AND (size <= 10485760)) AND (size = octet_length(content))))')c.definition='CHECK (((size >= 1) AND (size <= 10485760) AND (size = octet_length(content))))';return copy;}
export function compare(before,after){before=comparable(before);after=comparable(after);if(JSON.stringify(before)!==JSON.stringify(after)){
 const changed=[];for(const key of Object.keys(before.rows))if(JSON.stringify(before.rows[key])!==JSON.stringify(after.rows[key]))changed.push(key);
 if(JSON.stringify(before.catalog)!==JSON.stringify(after.catalog))changed.push('catálogo y privilegios');throw Error('Restauración o reinicio diferente: '+changed.join(', '));
 }return {exactRows:true,catalogEquivalent:true,checkNormalization:'Solo asociación AND conocida de revisions_check; las demás definiciones y privilegios se comparan completos',counts:counts(after),revisionContentHashes:true};}
export function tools(){const bin=local('.local/tools/postgresql-17.12/bin');const dump=bin+'/pg_dump.exe',restore=bin+'/pg_restore.exe';if(!existsSync(dump)||!existsSync(restore))throw Error('Ejecuta npm run db:tools antes del respaldo.');return {dump,restore};}
function pgArgs(config){const u=new URL(config.owner);return ['-h',u.hostname,'-p',u.port,'-U',u.username,'-d',u.pathname.slice(1),'--no-password'];}
function pgEnv(config){return {...process.env,PGPASSWORD:decodeURIComponent(new URL(config.owner).password),PGCONNECT_TIMEOUT:'10'};}
function tool(executable,args,env){const result=spawnSync(executable,args,{encoding:'utf8',env,windowsHide:true,maxBuffer:16*1024*1024});if(result.error||result.status!==0)throw Error('Herramienta PostgreSQL fallida: '+(result.stderr||result.error?.message||result.status));return {status:result.status,stdout:result.stdout,stderr:result.stderr};}
export async function backup(config){
 const source=await identity(config),{dump,restore}=tools(),directory=local('.local/backups/backup-'+randomUUID());mkdirSync(directory,{recursive:true});
 const c=new pg.Client({connectionString:config.owner});await c.connect();const begin=performance.now();
 try{
  await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const snapshot=(await c.query('SELECT pg_export_snapshot() id')).rows[0].id;
  const before=await state(c);json(directory+'/snapshot.json',before);
  const partial=directory+'/database.dump.partial',time=performance.now();const output=tool(dump,[...pgArgs(config),'--format=custom','--snapshot='+snapshot,'--file='+partial],pgEnv(config));const dumpMs=performance.now()-time;
  writeFileSync(directory+'/pg_dump.log',output.stdout+output.stderr,{flag:'wx'});
  const bytes=readFileSync(partial);if(bytes.length<5||bytes.subarray(0,5).toString()!=='PGDMP')throw Error('Archivo de respaldo incompleto.');
  const listing=tool(restore,['--list',partial],process.env);writeFileSync(directory+'/archive-list.txt',listing.stdout,{flag:'wx'});
  for(const name of Object.keys(before.rows)){const [schema,table]=name.split('.');if(!listing.stdout.includes('TABLE DATA '+schema+' '+table+' '))throw Error('El respaldo no contiene '+name);}
  renameSync(partial,directory+'/database.dump');
  const files=['database.dump','snapshot.json'];if(existsSync(config.credentials)){writeFileSync(directory+'/credentials.json',readFileSync(config.credentials),{flag:'wx'});files.push('credentials.json');}
  const manifest={complete:true,format:'custom',source,consistentSnapshot:true,createdAt:new Date().toISOString(),files:files.map(name=>{const b=readFileSync(directory+'/'+name);return {name,bytes:b.length,sha256:sha(b)};}),counts:counts(before),dumpMs,totalMs:performance.now()-begin,toolVersion:tool(dump,['--version'],process.env).stdout.trim()};
  await c.query('COMMIT');json(directory+'/manifest.json',manifest);return {directory,manifest};
 }catch(error){await c.query('ROLLBACK');json(directory+'/failure.json',{message:error.message,complete:false});throw error;}finally{await c.end();}
}
export function validateBackup(path){
 const directory=local(path),m=JSON.parse(readFileSync(directory+'/manifest.json','utf8'));
 if(!m.complete||m.format!=='custom'||!m.consistentSnapshot||m.source?.marker!=='p13-documentos'||!['p13_dev','p13_test'].includes(m.source.database)||m.source.owner!=='p13_owner'||!Array.isArray(m.files))throw Error('Manifiesto de respaldo no válido.');
 if(!['database.dump','snapshot.json'].every(n=>m.files.some(f=>f.name===n)))throw Error('Manifiesto de respaldo incompleto.');
 for(const f of m.files){if(!['database.dump','snapshot.json','credentials.json'].includes(f.name))throw Error('Archivo desconocido en respaldo.');const bytes=readFileSync(directory+'/'+f.name);if(bytes.length!==f.bytes||sha(bytes)!==f.sha256)throw Error('Respaldo alterado o incompleto: '+f.name);}
 tool(tools().restore,['--list',directory+'/database.dump'],process.env);return {directory,manifest:m};
}
export function cluster(path){const directory=local(path),m=JSON.parse(readFileSync(directory+'/cluster.json','utf8'));if(m.directory!==directory||m.data!==join(directory,'pgdata')||m.server!=='127.0.0.1'||!Number.isInteger(m.port)||m.port<1024||m.port>65535)throw Error('Descriptor de clúster no reconocido.');return m;}
function clusterConfig(m,database='postgres'){const secret=JSON.parse(readFileSync(m.directory+'/cluster-secrets.json','utf8'));return {connectionString:'postgresql://p13_owner:'+secret.owner+'@127.0.0.1:'+m.port+'/'+database};}
async function clusterIdentity(m){const c=new pg.Client(clusterConfig(m));await c.connect();try{const result=(await c.query("SELECT current_setting('data_directory') data,inet_server_port() port,(SELECT system_identifier::text FROM pg_control_system()) system")).rows[0];if(resolve(result.data)!==resolve(m.data)||result.port!==m.port||(m.system&&result.system!==m.system))throw Error('El proceso PostgreSQL no pertenece al clúster indicado.');return result;}finally{await c.end();}}
function control(m,args){const fd=openSync(m.directory+'/control-'+randomUUID()+'.log','wx');try{const result=spawnSync(pg_ctl,args,{windowsHide:true,stdio:['ignore',fd,fd],timeout:60000});if(result.error||result.status!==0)throw Error('Control PostgreSQL fallido; revisar el registro del clúster.');}finally{closeSync(fd);}}
export async function startCluster(path){const m=cluster(path);if(spawnSync(pg_ctl,['-D',m.data,'status'],{windowsHide:true,stdio:'ignore'}).status!==0)control(m,['-D',m.data,'-l',m.directory+'/postgres.log','-w','start']);return clusterIdentity(m);}
export async function stopCluster(path){const m=cluster(path);if(spawnSync(pg_ctl,['-D',m.data,'status'],{windowsHide:true,stdio:'ignore'}).status!==0)return {stopped:true,alreadyStopped:true};await clusterIdentity(m);control(m,['-D',m.data,'-m','fast','-w','stop']);if(spawnSync(pg_ctl,['-D',m.data,'status'],{windowsHide:true,stdio:'ignore'}).status===0)throw Error('El clúster sigue activo.');return {stopped:true};}
export async function createCluster(label){
 if(!/^[a-z-]+$/.test(label))throw Error('Nombre de recurso no válido.');
 const directory=local('.local/operations/'+label+'-'+randomUUID());mkdirSync(directory,{recursive:true});
 const m={directory,data:join(directory,'pgdata'),server:'127.0.0.1',port:await freePort()},secret={owner:randomBytes(32).toString('hex'),runtime:randomBytes(32).toString('hex')};json(directory+'/cluster.json',m);json(directory+'/cluster-secrets.json',secret);
 try{
 const pass=directory+'/initdb-password';writeFileSync(pass,secret.owner+'\n',{flag:'wx'});
 try{execFileSync(initdb,['-D',m.data,'-U','p13_owner','--pwfile='+pass,'--auth=scram-sha-256','--encoding=UTF8','--locale=C'],{windowsHide:true,stdio:'pipe'});}finally{unlinkSync(pass);}
 writeFileSync(m.data+'/postgresql.conf',readFileSync(m.data+'/postgresql.conf','utf8')+"\nlisten_addresses = '127.0.0.1'\nport = "+m.port+"\n");
 await startCluster(directory);m.system=(await clusterIdentity(m)).system;writeFileSync(directory+'/cluster.json',JSON.stringify(m,null,2)+'\n');
 const c=new pg.Client(clusterConfig(m));await c.connect();try{
  await c.query("CREATE ROLE p13_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '"+secret.runtime+"'");
  for(const db of ['p13_dev','p13_test'])await c.query('CREATE DATABASE '+db+' OWNER p13_owner');
 }finally{await c.end();}
 return m;
 }catch(error){try{await stopCluster(directory);}catch{}json(directory+'/failure.json',{message:error.message});throw error;}
}
export async function writeConfig(m,appDirectory,credentials){
 appDirectory=local(appDirectory);mkdirSync(appDirectory+'/.local',{recursive:true});const secret=JSON.parse(readFileSync(m.directory+'/cluster-secrets.json','utf8')),port=await freePort();
 const lines=['P13_OWNER_PASSWORD='+secret.owner,'P13_RUNTIME_PASSWORD='+secret.runtime];
 for(const [key,role,db,password] of [['DATABASE_URL','p13_runtime','p13_dev',secret.runtime],['MIGRATION_DATABASE_URL','p13_owner','p13_dev',secret.owner],['TEST_DATABASE_URL','p13_runtime','p13_test',secret.runtime],['TEST_MIGRATION_DATABASE_URL','p13_owner','p13_test',secret.owner]])lines.push(key+'=postgresql://'+role+':'+password+'@127.0.0.1:'+m.port+'/'+db);
 lines.push('CSRF_SECRET='+randomBytes(32).toString('hex'),'APP_ORIGIN=http://127.0.0.1:'+port,'PORT='+port,'COOKIE_SECURE=false','NODE_ENV=development','');
 writeFileSync(appDirectory+'/.env',lines.join('\n'),{flag:'wx'});json(appDirectory+'/.local/credentials.json',credentials);return environment(appDirectory+'/.env');
}
export async function restore(path){
 const {directory:backupDirectory,manifest}=validateBackup(path),begin=performance.now();const m=await createCluster('recovery');
 try{
  const cfg=await writeConfig(m,m.directory+'/app',existsSync(backupDirectory+'/credentials.json')?JSON.parse(readFileSync(backupDirectory+'/credentials.json','utf8')):{accounts:[]});
  if(manifest.source.database!=='p13_dev')throw Error('La recuperación de aceptación usa p13_dev; no se cambia el nombre lógico.');
  const c=new pg.Client({connectionString:cfg.owner});await c.connect();try{const objects=(await c.query("SELECT count(*)::int n FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema')")).rows[0].n;if(objects)throw Error('El destino no está vacío.');}finally{await c.end();}
  const time=performance.now();const output=tool(tools().restore,[...pgArgs(cfg),'--exit-on-error','--single-transaction',backupDirectory+'/database.dump'],pgEnv(cfg));const restoreMs=performance.now()-time;writeFileSync(m.directory+'/pg_restore.log',output.stdout+output.stderr,{flag:'wx'});
  const target=await identity(cfg),comparison=compare(JSON.parse(readFileSync(backupDirectory+'/snapshot.json','utf8')),await capture(cfg));
  const report={backup:backupDirectory,cluster:m.directory,target,comparison,restoreMs,totalMs:performance.now()-begin};json(m.directory+'/restoration.json',report);return {cluster:m,config:cfg,report};
 }catch(error){await stopCluster(m.directory);json(m.directory+'/failure.json',{message:error.message});throw error;}
}
export function cleanChildEnv(){return Object.fromEntries(Object.entries(process.env).filter(([key])=>!['DATABASE_URL','MIGRATION_DATABASE_URL','TEST_DATABASE_URL','TEST_MIGRATION_DATABASE_URL','P13_OWNER_PASSWORD','P13_RUNTIME_PASSWORD','CSRF_SECRET','APP_ORIGIN','PORT','COOKIE_SECURE','NODE_ENV'].includes(key)));}
export async function startApi(config,source=root){
 const log=local(join(dirname(config.path),'api-'+randomUUID()+'.log')),fd=openSync(log,'wx');
 const child=spawn(process.execPath,['--env-file='+config.path,join(source,'apps/api/dist/server.js')],{cwd:source,env:cleanChildEnv(),windowsHide:true,stdio:['ignore',fd,fd]});closeSync(fd);const origin=config.env.APP_ORIGIN;
 for(let i=0;i<200;i++){if(child.exitCode!==null)throw Error('La API no arrancó; revisar '+log);try{const r=await fetch(origin+'/api/auth/session',{signal:AbortSignal.timeout(1000)});if(r.status===401)return {child,origin,log,source};}catch{}await delay(100);}
 child.kill('SIGTERM');throw Error('La API no respondió en el origen configurado.');
}
export async function stopApi(api){if(!api||api.child.exitCode!==null)return;await new Promise((ok,no)=>{const timer=setTimeout(()=>no(Error('La API propia no terminó.')),10000);api.child.once('exit',()=>{clearTimeout(timer);ok();});api.child.kill('SIGTERM');});}
export function sourceManifest(){return execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean).map(path=>({path,bytes:statSync(join(root,path)).size,sha256:sha(readFileSync(join(root,path)))})).sort((a,b)=>a.path.localeCompare(b.path));}
export function runNpm(args,cwd,log){const env=cleanChildEnv();const result=spawnSync('cmd.exe',['/d','/c','npm.cmd',...args],{cwd,env,windowsHide:true,encoding:'utf8',maxBuffer:16*1024*1024});writeFileSync(log,result.stdout+result.stderr,{flag:'wx'});if(result.error||result.status!==0)throw Error('Comando npm fallido; revisar '+log);return {command:'npm '+args.join(' '),status:result.status,log};}
export async function install(){
 const m=await createCluster('installation');try{
  const source=m.directory+'/source';mkdirSync(source);const files=sourceManifest();for(const f of files){if(f.path.startsWith('.local/')||f.path.startsWith('node_modules/')||f.path.includes('/dist/')||f.path==='.env')throw Error('La copia contiene recursos locales.');const target=join(source,f.path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,readFileSync(join(root,f.path)),{flag:'wx'});}
  json(m.directory+'/sources.json',{files});
  const accounts={accounts:['ana.demo','bruno.demo','carla.demo'].map(username=>({username,password:randomBytes(24).toString('base64url')}))};const cfg=await writeConfig(m,source,accounts),commands=[];
  for(const args of [['ci'],['run','db:migrate'],['run','db:seed'],['run','db:seed'],['run','db:test:prepare'],['run','typecheck'],['run','build']])commands.push(runNpm(args,source,m.directory+'/npm-'+commands.length+'.log'));
  const id=await identity(cfg);json(m.directory+'/installation.json',{source,files:files.length,identity:id,commands,exactSourceBytes:true,newLocalConfiguration:true});return {cluster:m,config:cfg,source,commands};
 }catch(error){await stopCluster(m.directory);json(m.directory+'/failure.json',{message:error.message});throw error;}
}
