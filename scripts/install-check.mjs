import {install,stopCluster} from './operational-core.mjs';
const result=await install();await stopCluster(result.cluster.directory);console.log(JSON.stringify({cluster:result.cluster.directory,source:result.source,configuration:result.config.path,commands:result.commands,stopped:true},null,2));
