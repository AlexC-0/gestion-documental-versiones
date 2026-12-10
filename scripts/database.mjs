import pg from 'pg';
import {migrate,seed} from './database-ops.mjs';
const command=process.argv[2], test=command==='prepare-test';
if(!['migrate','seed','prepare-test'].includes(command))throw Error('Comando no permitido.');
const url=process.env[test?'TEST_MIGRATION_DATABASE_URL':'MIGRATION_DATABASE_URL'];
const expected=test?'p13_test':'p13_dev';
if(!url||new URL(url).pathname!=='/'+expected)throw Error('Destino de Gestión documental no verificado.');
const c=new pg.Client({connectionString:url});await c.connect();
try {
 const identity=(await c.query('SELECT current_database() db,current_user usr')).rows[0];
 if(identity.db!==expected||identity.usr!=='p13_owner')throw Error('Identidad de migración incorrecta.');
 if(command!=='seed')await migrate(c,expected);
 if(command==='seed'||test)await seed(c);
 console.log(command+' correcto en '+expected+'; sin borrados ni sustitución de cuentas existentes.');
}finally{await c.end();}
