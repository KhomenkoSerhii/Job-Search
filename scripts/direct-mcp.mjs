// MCP server over the direct job monitor, for Claude Code and other MCP clients (stdio).
// Reads .direct/state.json directly: the store writes it with an atomic rename, so a read
// is always a whole snapshot and works without the app running. The one write, marking a
// job viewed, goes through the app's API so it shares the UI's lock and validation.
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { jobDetails, monitorStatus, searchJobs } from '../src/lib/direct/mcp.ts';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const dir=resolve(process.env.DIRECT_DATA_DIR||join(root,'.direct'));
const base=process.env.DIRECT_APP_URL||'http://127.0.0.1:3000';
if(!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw new Error('MCP server expects a loopback application URL');
const readState=async()=>{try{return JSON.parse(await readFile(join(dir,'state.json'),'utf8'));}catch(e){if(e.code==='ENOENT')throw new Error('No job data yet: open the app and start monitoring first');throw e;}};
const json=data=>({content:[{type:'text',text:JSON.stringify(data,null,2)}]});
const fail=message=>({content:[{type:'text',text:message}],isError:true});
const guard=fn=>async args=>{try{return await fn(args);}catch(e){return fail(e.message);}};
const server=new McpServer({name:'direct-jobs',version:'1.0.0'});
server.registerTool('search_jobs',{
 title:'Search jobs',
 description:'Search vacancies collected from company career pages, best matches first. Each job lists red flags with the sentence that triggered them. Unviewed open jobs only unless asked otherwise. Words in query must all appear in the title, company, description or location.',
 inputSchema:{
  query:z.string().optional().describe('Space-separated words, e.g. "react remote"'),
  kind:z.enum(['match','review','any']).optional().describe('match = fits the profile, review = needs a human look; default any'),
  onlyNew:z.boolean().optional().describe('Only jobs first seen after the source baseline'),
  includeViewed:z.boolean().optional(),
  includeClosed:z.boolean().optional(),
  remoteOnly:z.boolean().optional(),
  excludeFlagged:z.boolean().optional().describe('Hide jobs with red flags (gambling, adult, residency outside Ukraine, unpaid)'),
  group:z.enum(['startups','ua']).optional().describe('startups = startup boards (YC etc.), ua = Ukrainian companies; default both'),
  limit:z.number().int().min(1).max(50).optional().describe('Default 20'),
 },
 annotations:{readOnlyHint:true},
},guard(async args=>json(searchJobs(await readState(),args))));
server.registerTool('get_job',{
 title:'Get job details',
 description:'Full description, match evidence and application status for one job id from search_jobs.',
 inputSchema:{id:z.string()},
 annotations:{readOnlyHint:true},
},guard(async({id})=>{const job=jobDetails(await readState(),id);return job?json(job):fail(`No job with id ${id}`);}));
server.registerTool('monitor_status',{
 title:'Monitor status',
 description:'Counts of open, matching, new and unviewed jobs, source health, last scan time and whether the worker is alive.',
 inputSchema:{},
 annotations:{readOnlyHint:true},
},guard(async()=>json(monitorStatus(await readState()))));
server.registerTool('mark_viewed',{
 title:'Mark job viewed',
 description:'Mark a job as viewed (or not) so it drops out of the default search. Needs the app running locally.',
 inputSchema:{id:z.string(),viewed:z.boolean().optional().describe('Default true')},
 annotations:{idempotentHint:true},
},guard(async({id,viewed=true})=>{
 const token=(await readFile(join(dir,'access.key'),'utf8')).trim();
 let r;try{r=await fetch(`${base}/api/direct`,{method:'POST',headers:{'Content-Type':'application/json','x-direct-token':token},body:JSON.stringify({action:'viewed',jobId:id,viewed}),signal:AbortSignal.timeout(15000)});}
 catch{return fail(`The app is not reachable at ${base}. Start it with "npm run dev" and try again.`);}
 const data=await r.json().catch(()=>({}));
 return r.ok?json({ok:true,id,viewed}):fail(data.error||`HTTP ${r.status}`);
}));
await server.connect(new StdioServerTransport());
