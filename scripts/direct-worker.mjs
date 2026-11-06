import { readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { withBrowser } from './direct/browser.mjs';
import { applyInPage } from './direct/apply.mjs';
const base=process.env.DIRECT_APP_URL||'http://127.0.0.1:3000';
if(!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw new Error('Worker expects a loopback application URL');
const dir=resolve(process.env.DIRECT_DATA_DIR||'.direct');
let stopping=false;process.on('SIGTERM',()=>{stopping=true;});process.on('SIGINT',()=>{stopping=true;});
async function api(body){const token=(await readFile(join(dir,'access.key'),'utf8')).trim();const r=await fetch(`${base}/api/direct`,{method:'POST',headers:{'Content-Type':'application/json','x-direct-token':token},body:JSON.stringify(body),signal:AbortSignal.timeout(240000)});const data=await r.json();if(!r.ok)throw new Error(data.error||`HTTP ${r.status}`);return data;}
await fetch(`${base}/api/direct?action=status`,{signal:AbortSignal.timeout(15000)}); // Initialize local store and owner token.
let delaySeconds=60;
while(!stopping){
 try{
  if(process.argv.includes('--full-scan')){const state=await (await fetch(`${base}/api/direct?action=status`,{signal:AbortSignal.timeout(15000)})).json();if(state.fullScan?.status!=='running'&&!state.settings?.monitoring)break;}
  await api({action:'tick',scanOnly:process.argv.includes('--scan-only')});
  const state=await (await fetch(`${base}/api/direct?action=status`,{signal:AbortSignal.timeout(15000)})).json();delaySeconds=state.fullScan?.status==='running'?2:10;
  const task=process.argv.includes('--scan-only')?null:await api({action:'claim'});
  if(task)await withBrowser(async context=>{const page=await context.newPage();await applyInPage(page,task,{resumePath:join(dir,'resume.pdf'),report:(status,message,fields=[],proof='')=>api({action:'result',id:task.application.id,status,message,fields,proof})});});
 }catch(e){console.error(new Date().toISOString(),e.message);}
 if(process.argv.includes('--once'))break;
 for(let i=0;i<delaySeconds&&!stopping;i++)await new Promise(r=>setTimeout(r,1000));
}
