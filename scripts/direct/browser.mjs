import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { chromium } from 'playwright';
export async function withBrowser(work) {
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
 const child=spawn(join(homedir(),'.codex/bin/headless-chrome-safe'),[`--remote-debugging-port=${port}`,'--remote-debugging-address=127.0.0.1','about:blank'],{stdio:['ignore','ignore','pipe'],env:{...process.env,CODEX_HEADLESS_TIMEOUT_SECONDS:'60'}});
 let launchError;child.on('error',e=>{launchError=e;});child.stderr.on('data',()=>{});
 let browser;
 try {
  for(let i=0;i<60;i++){if(launchError)throw launchError;try{browser=await chromium.connectOverCDP(`http://127.0.0.1:${port}`,{timeout:500});break;}catch{await new Promise(r=>setTimeout(r,200));}}
  if(!browser)throw new Error('Не вдалося запустити безпечний браузер');
  const context=browser.contexts()[0];context.setDefaultTimeout(5000);
  return await work(context);
 }finally {await browser?.close().catch(()=>{});child.kill('SIGTERM');await new Promise(r=>{if(child.exitCode!==null)return r();const timer=setTimeout(r,4000);child.once('exit',()=>{clearTimeout(timer);r();});});}
}
