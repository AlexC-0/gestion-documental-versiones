import { pg_ctl,initdb,postgres } from '@embedded-postgres/windows-x64';
import { execFileSync,spawnSync } from 'node:child_process';
import { existsSync,readFileSync,writeFileSync,mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
process.loadEnvFile('.env');
const dir=resolve('.local/pgdata'),log=resolve('.local/postgres.log');
const command=process.argv[2]??'start';
if(!['start','stop','status'].includes(command)) throw Error('Comando no permitido.');
if(command==='stop') {execFileSync(pg_ctl,['-D',dir,'stop','-m','fast','-w'],{stdio:'inherit'});process.exit(0);}
if(command==='status') {const r=spawnSync(pg_ctl,['-D',dir,'status'],{stdio:'inherit'});process.exit(r.status??1);}
if(!existsSync(dir+'/PG_VERSION')) {
 mkdirSync('.local',{recursive:true});
 const pass=resolve('.local/initdb-password');
 writeFileSync(pass,process.env.P13_OWNER_PASSWORD+'\n');
 try {execFileSync(initdb,['-D',dir,'-U','p13_owner','--pwfile='+pass,'--auth=scram-sha-256','--encoding=UTF8','--locale=C'],{stdio:'inherit'});}
 finally {const {unlinkSync}=await import('node:fs');unlinkSync(pass);}
 writeFileSync(dir+'/postgresql.conf',readFileSync(dir+'/postgresql.conf','utf8')+"\nlisten_addresses = '127.0.0.1'\nport = 55413\n");
}
const status=spawnSync(pg_ctl,['-D',dir,'status'],{stdio:'ignore'});
if(status.status!==0) execFileSync(pg_ctl,['-D',dir,'-l',log,'-w','start'],{stdio:'inherit'});
execFileSync(postgres,['--version'],{stdio:'inherit'});
