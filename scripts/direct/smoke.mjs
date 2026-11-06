import { createServer } from 'node:http';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { applyInPage } from './apply.mjs';
let submissions=0;
const server=createServer((req,res)=>{res.setHeader('Content-Type','text/html');if(req.method==='POST'){submissions++;req.resume();res.end('<h1>Thank you for applying</h1>');return;}res.end(`<h1>React Frontend Engineer</h1><form method="post" enctype="multipart/form-data"><label>Full name<input name="name" required></label><label>Email<input name="email" type="email" required></label>${req.url==='/missing'?'<label>Expected compensation<input name="salary" required></label>':''}<input type="file" name="resume" required><button type="submit">Submit application</button></form>`);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;const dir=await mkdtemp(join(tmpdir(),'direct-smoke-'));const resumePath=join(dir,'cv.pdf');await writeFile(resumePath,'%PDF-1.4\nTest fixture');
try{await withBrowser(async context=>{
 for(const [path,dispatch,expected] of [['/',false,'ready'],['/missing',true,'needs_input'],['/',true,'submitted']]){
  const reports=[];const page=await context.newPage();await applyInPage(page,{job:{title:'React Frontend Engineer',url:base+path,applyUrl:base+path},candidate:{name:'Test Applicant',email:'test@example.com'},application:{dispatch,answers:{}}},{resumePath,allowLocal:true,report:async(status,...rest)=>{reports.push({status,rest});}});assert.equal(reports.at(-1).status,expected,JSON.stringify(reports));await page.close();
 }
 assert.equal(submissions,1,'Preview and missing required answers must not submit');console.log('PASS: preview, required-answer blocking, real fixture upload + confirmed submission; one POST only.');
});}finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
