// MCP server over the direct job monitor, for Claude Code and other MCP clients (stdio).
// Reads and writes Supabase directly (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY from the env or .env),
// so it works without the app running. The one write, marking a job viewed, updates the same row the UI does.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { jobDetailsOf, monitorStatus, searchJobs, ttlCache } from '../src/lib/direct/mcp.ts';
import { getApplicationByJob, getJob, loadStateForMcp, setViewed } from '../src/lib/direct/db.ts';
// The full state (with descriptions) is heavy: reuse it for 60 s. Status only needs light job rows.
const full=ttlCache(()=>loadStateForMcp(),60000);
const light=ttlCache(()=>loadStateForMcp({withDescriptions:false}),60000);
const readState=()=>full.get();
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
},guard(async({id})=>{const job=await getJob(id);return job?json(jobDetailsOf(job,await getApplicationByJob(id))):fail(`No job with id ${id}`);}));
server.registerTool('monitor_status',{
 title:'Monitor status',
 description:'Counts of open, matching, new and unviewed jobs, source health, last scan time and whether the worker is alive.',
 inputSchema:{},
 annotations:{readOnlyHint:true},
},guard(async()=>json(monitorStatus(await light.get()))));
server.registerTool('mark_viewed',{
 title:'Mark job viewed',
 description:'Mark a job as viewed (or not) so it drops out of the default search.',
 inputSchema:{id:z.string(),viewed:z.boolean().optional().describe('Default true')},
 annotations:{idempotentHint:true},
},guard(async({id,viewed=true})=>{
 await setViewed(id,viewed);
 full.clear();light.clear();
 return json({ok:true,id,viewed});
}));
await server.connect(new StdioServerTransport());
