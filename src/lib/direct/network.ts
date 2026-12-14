import { AsyncLocalStorage } from 'node:async_hooks';
const deadlines = new AsyncLocalStorage<AbortSignal>();
export function withSourceDeadline<T>(work: () => Promise<T>, ms = 25000): Promise<T> {
 const signal = AbortSignal.timeout(ms);
 return deadlines.run(signal, async () => {
  let abort: () => void = () => {};
  const timeout = new Promise<never>((_, reject) => { abort = () => reject(new Error(`Source timeout (${ms/1000}s)`)); signal.addEventListener('abort', abort, {once:true}); });
  try { return await Promise.race([work(), timeout]); } finally { signal.removeEventListener('abort', abort); }
 });
}
import { lookup } from "node:dns/promises";
export async function publicUrl(value:string):Promise<URL> {
 const u=new URL(value);
 if(!["http:","https:"].includes(u.protocol)||u.username||u.password||(u.port&&!['80','443'].includes(u.port)))throw new Error("Дозволено лише публічні HTTP(S) сторінки");
 const addresses=await lookup(u.hostname,{all:true,family:4});
 if(!addresses.length || addresses.some(({address})=>/^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])|192\.0\.0|198\.(18|19)|22[4-9]|23\d|24\d|25\d)(\.|$)/.test(address)))throw new Error("Приватна мережева адреса заборонена");
 return u;
}
/** Largest response read by default; ATS job-board APIs of big companies send more (maxBytes). */
export const MAX_RESPONSE_BYTES=8_000_000;
export async function publicText(value:string,init:RequestInit={},{maxBytes=MAX_RESPONSE_BYTES}:{maxBytes?:number}={}):Promise<{text:string;url:string}> {
 let url=value;
 for(let i=0;i<6;i++) {
  const deadline = deadlines.getStore();
  deadline?.throwIfAborted();
  await publicUrl(url);
  deadline?.throwIfAborted();
  const r=await fetch(url,{...init,redirect:"manual",cache:"no-store",headers:{"User-Agent":"Mozilla/5.0 (JobSearch direct vacancy monitor)",...init.headers},signal:AbortSignal.any([AbortSignal.timeout(12000), ...(deadline ? [deadline] : []), ...(init.signal ? [init.signal] : [])])});
  if(r.status>=300&&r.status<400&&r.headers.get("location")){url=new URL(r.headers.get("location")!,url).href;continue;}
  if(!r.ok)throw new Error(`HTTP ${r.status}`);
  const reader=r.body?.getReader();if(!reader)throw new Error("Порожня відповідь");
  const chunks:Uint8Array[]=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>maxBytes){await reader.cancel();throw new Error("Відповідь завелика");}chunks.push(value);}
  return {text:Buffer.concat(chunks).toString("utf8"),url};
 }
 throw new Error("Забагато перенаправлень");
}
