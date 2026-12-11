import {backup,restore,environment,stopCluster} from './operational-core.mjs';
const [command,...args]=process.argv.slice(2);
function option(name){const i=args.indexOf(name);return i<0?undefined:args[i+1];}
if(command==='create'){const result=await backup(environment(option('--env')));console.log(JSON.stringify({backup:result.directory,identity:result.manifest.source,complete:result.manifest.complete,files:result.manifest.files.filter(f=>f.name==='database.dump'),dumpMs:result.manifest.dumpMs},null,2));}
else if(command==='restore'){if(!option('--backup'))throw Error('Indica --backup con la carpeta de respaldo.');const result=await restore(option('--backup'));await stopCluster(result.cluster.directory);console.log(JSON.stringify({...result.report,stopped:true,start:'npm run ops:cluster -- start --directory '+result.cluster.directory,configuration:result.config.path},null,2));}
else throw Error('Usa create [--env ruta] o restore --backup carpeta.');
