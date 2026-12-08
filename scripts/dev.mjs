import { spawn } from 'node:child_process';
const api=spawn(process.execPath,['--env-file=.env','--import','tsx','--watch','apps/api/src/server.ts'],{stdio:'inherit',env:{...process.env,APP_ORIGIN:'http://127.0.0.1:5174'}});
const web=spawn(process.execPath,['../../node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5174','--strictPort'],{cwd:'apps/web',stdio:'inherit'});
// Vite está instalado en la raíz.
web.on('error',()=>api.kill());
for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>{api.kill();web.kill();});
