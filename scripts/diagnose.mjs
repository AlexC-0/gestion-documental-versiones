import {environment,identity,capture,counts} from './operational-core.mjs';
const args=process.argv.slice(2);const cfg=environment(args[0]==='--env'?args[1]:undefined);console.log(JSON.stringify({identity:await identity(cfg),integrity:true,counts:counts(await capture(cfg))},null,2));
