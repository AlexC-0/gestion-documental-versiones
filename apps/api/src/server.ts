import { buildApp } from './app.js';
import { config } from './config.js';
const app=await buildApp(config());
await app.listen({host:'127.0.0.1',port:Number(process.env.PORT??3013)});
console.log('Gestión documental disponible en '+process.env.APP_ORIGIN);
for(const signal of ['SIGINT','SIGTERM'] as const) process.on(signal,async()=>{await app.close();process.exit(0);});
