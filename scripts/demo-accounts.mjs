import {readFileSync,writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
export function ensureDemoAccounts() {
 const path='.local/credentials.json',credentials=JSON.parse(readFileSync(path,'utf8'));
 let changed=false;
 for(const username of ['ana.demo','bruno.demo','carla.demo']) {
  if(!credentials.accounts.some(account=>account.username===username)) {
   credentials.accounts.push({username,password:randomBytes(18).toString('base64url')});changed=true;
  }
 }
 if(changed)writeFileSync(path,JSON.stringify(credentials,null,2)+'\n');
 return credentials.accounts;
}
