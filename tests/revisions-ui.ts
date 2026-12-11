import assert from 'node:assert/strict';
import {saveDownload} from './download-artifact.js';
import {chromium,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {resolve} from 'node:path';
import pg from 'pg';
import {buildApp} from '../apps/api/src/app.js';
import {sha256} from '../apps/api/src/security.js';
import {environment} from '../scripts/environment.mjs';
import {assertTestDatabase,accounts} from './helpers.js';
const url=await assertTestDatabase();
const cfg={databaseUrl:url,origin:'http://127.0.0.1',csrfSecret:process.env.CSRF_SECRET!,secureCookie:false,staticFiles:true};
const app=await buildApp(cfg);const base=await app.listen({host:'127.0.0.1',port:0});cfg.origin=base;
const pool=new pg.Pool({connectionString:url}),directory='.local/evidence/revisions-ui-'+randomUUID();
mkdirSync(directory,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({acceptDownloads:true,locale:'es-ES',viewport:{width:1440,height:1000}});
const page=await context.newPage(),errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
let stage='login',readRetries=0;
const png=readFileSync('tests/fixtures/muestra-color.png'),txt=readFileSync('tests/fixtures/guia-archivo.txt'),jpeg=readFileSync('tests/fixtures/muestra-color.jpg');
async function enter(target:Page,index:number) {
 await target.goto(base);
 await target.getByLabel('Usuario',{exact:true}).fill(accounts[index]!.username);
 await target.getByLabel('Contraseña',{exact:true}).fill(accounts[index]!.password);
 await target.getByRole('button',{name:'Entrar al archivo'}).click();
 await target.getByRole('heading',{name:'Mis documentos.'}).waitFor();
}
async function readDownloaded(path:string) {
 for(;;)try{return await readFile(path);}catch(e) {
  if(!['EPERM','EBUSY'].includes((e as NodeJS.ErrnoException).code??'')||readRetries>=20)throw e;
  readRetries++;await delay(100);
 }
}
try {
 await enter(page,0);assert.equal(await page.title(),'Gestión documental');
 stage='documento inicial';
 const title='Archivo con historial '+randomUUID(),creation=page.getByRole('form',{name:'Nuevo documento',exact:true});
 await creation.getByLabel('Título',{exact:true}).fill(title);
 await creation.locator('input[type=file]').setInputFiles(resolve('tests/fixtures/muestra-color.png'));
 await page.getByRole('button',{name:'Guardar primera revisión'}).click();
 const created=page.getByRole('status').filter({hasText:'Documento creado'});await created.waitFor();
 const document=(await created.innerText()).match(/[0-9a-f]{8}-[0-9a-f-]{27}/)![0];
 const region=page.getByRole('region',{name:'Historial de revisiones',exact:true});
 await region.getByRole('heading',{name:'Revisión 1',exact:true}).waitFor();
 const form=page.getByRole('form',{name:'Añadir revisión',exact:true});
 let metadata=await (await context.request.get(base+'/api/documents/'+document)).json();
 const initial=metadata.revision_id as string;
 async function counts() {
  return (await pool.query(`SELECT d.current_revision_id,d.updated_at,
   (SELECT count(*)::int FROM p13.revisions WHERE document_id=d.id) revisions,
   (SELECT count(*)::int FROM p13.audit_events WHERE document_id=d.id AND event='revision.created') events,
   (SELECT count(*)::int FROM p13.idempotency WHERE document_id=d.id AND operation='revision.create') receipts
   FROM p13.documents d WHERE d.id=$1`,[document])).rows[0];
 }
 const session=await (await context.request.get(base+'/api/auth/session')).json();
 async function addViaHttp(basis:string,reason:string,bytes:Buffer,name:string,mime:string) {
  const response=await context.request.post(base+'/api/documents/'+document+'/revisions',{
   headers:{Origin:base,'X-P13-Request':'1','X-CSRF-Token':session.csrf,'Idempotency-Key':randomUUID()},
   multipart:{base_revision_id:basis,reason,file:{name,mimeType:mime,buffer:bytes}}
  });
  assert.equal(response.status(),201);return response.json();
 }
 stage='pérdida de respuesta';
 const cdp=await context.newCDPSession(page),keys:string[]=[];
 let lost=false,second:{revision_id:string;revision:number}|undefined;
 let resolveLoss:()=>void=()=>{},rejectLoss:(error:unknown)=>void=()=>{};
 const loss=new Promise<void>((resolve,reject)=>{resolveLoss=resolve;rejectLoss=reject;});
 cdp.on('Fetch.requestPaused',(event:any)=>{
  void(async()=>{
   if(event.request.method!=='POST'){await cdp.send('Fetch.continueResponse',{requestId:event.requestId});return;}
   const header=Object.entries(event.request.headers).find(([name])=>name.toLowerCase()==='idempotency-key');
   keys.push(String(header?.[1]));
   if(!lost) {
    lost=true;assert.equal(event.responseStatusCode,201);
    const body=await cdp.send('Fetch.getResponseBody',{requestId:event.requestId});
    second=JSON.parse(body.base64Encoded?Buffer.from(body.body,'base64').toString('utf8'):body.body);
    await cdp.send('Fetch.failRequest',{requestId:event.requestId,errorReason:'Failed'});resolveLoss();
   }else await cdp.send('Fetch.continueResponse',{requestId:event.requestId});
  })().catch(rejectLoss);
 });
 await cdp.send('Fetch.enable',{patterns:[{urlPattern:base+'/api/documents/'+document+'/revisions',requestStage:'Response'}]});
 await form.getByLabel('Motivo de la revisión').fill('Corrección del contenido');
 await form.getByLabel('Archivo de la nueva revisión').setInputFiles(resolve('tests/fixtures/guia-archivo.txt'));
 await form.getByRole('button',{name:'Guardar nueva revisión'}).click();
 await loss;
 await region.getByRole('alert').filter({hasText:'No se pudo conectar'}).waitFor();
 assert.equal(second!.revision,2);assert.equal(await form.getByLabel('Motivo de la revisión').isDisabled(),true);
 await page.screenshot({path:directory+'/respuesta-perdida.png',fullPage:true});
 const third=await addViaHttp(second!.revision_id,'Comprobación posterior',png,'muestra-color.png','image/png');
 assert.equal(third.revision,3);const beforeReplay=await counts();
 stage='replay antiguo desde formulario';
 await form.getByRole('button',{name:'Reintentar revisión pendiente'}).click();
 await region.getByRole('status').filter({hasText:'Revisión 2 guardada. Revisión vigente: 3.'}).waitFor();
 assert.equal(keys.length,2);assert.equal(keys[0],keys[1]);assert.deepEqual(await counts(),beforeReplay);
 await cdp.send('Fetch.disable');await cdp.detach();
 let history=await (await context.request.get(base+'/api/documents/'+document+'/revisions')).json();
 assert.deepEqual(history.revisions.map((row:any)=>row.number),[3,2,1]);
 assert.equal(history.current_revision_id,third.revision_id);
 const secondRow=region.locator('li[data-revision-number="2"]');
 await secondRow.getByText('Corrección del contenido',{exact:true}).waitFor();
 await secondRow.getByText(accounts[0]!.username,{exact:true}).waitFor();
 await secondRow.getByText('guia-archivo.txt',{exact:true}).waitFor();
 await secondRow.getByText(sha256(txt),{exact:true}).waitFor();
 assert.equal(await secondRow.locator('time').getAttribute('datetime'),history.revisions[1].created_at);
 await region.locator('li[data-revision-number="3"]').getByText('Vigente',{exact:true}).waitFor();
 stage='dos descargas del mismo historial';
 const downloads=[];
 for(const [number,revisionId,original,extension] of [[1,initial,png,'png'],[2,second!.revision_id,txt,'txt']] as const) {
  const request=page.waitForRequest(r=>r.url().endsWith('/revisions/'+revisionId+'/download'));
  const event=page.waitForEvent('download');
  await region.getByRole('button',{name:'Descargar revisión '+number,exact:true}).click();
  await request;const download=await event;assert.equal(await download.failure(),null);
  const path=directory+'/revision-'+number+'.'+extension;await saveDownload(download,path);
  const actual=await readDownloaded(path);assert.deepEqual(actual,original);
  downloads.push({revision:number,revisionId,path,bytes:actual.length,sha256:sha256(actual),equal:true});
 }
 assert.notEqual(downloads[0]!.sha256,downloads[1]!.sha256);
 await page.screenshot({path:directory+'/historial.png',fullPage:true});
 await page.setViewportSize({width:375,height:900});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.screenshot({path:directory+'/historial-movil.png',fullPage:true});
 await page.setViewportSize({width:1440,height:1000});
 stage='base obsoleta y decisión explícita';
 await form.getByLabel('Motivo de la revisión').fill('Corrección revisada');
 await form.getByLabel('Archivo de la nueva revisión').setInputFiles(resolve('tests/fixtures/muestra-color.jpg'));
 const fourth=await addViaHttp(third.revision_id,'Cambio desde otra sesión del propietario',jpeg,'muestra-color.jpg','image/jpeg');
 assert.equal(fourth.revision,4);const beforeConflict=await counts();
 const conflictResponse=page.waitForResponse(r=>r.url().endsWith('/api/documents/'+document+'/revisions')&&r.request().method()==='POST');
 await form.getByRole('button',{name:'Guardar nueva revisión'}).click();
 assert.equal((await conflictResponse).status(),409);
 const conflict=region.getByRole('group',{name:'Resolver conflicto de revisión'});
 await conflict.waitFor();assert.equal(await conflict.getByRole('button',{name:'Preparar cambio sobre la vigente'}).isDisabled(),true);
 assert.deepEqual(await counts(),beforeConflict);
 await conflict.getByRole('button',{name:'Consultar revisión vigente'}).click();
 await region.locator('li[data-revision-number="4"]').getByText('Vigente',{exact:true}).waitFor();
 await conflict.getByRole('button',{name:'Preparar cambio sobre la vigente'}).click();
 await form.getByRole('button',{name:'Guardar nueva revisión'}).click();
 await region.getByRole('status').filter({hasText:'Revisión 5 guardada.'}).waitFor();
 history=await (await context.request.get(base+'/api/documents/'+document+'/revisions')).json();
 assert.deepEqual(history.revisions.map((row:any)=>row.number),[5,4,3,2,1]);
 stage='autorización';
 const otherContext=await browser.newContext({locale:'es-ES'}),other=await otherContext.newPage();
 await enter(other,1);
 assert.equal(await other.getByText(title,{exact:true}).count(),0);
 const denied=await otherContext.request.get(base+'/api/documents/'+document+'/revisions');
 assert.equal(denied.status(),404);
 const missing=await otherContext.request.get(base+'/api/documents/'+randomUUID()+'/revisions');
 assert.equal(missing.status(),404);assert.deepEqual(await denied.json(),await missing.json());
 const anonymous=await browser.newContext();
 assert.equal((await anonymous.request.get(base+'/api/documents/'+document+'/revisions')).status(),401);
 for(const revisionId of [initial,second!.revision_id]) {
  const path=base+'/api/documents/'+document+'/revisions/'+revisionId+'/download';
  const response=await otherContext.request.get(path);assert.equal(response.status(),404);assert.match(response.headers()['content-type']!,/json/);
  assert.equal((await anonymous.request.get(path)).status(),401);
 }
 await otherContext.close();await anonymous.close();
 await page.getByRole('button',{name:'Cerrar sesión'}).click();await page.getByRole('heading',{name:'Iniciar sesión'}).waitFor();
 assert.equal((await context.request.get(base+'/api/documents/'+document+'/revisions')).status(),401);
 assert.deepEqual(errors,[]);
 const result={baseline:'d7e83de5dcf0fb959d85682ee46c8def9036421d',environment:environment(),browser:{name:'Chromium aislado',version:browser.version(),headless:true},document,downloads,replay:{returned:2,current:3,countsUnchanged:true,sameKey:true},conflict:{status:409,reviewRequired:true,explicitRebase:5},history:[5,4,3,2,1],authorization:{anonymous:401,foreign:404,hidden:true},readRetries,pageErrors:errors};
 writeFileSync(directory+'/revisions-ui.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({directory,...result},null,2));
}catch(error) {
 writeFileSync(directory+'/failure.json',JSON.stringify({environment:environment(),browser:browser.version(),stage,error:error instanceof Error?error.message:String(error)},null,2)+'\n');
 throw error;
}finally{await context.close();await browser.close();await app.close();await pool.end();}
