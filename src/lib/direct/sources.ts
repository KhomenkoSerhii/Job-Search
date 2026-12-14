import { publicText } from "./network.ts";
import { fetchIntellias } from "./intellias.ts";
import { fetchCapgemini, CAPGEMINI_HOSTS } from "./capgemini.ts";
import { fetchDouCompany, fetchDouCategory, isDouCategoryUrl, DOU_RECHECK_MINUTES } from "./dou.ts";
import { stripHtml } from "../fetchers/shared.ts";
import type { DirectSource, DirectJob } from "./types.ts";
import { arrangement } from "./match.ts";
/** A vacancy as fetched; `company` is set only by multi-company feeds (DOU categories), otherwise the source name is used. */
export type RawJob=Pick<DirectJob,"title"|"url"|"applyUrl"|"description"|"locations"|"remote"|"published">&{company?:string};
type Obj=Record<string,unknown>;
const object=(x:unknown):Obj=>x&&typeof x==="object"&&!Array.isArray(x)?x as Obj:{};
const array=(x:unknown):unknown[]=>Array.isArray(x)?x:[];
const str=(x:unknown)=>typeof x==="string"?x:"";
const plain=(x:unknown)=>stripHtml(str(x).replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&amp;/g,"&"));
export function detectAts(text:string):string|undefined {
 const patterns:[RegExp,string][]=[[/https?:\/\/(?:jobs|api)\.lever\.co\/(?:v0\/postings\/)?([\w-]+(?:\.[\w-]+)*)/i,"lever"],[/https?:\/\/jobs\.ashbyhq\.com\/([\w-]+(?:\.[\w-]+)*)/i,"ashby"],[/https?:\/\/(?:boards|job-boards)\.greenhouse\.io\/([\w-]+)/i,"greenhouse"],[/https?:\/\/apply\.workable\.com\/([\w-]+)/i,"workable"],[/https?:\/\/careers\.smartrecruiters\.com\/([\w-]+)/i,"smartrecruiters"]];
 for(const [pattern,platform] of patterns){const m=pattern.exec(text);if(m && !['api','embed','v1'].includes(m[1]))return `${platform}:${m[1]}`;}
}
export function links(html:string,base:string):{url:string;label:string}[] {
 const out:{url:string;label:string}[]=[];
 for(const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)){
  try{const u=new URL(m[1].replace(/&amp;/g,"&"),base);if(/^https?:$/.test(u.protocol)){u.hash='';out.push({url:u.href,label:plain(m[2])});}}catch{}
 }
 return [...new Map(out.map(l=>[l.url,l])).values()];
}
function hostWithoutWww(hostname:string):string { return hostname.toLowerCase().replace(/^www\./,''); }
/** Allow a company's main site and its subdomains, while rejecting lookalike domains. */
export function isSameDomain(candidate:string,base:string):boolean {
 try {
  const a=hostWithoutWww(new URL(candidate).hostname), b=hostWithoutWww(new URL(base).hostname);
  return a===b || a.endsWith(`.${b}`);
 } catch { return false; }
}
const careerSignal=/(?:career|vacanc|job(?:s)?|join[ -]?us|open[ -]?positions?|work[ -]?with[ -]?us|команд|ваканс)/i;
/** Rank links likely to contain a vacancy listing. Kept conservative to avoid crawling site navigation. */
export function careerLinks(items:{url:string;label:string}[],base:string,max=4):{url:string;label:string}[] {
 const scored=items.flatMap(link=>{
  if(!isSameDomain(link.url,base))return [];
  let u:URL;try{u=new URL(link.url,base);}catch{return [] as never[];}
  const baseUrl=new URL(base); u.hash='';
  if((u.origin===baseUrl.origin&&u.pathname===baseUrl.pathname)||!careerSignal.test(`${u.pathname} ${link.label}`))return [];
  let score=0;
  if(/career|vacanc|job|join|open-position|work-with-us|ваканс/i.test(u.pathname))score+=3;
  if(careerSignal.test(link.label))score+=2;
  if(/(?:^|\/)(?:blog|news|privacy|cookie|terms|about)(?:\/|$)/i.test(u.pathname))return [];
  return [{...link,url:u.href,score}];
 });
 return [...new Map(scored.sort((a,b)=>b.score-a.score).map(link=>[link.url,link])).values()].slice(0,max).map(link=>({url:link.url,label:link.label}));
}
export function structuredJobs(html:string,base:string):RawJob[] {
 const jobs:RawJob[]=[];
 function walk(value:unknown){if(Array.isArray(value)){value.forEach(walk);return;} const o=object(value);if(o['@type']==='JobPosting'){
  const title=str(o.title),description=plain(o.description);if(!title||!description)return;
  let url:string;try{url=new URL(str(o.url)||base,base).href;}catch{return;}
  const locations=array(Array.isArray(o.jobLocation)?o.jobLocation:[o.jobLocation]).map(l=>Object.values(object(object(l).address)).filter(v=>typeof v==='string').join(', ')).filter(Boolean);
  jobs.push({title,url,applyUrl:url,description,locations,remote:o.jobLocationType==='TELECOMMUTE'?'remote':arrangement(locations.join(' ')),published:str(o.datePosted)||null});
 }else {if(o['@graph'])walk(o['@graph']);if(o.itemListElement)walk(o.itemListElement);if(o.item)walk(o.item);}}
 for(const m of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi))try{walk(JSON.parse(m[1]));}catch{}
 return jobs;
}
/** A board name as it goes into the ATS API path: letters, digits, _ and -, dot-separated parts (primer.io), no "..". */
export function validAtsSlug(slug:string|undefined):boolean { return !!slug && /^[\w-]+(\.[\w-]+)*$/.test(slug); }
/** Big boards with full descriptions in the listing (Lever veeva, Ashby doit) send over 12 MB. */
const ATS_MAX_BYTES=32_000_000;
async function atsJobs(ats:string):Promise<RawJob[]> {
 const [platform,slug]=ats.split(':');if(!validAtsSlug(slug))throw new Error('Невалідна назва ATS');
 const endpoints:Record<string,string>={lever:`https://api.lever.co/v0/postings/${slug}?mode=json`,ashby:`https://api.ashbyhq.com/posting-api/job-board/${slug}`,greenhouse:`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`,workable:`https://apply.workable.com/api/v1/widget/accounts/${slug}?details=true`,smartrecruiters:`https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=100`};
 if(!endpoints[platform])throw new Error('Непідтримувана ATS');
 const d:unknown=JSON.parse((await publicText(endpoints[platform],{},{maxBytes:ATS_MAX_BYTES})).text),root=object(d);
 const raw=platform==='lever'?d:platform==='smartrecruiters'?root.content:root.jobs;
 if(!Array.isArray(raw))throw new Error('Формат ATS змінився; вакансії не позначено закритими');
 if(platform==='smartrecruiters' && Number(root.totalFound)>100)throw new Error('SmartRecruiters: потрібна пагінація для повної перевірки');
 const jobs:RawJob[]=[];
 for(const item of raw){const j=object(item);let title='',url='',applyUrl='',description='',location='',remote:RawJob['remote']='unknown',published:string|null=null;
  if(platform==='lever') {title=str(j.text);url=str(j.hostedUrl);applyUrl=str(j.applyUrl)||`${url}/apply`;location=str(object(j.categories).location);description=[plain(j.descriptionPlain||j.description),...array(j.lists).map(x=>`${str(object(x).text)}. ${plain(object(x).content)}`),plain(j.additionalPlain||j.additional)].join('\n');remote=j.workplaceType==='remote'?'remote':arrangement(`${str(j.workplaceType)} ${location}`);published=typeof j.createdAt==='number'?new Date(j.createdAt).toISOString():null;}
  else if(platform==='ashby'){title=str(j.title);url=str(j.jobUrl)||`https://jobs.ashbyhq.com/${slug}/${str(j.id)}`;applyUrl=str(j.applyUrl)||url;description=plain(j.descriptionPlain||j.descriptionHtml);location=str(j.location);remote=j.isRemote===true?'remote':arrangement(location);published=str(j.publishedAt)||null;}
  else if(platform==='greenhouse'){title=str(j.title);url=str(j.absolute_url);applyUrl=url;description=plain(j.content);location=str(object(j.location).name);remote=arrangement(location);published=str(j.first_published)||null;}
  else if(platform==='workable'){title=str(j.title);url=str(j.url);applyUrl=url;description=plain(j.description);location=[str(j.city),str(j.country)].filter(Boolean).join(', ');remote=j.telecommuting===true?'remote':arrangement(location);published=str(j.created_at)||null;}
  else {title=str(j.name);url=str(j.ref);applyUrl=`https://jobs.smartrecruiters.com/${slug}/${str(j.id)}`;url=applyUrl;location=str(object(j.location).city);remote=object(j.location).remote===true?'remote':'unknown';}
  if(!title||!url)throw new Error('ATS повернула вакансію без назви або адреси');
  // Fetch details only when the listing omits them; incomplete descriptions go to review.
  if(!description && /front|react|full.?stack|javascript|software engineer/i.test(title))try{const page=await publicText(url);description=structuredJobs(page.text,page.url)[0]?.description||'';}catch{}
  jobs.push({title,url,applyUrl,description,locations:location?[location]:[],remote,published});
 }
 return jobs;
}
export type SourceResult={jobs:RawJob[];ats?:string;url:string;complete:boolean;recheckMinutes?:number};
export async function fetchSource(source:DirectSource):Promise<SourceResult> {
 if(new URL(source.url).hostname==='career.intellias.com')return fetchIntellias(source);
 if(CAPGEMINI_HOSTS.has(new URL(source.url).hostname))return fetchCapgemini(source);
 if(isDouCategoryUrl(source.url))return fetchDouCategory(source.url);
 if(source.ats)return {jobs:await atsJobs(source.ats),ats:source.ats,url:source.url,complete:true};
 try{return await fetchSite(source);}
 catch(siteError){
  if(!source.dou)throw siteError;
  // The site gave nothing usable; the company's DOU feed is the fallback. Keep the site
  // error first in the message so issue classification still reflects the site.
  try{return {...await fetchDouCompany(source.dou),url:source.url,recheckMinutes:DOU_RECHECK_MINUTES};}
  catch(douError){throw new Error(`${siteError instanceof Error?siteError.message:String(siteError)}; DOU: ${douError instanceof Error?douError.message:String(douError)}`);}
 }
}
async function fetchSite(source:DirectSource):Promise<SourceResult> {
 const page=await publicText(source.url),ats=detectAts(page.url+' '+page.text);
 if(ats)return {jobs:await atsJobs(ats),ats,url:page.url,complete:true};
 const found=structuredJobs(page.text,page.url);
 if(found.length)return {jobs:found,url:page.url,complete:false};
 // A company may expose several localized or department-specific vacancy pages.
 // Probe a small, ranked set rather than trusting the first navigation link.
 const candidates=careerLinks(links(page.text,page.url),page.url,3);
 const careerPages=await Promise.allSettled(candidates.map(link=>publicText(link.url)));
 for(const result of careerPages){
  if(result.status==='rejected')continue;
  const candidate=result.value;
  const candidateAts=detectAts(candidate.url+' '+candidate.text);
  if(candidateAts)return {jobs:await atsJobs(candidateAts),ats:candidateAts,url:candidate.url,complete:true};
  found.push(...structuredJobs(candidate.text,candidate.url));
 }
 const details=[...links(page.text,page.url),...careerPages.flatMap(result=>result.status==='fulfilled'?links(result.value.text,result.value.url):[])]
  .filter((link,index,all)=>all.findIndex(other=>other.url===link.url)===index)
  .filter(l=>isSameDomain(l.url,page.url)&&/front.?end|react|full.?stack|javascript|software engineer/i.test(l.label)).slice(0,12);
 for(let i=0;i<details.length;i+=3){const results=await Promise.allSettled(details.slice(i,i+3).map(async l=>{const p=await publicText(l.url);return structuredJobs(p.text,p.url);}));for(const r of results)if(r.status==='fulfilled')found.push(...r.value);}
 if(!found.length)throw new Error('Потрібен окремий парсер: ATS / JobPosting не знайдено');
 return {jobs:[...new Map(found.map(j=>[j.url,j])).values()],url:page.url,complete:false};
}
