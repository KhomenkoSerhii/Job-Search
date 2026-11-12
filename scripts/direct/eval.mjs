// Evaluates job scoring against hand labels. Jobs are read from Supabase; hand labels and results live in .direct/eval/ (local-only, git-ignored).
//   sheet [--size 40] [--seed 1] [--force]  sample jobs into labels.csv and snapshot them to jobs.json
//   run [--llm] [--threshold 7]             compare the keyword matcher (and Groq with --llm) to the labels
// The snapshot keeps the eval repeatable after a full rescan deletes old jobs. The LLM run uses
// the app's own prompt, schema and limits (src/lib/ai-score.ts, src/lib/ai-limits.ts).
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { LABELS, agreement, parseCsv, sampleForLabels, toCsv } from '../../src/lib/direct/eval.ts';
import { SCORE_SCHEMA, scoreMaxTokens, scoreSystemPrompt } from '../../src/lib/ai-score.ts';
import { MAX_AI_DESC_LEN, MAX_AI_JOBS } from '../../src/lib/ai-limits.ts';
import { aiClient, aiModel, aiText } from '../../src/lib/ai.ts';
import { loadStateForMcp } from '../../src/lib/direct/db.ts';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const data=resolve(process.env.DIRECT_DATA_DIR||join(root,'.direct'));
const dir=join(data,'eval'),sheetFile=join(dir,'labels.csv'),jobsFile=join(dir,'jobs.json'),profileFile=join(dir,'profile.txt');
const PROFILE=`Senior Frontend / frontend-heavy Full-stack engineer, 7+ years with React, TypeScript and Next.js; Node.js backend (REST APIs, MongoDB, PostgreSQL); LLM features in production (OpenAI, Groq, streaming responses, structured outputs). Based in Lviv, Ukraine; remote only (Ukraine, EU or EMEA). English B2. Avoid gambling/iGaming, adult products, roles that require living outside Ukraine, and unpaid work.\n`;
const {positionals,values}=parseArgs({allowPositionals:true,options:{size:{type:'string',default:'40'},seed:{type:'string',default:'1'},force:{type:'boolean',default:false},llm:{type:'boolean',default:false},threshold:{type:'string',default:'7'}}});
const exists=file=>access(file).then(()=>true,()=>false);
const pct=v=>v===null?'n/a':`${Math.round(v*100)}%`;
const num=v=>v===null?'n/a':v.toFixed(1);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

async function sheet(){
 if(await exists(sheetFile)&&!values.force)throw new Error(`${sheetFile} already exists; label it, or pass --force to start over`);
 const state=await loadStateForMcp(); // jobs now live in Supabase (needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env)
 const rows=sampleForLabels(state.jobs,Number(values.size),Number(values.seed));
 const ids=new Set(rows.map(r=>r.id));
 const snapshot=state.jobs.filter(j=>ids.has(j.id)).map(({id,company,title,url,locations,description,match})=>({id,company,title,url,locations,description,match}));
 await mkdir(dir,{recursive:true,mode:0o700});
 await writeFile(sheetFile,toCsv(rows),{mode:0o600});
 await writeFile(jobsFile,JSON.stringify(snapshot,null,1),{mode:0o600});
 if(!await exists(profileFile))await writeFile(profileFile,PROFILE,{mode:0o600});
 console.log(`Wrote ${rows.length} jobs to ${sheetFile}\nFill the "label" column with ${LABELS.join(' / ')}, save as CSV, then run: npm run direct:eval -- run --llm\nThe LLM uses the profile in ${profileFile}; edit it to match the one in the app settings.`);
}

