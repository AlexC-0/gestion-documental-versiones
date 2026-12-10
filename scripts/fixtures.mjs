import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync,writeFileSync,existsSync } from 'node:fs';
import sharp from 'sharp';
import { PDFDocument,PDFRawStream,decodePDFRawStream } from 'pdf-lib';

const directory='tests/fixtures/';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const historical={
 'ejemplo.txt':'64c6eddbe485f10be75afdf9e561da625917021efbd37a3ec19fab7cb3382d71',
 'ejemplo.pdf':'1c5f21b3b7e3443cba25df769309abcc3b5b048443e47943b6df102099188cb7',
 'patron.png':'37c35a204bc2a8bb79085821c9189075ce76dafcaa19ccff1510f392f082bc06',
 'patron.jpg':'e28030e1ef2cb47c1a30f97e66def2498c7d39235d23181be9f7d363eef471c5'
};
function verifyHistory() {
 for(const [name,sha256] of Object.entries(historical)) {
  const bytes=readFileSync(directory+name);
  assert.equal(hash(bytes),sha256,'Original histórico modificado: '+name);
  if(name==='patron.png')assert.equal(bytes.length,581);
 }
}
function save(name,bytes) {
 const path=directory+name;
 if(existsSync(path))assert.deepEqual(readFileSync(path),bytes,'Ejemplo actual diferente: '+name);
 else writeFileSync(path,bytes);
}
verifyHistory();
const text='Gestión documental\nDocumento de ejemplo.\nPrimera revisión: áéíóú, ñ y €.\r\nSin datos personales.\n';
save('guia-archivo.txt',Buffer.from(text,'utf8'));
const raw=Buffer.alloc(24*16*3);
for(let i=0;i<raw.length;i++)raw[i]=(i*47+Math.floor(i/23)*31)%256;
save('muestra-color.png',await sharp(raw,{raw:{width:24,height:16,channels:3}}).png().toBuffer());
save('muestra-color.jpg',await sharp(raw,{raw:{width:24,height:16,channels:3}}).jpeg().toBuffer());
const pdf=await PDFDocument.create();
pdf.setCreationDate(new Date('2026-12-10T00:00:00Z'));
pdf.setModificationDate(new Date('2026-12-10T00:00:00Z'));
pdf.setTitle('Guía de archivo');
pdf.setSubject('Documento de ejemplo');
pdf.setProducer('Gestión documental');
pdf.setCreator('Gestión documental');
const page=pdf.addPage([340,200]);
page.drawText('Gestión documental',{x:30,y:120,size:18});
page.drawText('Documento de ejemplo',{x:30,y:85,size:14});
save('guia-archivo.pdf',Buffer.from(await pdf.save({useObjectStreams:false})));

assert.equal(new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(directory+'guia-archivo.txt')),text);
const stored=await PDFDocument.load(readFileSync(directory+'guia-archivo.pdf'),{updateMetadata:false});
assert.equal(stored.getTitle(),'Guía de archivo');
assert.equal(stored.getSubject(),'Documento de ejemplo');
assert.equal(stored.getCreator(),'Gestión documental');
assert.equal(stored.getProducer(),'Gestión documental');
const operators=stored.context.enumerateIndirectObjects().filter(([,obj])=>obj instanceof PDFRawStream)
 .map(([,stream])=>Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1')).join('\n');
const lines=[...operators.matchAll(/<([0-9a-f]+)>\s*Tj/gi)].map(match=>Buffer.from(match[1],'hex').toString('latin1'));
assert.deepEqual(lines,['Gestión documental','Documento de ejemplo']);
for(const [name,format] of [['muestra-color.png','png'],['muestra-color.jpg','jpeg']]) {
 const image=sharp(readFileSync(directory+name));
 const metadata=await image.metadata();assert.equal(metadata.format,format);
 assert.equal(metadata.width,24);assert.equal(metadata.height,16);await image.stats();
}
verifyHistory();
console.log(JSON.stringify({name:'Gestión documental',historical:'Cuatro originales conservados por bytes y SHA-256',
 pdf:{title:stored.getTitle(),creator:stored.getCreator(),producer:stored.getProducer(),lines},
 current:['guia-archivo.txt','guia-archivo.pdf','muestra-color.png','muestra-color.jpg'].map(name=>{
  const bytes=readFileSync(directory+name);return {path:directory+name,bytes:bytes.length,sha256:hash(bytes)};
 })},null,2));
