import {startCluster,stopCluster,cluster} from './operational-core.mjs';
const [command,flag,path]=process.argv.slice(2);if(flag!=='--directory'||!path)throw Error('Indica --directory con el clúster propio.');
if(command==='start')console.log(JSON.stringify(await startCluster(path)));
else if(command==='stop')console.log(JSON.stringify(await stopCluster(path)));
else if(command==='describe'){const m=cluster(path);console.log(JSON.stringify({directory:m.directory,server:m.server,port:m.port,data:m.data,system:m.system},null,2));}
else throw Error('Usa start, stop o describe.');
