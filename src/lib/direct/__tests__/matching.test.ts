import { describe,it,expect } from 'vitest';
import { matchJob,arrangement } from '../match';
import { structuredJobs,detectAts,isSameDomain,careerLinks } from '../sources';
describe('technology matching',()=>{
 it('matches React frontend independently of salary, location and seniority',()=>{expect(matchJob('Junior Frontend Engineer','Build React applications with TypeScript. Office in London. Salary $1000.').kind).toBe('match');});
 it('accepts Next.js without requiring the entire CV',()=>{expect(matchJob('Frontend Developer','Develop websites using Next.js.').kind).toBe('match');});
 it('rejects backend roles without frontend responsibilities',()=>{expect(matchJob('Backend Engineer','Develop Node.js APIs. React exposure is a bonus.').kind).not.toBe('match');});
 it('matches substantive frontend work in a backend-titled role',()=>{expect(matchJob('Backend / Full Stack Engineer','Develop frontend user interfaces with React and maintain Node.js APIs.').kind).toBe('match');});
 it('keeps mobile-only work for review',()=>{expect(matchJob('React Native Engineer','Build React Native mobile apps.').kind).toBe('review');});
 it('does not mistake reactive systems for React',()=>{expect(matchJob('Backend Engineer','Build reactive streaming systems.').kind).toBe('skip');});
 it('does not match recruiter keyword lists',()=>{expect(matchJob('Technical Recruiter','React Next.js TypeScript frontend engineering.').kind).toBe('skip');});
 it('does not assume missing framework or description',()=>{expect(matchJob('Frontend Engineer','').kind).toBe('review');});
 it('matches AI-native titles that use the CV stack',()=>{
  expect(matchJob('AI-Native Backend Engineer (Node.js / NestJS)','Build agents.')).toMatchObject({kind:'match',reason:expect.stringContaining('AI-native')});
  expect(matchJob('AI Product Engineer','You will build LLM features in TypeScript.')).toMatchObject({kind:'match',evidence:['You will build LLM features in TypeScript.']});
 });
 it('sends AI-native titles without a known stack to review',()=>{expect(matchJob('AI Engineer','Build LLM features.').kind).toBe('review');});
 it('ignores AI titles of other stacks and other professions',()=>{
  for(const title of ['Senior Python AI Engineer','AI-Augmented Software Engineer (PHP)','AI/ML Engineer','Voice AI Developer','Викладач курсу AI Engineer','AI Product Manager','AI Data Engineer']) expect(matchJob(title,'We also use TypeScript somewhere.').kind,title).toBe('skip');
 });
 it('does not promote an ordinary role because the text mentions AI tools',()=>{expect(matchJob('Java Engineer','We use Claude Code, Cursor and Copilot. TypeScript is a plus. AI-native company.').kind).toBe('skip');});
 it('distinguishes hybrid and unknown from remote',()=>{expect(arrangement('Hybrid, remote two days')).toBe('hybrid');expect(arrangement('Kyiv')).toBe('unknown');expect(arrangement('not remote')).toBe('office');});
});
describe('source discovery',()=>{
 it('extracts JSON-LD JobPosting without guessing job URLs',()=>{const jobs=structuredJobs('<script type="application/ld+json">{"@graph":[{"@type":"JobPosting","title":"React Engineer","description":"<p>Build React UI</p>","url":"/jobs/123","jobLocationType":"TELECOMMUTE"}]}</script>','https://example.com/careers');expect(jobs[0].url).toBe('https://example.com/jobs/123');expect(jobs[0].remote).toBe('remote');});
 it('does not convert generic career text to fake jobs',()=>{expect(structuredJobs('<h1>We hire React developers</h1>','https://example.com')).toEqual([]);});
 it('detects supported ATS board URLs',()=>{expect(detectAts('https://jobs.lever.co/intellias/123')).toBe('lever:intellias');expect(detectAts('https://jobs.ashbyhq.com/preply')).toBe('ashby:preply');});
 it('accepts the company subdomain but rejects lookalike domains',()=>{expect(isSameDomain('https://careers.example.com/jobs','https://www.example.com')).toBe(true);expect(isSameDomain('https://example.com.evil.test/jobs','https://example.com')).toBe(false);});
 it('ranks and bounds official career links',()=>{const result=careerLinks([
  {url:'https://example.com/about',label:'About'},
  {url:'https://careers.example.com/jobs',label:'Vacancies'},
  {url:'https://example.com/blog/jobs-at-example',label:'Blog'},
  {url:'https://example.com/careers/engineering',label:'Engineering careers'},
  {url:'https://example.com/careers/design',label:'Design careers'},
  {url:'https://example.com/careers/sales',label:'Sales careers'},
 ],'https://example.com',3);expect(result).toHaveLength(3);expect(result[0].url).toContain('/jobs');expect(result.every(link=>isSameDomain(link.url,'https://example.com'))).toBe(true);});
});
