import { mkdir, readFile, writeFile, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { COMPANY_PACKS } from "../catalog";
import type { DirectState, DirectSource } from "./types";
import { douSlug } from "./dou";
export const DATA_DIR = process.env.DIRECT_DATA_DIR || path.join(process.cwd(), ".direct");
export const idFor = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 24);
export const canonical = (value: string) => { const u = new URL(value); u.hash = ""; for (const k of [...u.searchParams.keys()]) if (/^(utm_|from$|source$)/.test(k)) u.searchParams.delete(k); return u.href.replace(/\/$/, ""); };
type CatalogCompany = {name: string; website: string; career_url: string; dou_url?: string; website_status: string; directory_vacancy_count?:number};
async function readCatalog(): Promise<CatalogCompany[]> {
  return JSON.parse(await readFile(path.join(process.cwd(), "research/ua-companies/companies.json"), "utf8"));
}
const catalogSources = (catalog: CatalogCompany[]) =>
  catalog.filter(c => c.website_status === "listed_on_source_not_live_verified").map(c => ({c, url: c.career_url || c.website}));
/** Public board URL of an ATS source ("lever:slug"); SmartRecruiters is the fallback platform. */
export const atsUrl = (ats: string) => {
  const [platform, slug] = ats.split(":");
  return platform === "lever" ? `https://jobs.lever.co/${slug}` : platform === "ashby" ? `https://jobs.ashbyhq.com/${slug}` : platform === "greenhouse" ? `https://job-boards.greenhouse.io/${slug}` : platform === "workable" ? `https://apply.workable.com/${slug}` : `https://careers.smartrecruiters.com/${slug}`;
};
export interface StartupEntry { id: string; name: string; ats: string; url: string }
const startupsFile = () => path.join(process.cwd(), "research/startups/startups.json");
let startups: {mtime: number; list: Promise<StartupEntry[]>} | undefined;
/** Startup boards from research/startups/startups.json; empty when the file is missing or invalid. Re-read when the file's mtime changes. */
export async function startupList(): Promise<StartupEntry[]> {
  const mtime = await stat(startupsFile()).then(i => i.mtimeMs, () => -1);
  if (mtime < 0) { startups = undefined; return []; }
  if (startups?.mtime === mtime) return startups.list;
  const entry = {mtime, list: readFile(startupsFile(), "utf8").then(raw => {
    const list: unknown = JSON.parse(raw), out = new Map<string, StartupEntry>();
    if (!Array.isArray(list)) return [];
    for (const x of list) {
      if (typeof x?.name !== "string" || typeof x?.ats !== "string" || !/^(lever|ashby|greenhouse|workable|smartrecruiters):[^:\s/]+$/.test(x.ats)) continue;
      const url = atsUrl(x.ats), id = idFor(canonical(url));
      if (!out.has(id)) out.set(id, {id, name: x.name, ats: x.ats, url});
    }
    return [...out.values()];
  }).catch(() => { if (startups === entry) startups = undefined; return []; })}; // not cached on failure: the file may be fixed later
  startups = entry;
  return entry.list;
}
/** Number of startups in the current startups.json; 0 when missing or invalid. */
export const startupCount = async () => (await startupList()).length;
let slugs: Promise<Map<string,string>> | undefined;
/** Source id → DOU slug, to backfill sources created before the DOU fallback existed. */
export function douSlugs(): Promise<Map<string,string>> {
  slugs ??= readCatalog().then(catalog => new Map(catalogSources(catalog).map(({c, url}) => [idFor(canonical(url)), douSlug(c.dou_url || "")])));
  return slugs;
}
async function initial(): Promise<DirectState> {
  const catalog = await readCatalog();
  const sources: DirectSource[] = [];
  for (const {c, url} of catalogSources(catalog)) {
    sources.push({id:idFor(canonical(url)), name:c.name, url, enabled:true, status:"pending", known:{}, dou:douSlug(c.dou_url || "")});
  }
  const named: Record<string,string> = {ajax:"Ajax Systems", nix:"N-iX", "people-ai":"People.ai", devpro:"Dev-Pro", verygoodsecurity:"Very Good Security"};
  for (const ats of COMPANY_PACKS.filter(p => ["uaProduct","uaServices"].includes(p.id)).flatMap(p=>p.lines)) {
    const slug = ats.split(":")[1];
    const name = named[slug] || slug;
    const existing = sources.find(s => s.name.toLowerCase().replace(/[^a-z0-9]/g, "") === name.toLowerCase().replace(/[^a-z0-9]/g, ""));
    const url = atsUrl(ats);
    if (existing) existing.ats=ats;
    else sources.push({id:idFor(url), name, url, ats, enabled:true, status:"pending",known:{}});
  }
  const priority=new Map(catalog.map(c=>[c.name,c.directory_vacancy_count||0]));
  sources.sort((a,b)=>Number(!!b.ats)-Number(!!a.ats) || Number(b.name==='Flamingo')-Number(a.name==='Flamingo') || (priority.get(b.name)||0)-(priority.get(a.name)||0));
  return {version:1, sources:[...new Map(sources.map(s=>[s.id,s])).values()], jobs:[], applications:[], totalCatalog:catalog.length,
    settings:{monitoring:true, autoApply:false,intervalMinutes:10,dailyLimit:10},
    candidate:{name:"",email:"",phone:"",linkedin:"",github:"",location:"",resumeName:""}};
}
export async function readState(): Promise<DirectState> {
  try {return JSON.parse(await readFile(path.join(DATA_DIR,"state.json"),"utf8"));}
  catch(e) {if ((e as NodeJS.ErrnoException).code!=="ENOENT") throw e; return transaction(()=>{});}
}
export async function transaction(change: (state: DirectState)=>void): Promise<DirectState> {
  await mkdir(DATA_DIR,{recursive:true,mode:0o700});
  const lock=path.join(DATA_DIR,"write.lock"); let acquired=false;
  for(let i=0;i<100;i++) {
    try {await mkdir(lock); acquired=true; break;} catch(e) {
      if ((e as NodeJS.ErrnoException).code!=="EEXIST") throw e;
      // Transactions contain no network I/O. Only recover a stale write lock.
      const info=await stat(lock).catch(()=>null);
      if(info && Date.now()-info.mtimeMs>60000) await rm(lock,{recursive:true,force:true});
      await new Promise(r=>setTimeout(r,50));
    }
  }
  if(!acquired) throw new Error("Сховище зайняте; повтори запит");
  try {
    let state:DirectState;
    try {state=JSON.parse(await readFile(path.join(DATA_DIR,"state.json"),"utf8"));}
    catch(e) {if ((e as NodeJS.ErrnoException).code!=="ENOENT") throw e; state=await initial();}
    change(state);
    const temp=path.join(DATA_DIR,`state-${randomBytes(6).toString("hex")}.tmp`);
    await writeFile(temp,JSON.stringify(state),{mode:0o600});await rename(temp,path.join(DATA_DIR,"state.json"));return state;
  } finally {await rm(lock,{recursive:true,force:true});}
}
