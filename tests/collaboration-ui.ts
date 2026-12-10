import assert from 'node:assert/strict';
import {saveDownload} from './download-artifact.js';
import {chromium,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {resolve} from 'node:path';
import {buildApp} from '../apps/api/src/app.js';
import {sha256} from '../apps/api/src/security.js';
import {environment} from '../scripts/environment.mjs';
import {assertTestDatabase,accounts} from './helpers.js';
const databaseUrl=await assertTestDatabase();
const cfg={databaseUrl,origin:'http://127.0.0.1',csrfSecret:process.env.CSRF_SECRET!,secureCookie:false,staticFiles:true};
const app=await buildApp(cfg);const base=await app.listen({host:'127.0.0.1',port:0});cfg.origin=base;
const directory='.local/evidence/collaboration-ui-'+randomUUID();mkdirSync(directory,{recursive:true});
const browser=await chromium.launch({headless:true}),contexts=[];
const errors:string[]=[];let stage='inicio',readRetries=0;
async function session(username:string) {
 const context=await browser.newContext({acceptDownloads:true,locale:'es-ES',viewport:{width:1440,height:1000}});contexts.push(context);
 const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
 const account=accounts.find(a=>a.username===username)!;
 await page.goto(base);await page.getByLabel('Usuario',{exact:true}).fill(account.username);await page.getByLabel('Contraseña',{exact:true}).fill(account.password);
 await page.getByRole('button',{name:'Entrar al archivo'}).click();await page.getByRole('heading',{name:'Mis documentos.'}).waitFor();
 return {context,page};
}
async function readDownloaded(path:string) {
 for(;;)try{return await readFile(path);}catch(error){if(!['EPERM','EBUSY'].includes((error as NodeJS.ErrnoException).code??'')||readRetries>=20)throw error;readRetries++;await delay(100);}
}
try {
 const owner=await session('ana.demo'),title='Archivo colaborativo '+randomUUID();
 const creation=owner.page.getByRole('form',{name:'Nuevo documento',exact:true});
 await creation.getByLabel('Título',{exact:true}).fill(title);
 await creation.locator('input[type=file]').setInputFiles(resolve('tests/fixtures/muestra-color.png'));
 await owner.page.getByRole('button',{name:'Guardar primera revisión'}).click();
 const created=owner.page.getByRole('status').filter({hasText:'Documento creado'});await created.waitFor();
 const id=(await created.innerText()).match(/[0-9a-f]{8}-[0-9a-f-]{27}/)![0];
 const manager=owner.page.getByRole('region',{name:'Administrar accesos',exact:true});
 await manager.waitFor();
 const initial=await (await owner.context.request.get(base+'/api/documents/'+id)).json();
 async function grant(username:string,permission:'reader'|'editor') {
  await manager.getByLabel('Cuenta destinataria',{exact:true}).fill(username);
  await manager.getByRole('button',{name:'Buscar cuentas',exact:true}).click();
  await manager.getByRole('option',{name:username,exact:true}).waitFor({state:'attached'});
  await manager.getByLabel('Destinatario',{exact:true}).selectOption({label:username});
  await manager.getByLabel('Permiso',{exact:true}).selectOption(permission);
  await manager.getByRole('button',{name:'Conceder acceso',exact:true}).click();
  await manager.getByRole('status').filter({hasText:'guardado para '+username}).waitFor();
 }
 stage='concesiones';
 await grant('bruno.demo','reader');await grant('carla.demo','editor');
 await owner.page.screenshot({path:directory+'/accesos-propietario.png',fullPage:true});
 const reader=await session('bruno.demo'),editor=await session('carla.demo');
 async function open(page:Page) {
  await page.getByRole('button').filter({hasText:title}).click();
  await page.getByRole('heading',{name:title,exact:true}).waitFor();
  await page.getByRole('region',{name:'Historial de revisiones',exact:true}).getByRole('heading',{name:'Revisión 1',exact:true}).waitFor();
 }
 await open(reader.page);await open(editor.page);
 await reader.page.getByText('Documento compartido · Acceso: Lector',{exact:true}).waitFor();
 await editor.page.getByText('Documento compartido · Acceso: Editor',{exact:true}).waitFor();
 assert.equal(await reader.page.getByRole('form',{name:'Añadir revisión',exact:true}).count(),0);
 assert.equal(await reader.page.getByRole('heading',{name:'Administrar accesos',exact:true}).count(),0);
 assert.equal(await editor.page.getByRole('heading',{name:'Administrar accesos',exact:true}).count(),0);
 const downloads=[];
 async function download(page:Page,number:number,revisionId:string,fixture:string) {
  const request=page.waitForRequest(r=>r.url().endsWith('/revisions/'+revisionId+'/download')),event=page.waitForEvent('download');
  await page.getByRole('region',{name:'Historial de revisiones',exact:true}).getByRole('button',{name:'Descargar revisión '+number,exact:true}).click();
  await request;const dl=await event;assert.equal(await dl.failure(),null);
  const path=directory+'/lector-revision-'+number+'.'+fixture.split('.').pop();await saveDownload(dl,path);
  const bytes=await readDownloaded(path),original=readFileSync('tests/fixtures/'+fixture);
  assert.deepEqual(bytes,original);downloads.push({revision:number,bytes:bytes.length,sha256:sha256(bytes),equal:true,path});
 }
 stage='lector descarga';
 await download(reader.page,1,initial.revision_id,'muestra-color.png');
 stage='editor añade';
 const revision=editor.page.getByRole('form',{name:'Añadir revisión',exact:true});
 await revision.getByLabel('Motivo de la revisión').fill('Corrección de contenido compartido');
 await revision.getByLabel('Archivo de la nueva revisión').setInputFiles(resolve('tests/fixtures/guia-archivo.txt'));
 await revision.getByRole('button',{name:'Guardar nueva revisión',exact:true}).click();
 await editor.page.getByRole('status').filter({hasText:'Revisión 2 guardada.'}).waitFor();
 await reader.page.getByRole('button',{name:'Actualizar documento',exact:true}).click();
 await reader.page.getByRole('region',{name:'Historial de revisiones',exact:true}).getByRole('heading',{name:'Revisión 2',exact:true}).waitFor();
 const histories=await Promise.all([owner,reader,editor].map(async session=>(await (await session.context.request.get(base+'/api/documents/'+id+'/revisions')).json())));
 assert.deepEqual(histories[0].revisions,histories[1].revisions);assert.deepEqual(histories[1].revisions,histories[2].revisions);
 assert.equal(histories[0].revisions[0].author.username,'carla.demo');
 await download(reader.page,2,histories[0].revisions[0].id,'guia-archivo.txt');
 assert.notEqual(downloads[0].sha256,downloads[1].sha256);
 await reader.page.screenshot({path:directory+'/lector-historial.png',fullPage:true});
 const editorSession=await (await editor.context.request.get(base+'/api/auth/session')).json();
 const accessRows=await (await owner.context.request.get(base+'/api/documents/'+id+'/access')).json();
 const bruno=accessRows.access.find((row:any)=>row.username==='bruno.demo').recipient_id;
 const forbidden=await editor.context.request.put(base+'/api/documents/'+id+'/access/'+bruno,{headers:{Origin:base,'X-P13-Request':'1','X-CSRF-Token':editorSession.csrf},data:{permission:'editor'}});
 assert.equal(forbidden.status(),403);
 stage='reducción a lector';
 await revision.getByLabel('Motivo de la revisión').fill('Cambio pendiente de permisos');
 await revision.getByLabel('Archivo de la nueva revisión').setInputFiles(resolve('tests/fixtures/muestra-color.png'));
 await manager.getByLabel('Nivel de acceso de carla.demo',{exact:true}).selectOption('reader');
 await manager.getByRole('button',{name:'Guardar acceso de carla.demo',exact:true}).click();
 await manager.getByRole('status').filter({hasText:'Acceso de lector guardado para carla.demo'}).waitFor();
 const reduction=editor.page.waitForResponse(r=>r.url().endsWith('/documents/'+id+'/revisions')&&r.request().method()==='POST');
 await revision.getByRole('button',{name:'Guardar nueva revisión',exact:true}).click();
 assert.equal((await reduction).status(),403);
 await editor.page.getByText('Documento compartido · Acceso: Lector',{exact:true}).waitFor();
 assert.equal(await editor.page.getByRole('form',{name:'Añadir revisión',exact:true}).count(),0);
 await editor.page.screenshot({path:directory+'/editor-reducido.png',fullPage:true});
 stage='revocación';
 await manager.getByRole('button',{name:'Revocar acceso de bruno.demo',exact:true}).click();
 await manager.getByRole('status').filter({hasText:'Acceso revocado a bruno.demo'}).waitFor();
 await reader.page.getByRole('button',{name:'Actualizar documento',exact:true}).click();
 await reader.page.getByRole('status').filter({hasText:'El documento ya no está disponible para tu cuenta.'}).waitFor();
 assert.equal(await reader.page.getByRole('heading',{name:title,exact:true}).count(),0);
 assert.equal(await reader.page.getByRole('button').filter({hasText:title}).count(),0);
 for(const suffix of ['', '/revisions','/revisions/'+initial.revision_id+'/download','/revisions/'+histories[0].revisions[0].id+'/download']) {
  const denied=await reader.context.request.get(base+'/api/documents/'+id+suffix);
  assert.equal(denied.status(),404);assert.match(denied.headers()['content-type']!,/json/);
 }
 const listed=await (await reader.context.request.get(base+'/api/documents?limit=100')).json();
 assert.ok(!listed.documents.some((row:any)=>row.id===id));
 await reader.page.screenshot({path:directory+'/acceso-revocado.png',fullPage:true});
 await manager.getByRole('button',{name:'Revocar acceso de carla.demo',exact:true}).click();
 await manager.getByRole('status').filter({hasText:'Acceso revocado a carla.demo'}).waitFor();
 await editor.page.getByRole('button',{name:'Actualizar documento',exact:true}).click();
 await editor.page.getByRole('status').filter({hasText:'El documento ya no está disponible para tu cuenta.'}).waitFor();
 assert.equal((await owner.context.request.get(base+'/api/documents/'+id)).status(),200);
 const anonymous=await browser.newContext();contexts.push(anonymous);
 assert.equal((await anonymous.request.get(base+'/api/documents/'+id+'/revisions')).status(),401);
 assert.equal((await anonymous.request.get(base+'/api/documents/'+id+'/revisions/'+initial.revision_id+'/download')).status(),401);
 assert.deepEqual(errors,[]);
 const result={baseline:'592991c561f095290af63a247ade8cc71a9d86bb',environment:environment(),browser:{name:'Chromium aislado',version:browser.version(),headless:true},document:id,downloads,sameHistory:true,reader:{revisionForm:false,manage:false},editor:{revision:2,manage:403,downgradedToReader:403,formRemoved:true},revocation:{knownUuid:404,hidden:true,viewCleared:true},ownerRetainsControl:true,anonymous:401,readRetries,pageErrors:errors};
 writeFileSync(directory+'/collaboration-ui.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({directory,...result},null,2));
}catch(error){writeFileSync(directory+'/failure.json',JSON.stringify({stage,environment:environment(),error:error instanceof Error?error.message:String(error)},null,2)+'\n');throw error;}
finally{for(const context of contexts)await context.close();await browser.close();await app.close();}
