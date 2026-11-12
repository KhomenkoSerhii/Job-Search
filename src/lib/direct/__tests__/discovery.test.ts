import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchSource } from '../sources';
import type { DirectSource } from '../types';
import { publicText } from '../network';

vi.mock('../network', () => ({ publicText: vi.fn() }));
const getText=vi.mocked(publicText);
const source:DirectSource={id:'company',name:'Example',url:'https://example.com',enabled:true,status:'pending',known:{}};
const jobJson=(url:string)=>`<script type="application/ld+json">{"@type":"JobPosting","title":"React Engineer","description":"Build React UI","url":"${url}"}</script>`;
const page=(text:string,url:string)=>({text,url});

describe('bounded official career discovery',()=>{
 beforeEach(()=>getText.mockReset());
 it('continues after a failed first career page and keeps the original source URL',async()=>{
  getText.mockImplementation(async url=>{
   const parsed=new URL(String(url),'https://example.com'), path=parsed.pathname;
   if(path==='/')return page('<a href="/careers">Careers</a><a href="/jobs">Jobs</a>','https://example.com');
   if(path==='/careers')throw new Error('HTTP 403');
   if(path==='/jobs')return page(jobJson('/jobs/react'),'https://example.com/jobs');
   return page('',parsed.href);
  });
  const result=await fetchSource(source);
  expect(result.jobs).toHaveLength(1); expect(result.complete).toBe(false); expect(result.url).toBe('https://example.com');
 });
 it('does not turn an all-failing discovery into an empty success',async()=>{
  getText.mockResolvedValue(page('<h1>We are hiring</h1>','https://example.com'));
  await expect(fetchSource(source)).rejects.toThrow('Потрібен окремий парсер');
 });
 it('caps career pages at three and detail pages at twelve',async()=>{
  getText.mockImplementation(async url=>{
   if(url==='https://example.com')return page(Array.from({length:5},(_,i)=>`<a href="/careers/${i}">Careers ${i}</a>`).join(''),'https://example.com');
   if(/^https:\/\/example\.com\/careers\/\d$/.test(url))return page(Array.from({length:20},(_,i)=>`<a href="/jobs/${url.at(-1)}-${i}">React Engineer ${i}</a>`).join(''),url);
   return page('',url);
  });
  await expect(fetchSource(source)).rejects.toThrow('Потрібен окремий парсер');
  expect(getText).toHaveBeenCalledTimes(1+3+12);
 });
});