async function scoreWithLlm(jobs,profile){
 if(!process.env.GROQ_API_KEY)throw new Error('GROQ_API_KEY is not set (put it in .env)');
 const client=aiClient(process.env.GROQ_API_KEY),scores=new Map();
 for(let i=0;i<jobs.length;i+=MAX_AI_JOBS){
  // Free tier: 8000 tokens/min and one batch uses ~6k, so wait a minute between batches.
  if(i)await sleep(60000);
  const batch=jobs.slice(i,i+MAX_AI_JOBS).map(j=>({url:j.url,title:j.title,company:j.company,locations:j.locations,description:(j.description||'').slice(0,MAX_AI_DESC_LEN)}));
  console.log(`Groq: jobs ${i+1}-${i+batch.length} of ${jobs.length}`);
  const request=()=>client.chat.completions.create({model:aiModel(),max_completion_tokens:scoreMaxTokens(batch.length),reasoning_effort:'low',messages:[{role:'system',content:scoreSystemPrompt(profile)},{role:'user',content:JSON.stringify(batch)}],response_format:{type:'json_schema',json_schema:{name:'ai_scores',strict:true,schema:SCORE_SCHEMA}}});
  let completion;
  try{completion=await request();}catch(e){if(e?.status!==429)throw e;console.log('Rate limited, retrying in 60s');await sleep(60000);completion=await request();}
  for(const s of JSON.parse(aiText(completion)).scores)scores.set(s.url,s);
 }
 return scores;
}

function report(name,result,scale){
 const c=result.confusion;
 console.log(`\n${name}\n  labelled ${result.labelled} (${result.maybe} maybe, left out of fit/no metrics)\n  precision ${pct(result.precision)}  recall ${pct(result.recall)}  accuracy ${pct(result.accuracy)}  [tp ${c.tp} fp ${c.fp} fn ${c.fn} tn ${c.tn}]\n  mean score (${scale}): fit ${num(result.meanScore.fit)} · maybe ${num(result.meanScore.maybe)} · no ${num(result.meanScore.no)}`);
}

async function run(){
 const labelled=parseCsv(await readFile(sheetFile,'utf8')).map(r=>({...r,label:r.label.toLowerCase()})).filter(r=>LABELS.includes(r.label));
 if(labelled.length<10)throw new Error(`Only ${labelled.length} rows labelled in ${sheetFile}; label at least 10 (${LABELS.join(' / ')})`);
 const jobs=new Map(JSON.parse(await readFile(jobsFile,'utf8')).map(j=>[j.id,j]));
 const rows=labelled.filter(r=>jobs.has(r.id));
 const matcher=agreement(rows.map(r=>({id:r.id,label:r.label,predictedFit:r.matcher_kind==='match',score:Number(r.matcher_score)})));
 report('Keyword matcher (fit = kind "match")',matcher,'0-100');
 const result={createdAt:new Date().toISOString(),matcher};
 if(values.llm){
  const threshold=Number(values.threshold),profile=(await readFile(profileFile,'utf8')).trim();
  const scores=await scoreWithLlm(rows.map(r=>jobs.get(r.id)),profile);
  const scored=rows.filter(r=>scores.has(jobs.get(r.id).url)).map(r=>{const s=scores.get(jobs.get(r.id).url);return {id:r.id,label:r.label,predictedFit:s.score>=threshold,score:s.score,verdict:s.verdict};});
  const llm=agreement(scored);
  report(`Groq ${aiModel()} (fit = score >= ${threshold})`,llm,'0-10');
  if(scored.length<rows.length)console.log(`  ${rows.length-scored.length} jobs came back without a score`);
  const byId=new Map(scored.map(s=>[s.id,s]));
  if(llm.disagreements.length)console.log('\n  Disagreements:');
  for(const id of llm.disagreements){const j=jobs.get(id),s=byId.get(id);console.log(`  - you: ${s.label}, LLM: ${s.score}  ${j.company} | ${j.title}\n    ${s.verdict}`);}
  Object.assign(result,{llm,model:aiModel(),threshold,scores:scored});
 }
 const out=join(dir,`results-${result.createdAt.replace(/[:.]/g,'-')}.json`);
 await writeFile(out,JSON.stringify(result,null,1),{mode:0o600});
 console.log(`\nSaved ${out}`);
}

const commands={sheet,run};
if(!commands[positionals[0]]){console.error('Usage: npm run direct:eval -- sheet [--size 40] | run [--llm] [--threshold 7]');process.exit(1);}
try{await commands[positionals[0]]();}catch(e){console.error(e.message);process.exit(1);}
