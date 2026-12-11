import assert from 'node:assert/strict';
import {saveDownload} from './download-artifact.js';
import {environment} from '../scripts/environment.mjs';
import { chromium } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFileSync,writeFileSync,mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { buildApp } from '../apps/api/src/app.js';
import { sha256 } from '../apps/api/src/security.js';
import { accounts,assertTestDatabase } from './helpers.js';
const url=await assertTestDatabase();
const cfg={databaseUrl:url,origin:'http://127.0.0.1',csrfSecret:process.env.CSRF_SECRET!,secureCookie:false,staticFiles:true};
const app=await buildApp(cfg);const base=await app.listen({host:'127.0.0.1',port:0});cfg.origin=base;
const evidenceDir='.local/evidence/ui-'+randomUUID();
mkdirSync(evidenceDir,{recursive:true});
const browser=await chromium.launch({headless:true});
const errors:string[]=[];
const context=await browser.newContext({acceptDownloads:true,locale:'es-ES',viewport:{width:1440,height:1000}});
const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
let downloadReadRetries=0;
async function readDownloaded(path:string) {
 for(;;) {
  try {return await readFile(path);}
  catch(error) {
   const code=(error as NodeJS.ErrnoException).code;
   if(!['EPERM','EBUSY'].includes(code??'')||downloadReadRetries>=10)throw error;
   downloadReadRetries++;await delay(100);
  }
 }
}
const title='Documento de interfaz '+randomUUID(),original=readFileSync('tests/fixtures/muestra-color.png');
try {
 await page.goto(base);
 await page.getByRole('heading',{name:'Iniciar sesión'}).waitFor();
 assert.equal(await page.title(),'Gestión documental');
 const brand=page.getByRole('link',{name:'Gestión documental',exact:true});
 assert.equal(await brand.getAttribute('aria-label'),'Gestión documental');
 assert.equal(await brand.locator('.mark').innerText(),'GD');
 assert.equal(await brand.locator('small').innerText(),'ARCHIVO PRIVADO');
 await page.screenshot({path:evidenceDir+'/ui-login.png',fullPage:true});
 await page.getByLabel('Usuario',{exact:true}).fill(accounts[0]!.username);
 await page.getByLabel('Contraseña',{exact:true}).fill(accounts[0]!.password);
 await page.getByRole('button',{name:'Entrar al archivo'}).click();
 await page.getByRole('heading',{name:'Mis documentos.'}).waitFor();
 await page.getByLabel('Título',{exact:true}).fill(title);
 await page.getByRole('form',{name:'Nuevo documento',exact:true}).getByLabel('Descripción').fill('Fixture binario ficticio, sin datos personales.');
 await page.getByRole('form',{name:'Nuevo documento',exact:true}).locator('input[type=file]').setInputFiles(resolve('tests/fixtures/muestra-color.png'));
 await page.getByRole('button',{name:'Guardar primera revisión'}).click();
 await page.getByRole('status').filter({hasText:'Documento creado'}).waitFor();
 await page.getByRole('heading',{name:title,exact:true}).waitFor();
 const notice=await page.getByRole('status').filter({hasText:'Documento creado'}).innerText();
 const id=notice.match(/[0-9a-f]{8}-[0-9a-f-]{27}/)![0];
 await page.getByText('REVISIÓN VIGENTE · 1',{exact:true}).waitFor();
 await page.getByText(sha256(original),{exact:true}).first().waitFor();
 const downloadEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Descargar archivo'}).click();
 const dl=await downloadEvent;assert.equal(await dl.failure(),null);
 await saveDownload(dl,evidenceDir+'/ui-descarga.png');
 const actual=await readDownloaded(evidenceDir+'/ui-descarga.png');
 assert.deepEqual(actual,original);assert.equal(sha256(actual),sha256(original));
 await page.screenshot({path:evidenceDir+'/ui-documento.png',fullPage:true});
 await page.setViewportSize({width:375,height:900});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.screenshot({path:evidenceDir+'/ui-movil.png',fullPage:true});
 await page.setViewportSize({width:1440,height:1000});
 const retryTitle='Reintento de interfaz '+randomUUID(),keys:string[]=[];
 let lost=false,committed:{id:string}|undefined;
 const cdp=await context.newCDPSession(page);
 let resolveLoss:()=>void=()=>{},rejectLoss:(e:unknown)=>void=()=>{};
 const loss=new Promise<void>((resolve,reject)=>{resolveLoss=resolve;rejectLoss=reject;});
 cdp.on('Fetch.requestPaused',(event:any)=>{
  void (async()=>{
   if(event.request.method!=='POST'){await cdp.send('Fetch.continueResponse',{requestId:event.requestId});return;}
   const entry=Object.entries(event.request.headers).find(([name])=>name.toLowerCase()==='idempotency-key');keys.push(String(entry?.[1]));
   if(!lost){
    lost=true;assert.equal(event.responseStatusCode,201);
    const body=await cdp.send('Fetch.getResponseBody',{requestId:event.requestId});
    committed=JSON.parse(body.base64Encoded?Buffer.from(body.body,'base64').toString('utf8'):body.body);
    await cdp.send('Fetch.failRequest',{requestId:event.requestId,errorReason:'Failed'});resolveLoss();
   }else await cdp.send('Fetch.continueResponse',{requestId:event.requestId});
  })().catch(rejectLoss);
 });
 await cdp.send('Fetch.enable',{patterns:[{urlPattern:base+'/api/documents',requestStage:'Response'}]});
 await page.getByLabel('Título',{exact:true}).fill(retryTitle);
 await page.getByRole('form',{name:'Nuevo documento',exact:true}).locator('input[type=file]').setInputFiles(resolve('tests/fixtures/muestra-color.png'));
 await page.getByRole('button',{name:'Guardar primera revisión'}).click();
 await loss;
 await page.getByRole('alert').filter({hasText:'No se pudo conectar con el servidor'}).waitFor();
 assert.equal(await page.getByLabel('Título',{exact:true}).isDisabled(),true);
 await page.screenshot({path:evidenceDir+'/ui-reintento.png',fullPage:true});
 await page.getByRole('button',{name:'Reintentar la misma carga'}).click();
 await page.getByRole('status').filter({hasText:committed!.id}).waitFor();
 await page.getByRole('heading',{name:retryTitle,exact:true}).waitFor();assert.equal(keys.length,2);assert.equal(keys[0],keys[1]);
 const afterRetry=await (await context.request.get(base+'/api/documents?limit=100')).json();assert.equal(afterRetry.documents.filter((d:{title:string})=>d.title===retryTitle).length,1);
 await cdp.send('Fetch.disable');await cdp.detach();
 const metadata=await (await context.request.get(base+'/api/documents/'+id)).json();
 const downloadPath='/api/documents/'+id+'/revisions/'+metadata.revision_id+'/download';
 const second=await browser.newContext({acceptDownloads:true});const other=await second.newPage();
 await other.goto(base);await other.getByLabel('Usuario',{exact:true}).fill(accounts[1]!.username);await other.getByLabel('Contraseña',{exact:true}).fill(accounts[1]!.password);
 await other.getByRole('button',{name:'Entrar al archivo'}).click();await other.getByRole('heading',{name:'Mis documentos.'}).waitFor();
 assert.equal(await other.getByText(title,{exact:true}).count(),0);
 const denied=await second.request.get(base+downloadPath);assert.equal(denied.status(),404);
 assert.match(denied.headers()['content-type']!,/application\/json/);assert.notDeepEqual(await denied.body(),original);
 assert.equal((await second.request.get(base+'/api/documents/'+id)).status(),404);
 const deniedMissing=await second.request.get(base+'/api/documents/'+randomUUID()+'/revisions/'+randomUUID()+'/download');
 assert.deepEqual(await denied.json(),await deniedMissing.json());
 await other.screenshot({path:evidenceDir+'/ui-otra-cuenta.png',fullPage:true});
 await second.close();
 const anonymous=await browser.newContext();assert.equal((await anonymous.request.get(base+downloadPath)).status(),401);await anonymous.close();
 await page.getByRole('button',{name:'Cerrar sesión'}).click();await page.getByRole('heading',{name:'Iniciar sesión'}).waitFor();
 assert.equal((await context.request.get(base+downloadPath)).status(),401);assert.deepEqual(errors,[]);
 const result={baseline:'d7e83de5dcf0fb959d85682ee46c8def9036421d',evidenceDirectory:evidenceDir,presentation:{title:await page.title(),brand:'GD',accessibleName:'Gestión documental'},environment:environment(),browser:{name:'Chromium aislado',version:browser.version(),headless:true},database:'p13_test',document:id,revision:1,fixture:'tests/fixtures/muestra-color.png',download:evidenceDir+'/ui-descarga.png',size:original.length,sha256:sha256(original),bytesEqual:actual.equals(original),anonymous:401,otherAccount:404,otherDetail:404,otherListHidden:true,logout:401,mobileOverflow:false,downloadReadRetries,pageErrors:errors,lostResponseAfterCommit:{simulated:true,sameKey:true,documents:1,id:committed!.id}};
 writeFileSync(evidenceDir+'/ui.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
}finally{await context.close();await browser.close();await app.close();}
