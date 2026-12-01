import { beforeEach, describe, expect, it, vi } from 'vitest';
import { douFeedUrl, douJobs, douSlug, DOU_RECHECK_MINUTES } from '../dou';
import { fetchSource } from '../sources';
import { publicText } from '../network';
import type { DirectSource } from '../types';

vi.mock('../network', () => ({ publicText: vi.fn() }));
const getText = vi.mocked(publicText);

const item = (title: string, link: string, description = '&lt;p&gt;React &amp;amp; TypeScript&lt;/p&gt;') =>
  `<item><title>${title}</title><link>${link}</link><description>${description}</description><pubDate>Thu, 05 Nov 2026 10:00:00 +0200</pubDate></item>`;
const feed = (...items: string[]) => `<?xml version="1.0"?><rss version="2.0"><channel><title>Вакансії на DOU.ua</title>${items.join('')}</channel></rss>`;

describe('DOU company feed', () => {
  it('extracts the slug from a DOU company URL and validates it', () => {
    expect(douSlug('https://jobs.dou.ua/companies/everstar/')).toBe('everstar');
    expect(douSlug('')).toBe('');
    expect(douFeedUrl('everstar')).toBe('https://jobs.dou.ua/vacancies/everstar/feeds/');
    expect(() => douFeedUrl('../admin')).toThrow();
  });

  it('parses title, location, remote and a decoded description', () => {
    const { jobs, complete } = douJobs(feed(
      item('Frontend Developer в Acme, Київ', 'https://jobs.dou.ua/companies/acme/vacancies/1/?utm_source=jobsrss'),
      item('React Engineer в Acme в Україні, за кордоном, віддалено', 'https://jobs.dou.ua/companies/acme/vacancies/2/'),
    ));
    expect(complete).toBe(true);
    expect(jobs[0]).toMatchObject({ title: 'Frontend Developer', locations: ['Київ'], remote: 'unknown', description: 'React & TypeScript', published: '2026-11-05T08:00:00.000Z' });
    expect(jobs[1]).toMatchObject({ title: 'React Engineer в Acme', locations: ['за кордоном, віддалено'], remote: 'remote' });
  });

  it('keeps salaries out of the location and decodes the double-encoded title', () => {
    const { jobs } = douJobs(feed(
      item('Senior Frontend в Acme, від&amp;nbsp;$4000, віддалено', 'https://jobs.dou.ua/companies/acme/vacancies/3/'),
      item('Оператор в 54 ОМБр, $1300–4600, Краматорськ', 'https://jobs.dou.ua/companies/acme/vacancies/4/'),
      item('QA в Acme, 40000 грн', 'https://jobs.dou.ua/companies/acme/vacancies/5/'),
    ));
    expect(jobs.map((j) => [j.title, j.locations, j.remote])).toEqual([
      ['Senior Frontend', ['віддалено'], 'remote'],
      ['Оператор', ['Краматорськ'], 'unknown'],
      ['QA', [], 'unknown'],
    ]);
  });

  it('treats a full feed as possibly truncated', () => {
    const items = Array.from({ length: 25 }, (_, i) => item(`Dev ${i} в Acme`, `https://jobs.dou.ua/companies/acme/vacancies/${i}/`));
    expect(douJobs(feed(...items)).complete).toBe(false);
  });

  it('rejects a response that is not RSS', () => {
    expect(() => douJobs('<html>Captcha</html>')).toThrow('RSS');
  });
});

describe('fetchSource DOU fallback', () => {
  const source: DirectSource = { id: 'acme', name: 'Acme', url: 'https://acme.example', enabled: true, status: 'pending', known: {}, dou: 'acme' };
  beforeEach(() => {
    getText.mockReset();
  });

  it('reads the DOU feed when the site has no ATS or JobPosting markup', async () => {
    getText.mockImplementation(async (url) => String(url).startsWith('https://jobs.dou.ua/')
      ? { text: feed(item('Frontend Developer в Acme, Львів', 'https://jobs.dou.ua/companies/acme/vacancies/7/')), url: String(url) }
      : { text: '<h1>Welcome</h1>', url: String(url) });
    const result = await fetchSource(source);
    expect(getText).toHaveBeenCalledWith('https://jobs.dou.ua/vacancies/acme/feeds/');
    expect(result).toMatchObject({ url: 'https://acme.example', complete: true, recheckMinutes: DOU_RECHECK_MINUTES });
    expect(result.jobs.map((j) => j.title)).toEqual(['Frontend Developer']);
  });

  it('falls back when the site is down and accepts a company with no vacancies', async () => {
    getText.mockRejectedValueOnce(new Error('fetch failed')).mockResolvedValueOnce({ text: feed(), url: 'https://jobs.dou.ua/vacancies/acme/feeds/' });
    expect(await fetchSource(source)).toMatchObject({ jobs: [], complete: true });
    expect(getText).toHaveBeenLastCalledWith('https://jobs.dou.ua/vacancies/acme/feeds/');
  });

  it('keeps the site error first when DOU fails too, and skips DOU without a slug', async () => {
    getText.mockRejectedValue(new Error('HTTP 503'));
    await expect(fetchSource(source)).rejects.toThrow(/^HTTP 503; DOU: HTTP 503$/);
    getText.mockResolvedValue({ text: '<h1>Welcome</h1>', url: 'https://acme.example' });
    await expect(fetchSource({ ...source, dou: '' })).rejects.toThrow('Потрібен окремий парсер');
  });
});
