import type {Download} from '@playwright/test';
import {setTimeout as delay} from 'node:timers/promises';
export async function saveDownload(download:Download,path:string) {
 for(let attempt=0;;attempt++) {
  try{await download.saveAs(path);return;}
  catch(error) {
   const code=(error as NodeJS.ErrnoException).code;
   const sharingError=['EPERM','EBUSY'].includes(code??'')||(error instanceof Error&&/\b(EPERM|EBUSY)\b/.test(error.message));
   if(!sharingError||attempt>=10)throw error;
   await delay(100);
  }
 }
}
