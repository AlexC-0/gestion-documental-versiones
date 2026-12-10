import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
const files=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(Boolean).sort();
const historical=new Set(['tests/fixtures/ejemplo.txt','tests/fixtures/ejemplo.pdf','tests/fixtures/patron.png','tests/fixtures/patron.jpg']);
const manifest=[];
for(const path of files) {
 const bytes=readFileSync(path),fixture=path.startsWith('tests/fixtures/');
 const crlf=bytes.includes(Buffer.from('\r\n'));
 if(!fixture&&crlf)throw Error('Se esperaba LF: '+path);
 const text=fixture?(historical.has(path)?'fixture histórico; bytes originales':'ejemplo actual; bytes originales'):'UTF-8; LF';
 manifest.push({path,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),criterion:text});
}
mkdirSync('.local/evidence',{recursive:true});
const target='.local/evidence/files-'+randomUUID()+'.json';
writeFileSync(target,JSON.stringify({criterion:'Bytes exactos leídos del disco; fuentes LF y fixtures originales sin normalización',files:manifest},null,2)+'\n');
console.log(JSON.stringify({target,files:manifest.length,sourceLF:true,fixtures:manifest.filter(x=>x.path.startsWith('tests/fixtures/')),migration:manifest.find(x=>x.path==='db/migrations/001_initial.sql')},null,2));
