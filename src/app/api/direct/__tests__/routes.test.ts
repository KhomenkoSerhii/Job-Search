import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/direct/db', () => {
  class DirectDbMissing extends Error {}
  return {
    DirectDbMissing,
    revision: vi.fn(),
    version: vi.fn(),
    snapshot: vi.fn(),
    getJob: vi.fn(),
    getJobByUrl: vi.fn(),
    getSettings: vi.fn(),
    setViewed: vi.fn(),
    updateSettings: vi.fn(),
    updateCandidate: vi.fn(),
    setSourceEnabled: vi.fn(),
    prepareApplication: vi.fn(),
    cancelApplication: vi.fn(),
    deleteApplication: vi.fn(),
    saveAnswers: vi.fn(),
    applyWorkerResult: vi.fn(),
    setStartupsRefresh: vi.fn(),
    uploadResume: vi.fn(),
    resumeSignedUrl: vi.fn(),
    statsReport: vi.fn(),
  };
});
vi.mock('@/lib/direct/monitor', () => ({
  tick: vi.fn(),
  scanSource: vi.fn(),
  fullScanAction: vi.fn(),
  claim: vi.fn(),
}));

import * as db from '@/lib/direct/db';
import * as monitor from '@/lib/direct/monitor';
import { OWNER_COOKIE, ownerToken } from '@/lib/direct/auth';
import { GET, POST } from '../route';
import * as tickRoute from '../tick/route';
import * as loginRoute from '../login/route';
import * as statsRoute from '../stats/route';

const SECRET = 'owner-secret';
const ownerHeaders = { cookie: `${OWNER_COOKIE}=${ownerToken(SECRET)}` };
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('http://localhost/api/direct', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  vi.resetAllMocks();
  process.env.DIRECT_OWNER_SECRET = SECRET;
  process.env.DIRECT_WORKER_TOKEN = 'worker-token';
  process.env.DIRECT_CRON_SECRET = 'cron-secret';
  process.env.GITHUB_DISPATCH_TOKEN = 'gh-token';
  delete process.env.GITHUB_REPO;
});
afterEach(() => vi.unstubAllGlobals());

describe('/api/direct', () => {
  it('rejects snapshot without owner cookie (401)', async () => {
    const res = await GET(new Request('http://localhost/api/direct'));
    expect(res.status).toBe(401);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(db.snapshot).not.toHaveBeenCalled();
  });

  it('returns the revision plus live heartbeat fields for the owner', async () => {
    const v = { revision: 42, workerHeartbeat: '2026-11-12T10:00:00Z', lastScan: null };
    vi.mocked(db.version).mockResolvedValue(v);
    const res = await GET(new Request('http://localhost/api/direct?action=version', { headers: ownerHeaders }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(v);
  });

  it('loads one job by id or by its URL, 404 when unknown', async () => {
    vi.mocked(db.getJob).mockResolvedValue({ id: 'j1' } as never);
    vi.mocked(db.getJobByUrl).mockResolvedValue(null);
    const byId = await GET(new Request('http://localhost/api/direct?action=job&id=j1', { headers: ownerHeaders }));
    expect(await byId.json()).toEqual({ id: 'j1' });
    const url = 'https://jobs.example.com/a?b=1';
    const byUrl = await GET(new Request(`http://localhost/api/direct?action=job&url=${encodeURIComponent(url)}`, { headers: ownerHeaders }));
    expect(db.getJobByUrl).toHaveBeenCalledWith(url);
    expect(byUrl.status).toBe(404);
  });

  it('a manual scan starts the GitHub scan of both lanes and never scans on Vercel', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await POST(post({ action: 'scan' }, ownerHeaders));
    expect(res.status).toBe(200);
    expect(monitor.tick).not.toHaveBeenCalled();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.github.com/repos/KhomenkoSerhii/Job-Search/actions/workflows/direct-scan.yml/dispatches');
    expect(JSON.parse(init.body)).toEqual({ ref: 'main', inputs: { lanes: 'main,startups' } });
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }));
    const failed = await POST(post({ action: 'scan' }, ownerHeaders));
    expect(failed.status).toBe(400);
    expect((await failed.json()).error).toMatch(/GitHub не запустив перевірку/);
  });

  it('rejects resumes over 4 MB', async () => {
    const form = new FormData();
    form.append('resume', new File([new Uint8Array(4_000_001)], 'cv.pdf', { type: 'application/pdf' }));
    const res = await POST(new Request('http://localhost/api/direct', { method: 'POST', headers: ownerHeaders, body: form }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Потрібен PDF до 4 MB');
  });

  it('returns 503 when Supabase env is missing', async () => {
    vi.mocked(db.snapshot).mockRejectedValue(new db.DirectDbMissing('no env'));
    const res = await GET(new Request('http://localhost/api/direct', { headers: ownerHeaders }));
    expect(res.status).toBe(503);
  });

  it('allows worker claim with bearer and refuses it for the owner (403)', async () => {
    vi.mocked(monitor.claim).mockResolvedValue(null);
    const ok = await POST(post({ action: 'claim' }, { authorization: 'Bearer worker-token' }));
    expect(ok.status).toBe(200);
    expect(monitor.claim).toHaveBeenCalledTimes(1);
    const denied = await POST(post({ action: 'claim' }, ownerHeaders));
    expect(denied.status).toBe(403);
  });

  it('startups_refresh dispatches the workflow and marks running', async () => {
    vi.mocked(db.getSettings).mockResolvedValue({ startupsRefresh: undefined } as never);
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await POST(post({ action: 'startups_refresh' }, ownerHeaders));
    expect(res.status).toBe(200);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.github.com/repos/KhomenkoSerhii/Job-Search/actions/workflows/startups-refresh.yml/dispatches');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer gh-token');
    expect(JSON.parse(init.body)).toEqual({ ref: 'main' });
    expect(db.setStartupsRefresh).toHaveBeenCalledWith(expect.objectContaining({ status: 'running' }));
  });

  it('starting or resuming a full scan starts the GitHub scan for that lane; pausing does not', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    expect((await POST(post({ action: 'full_start', lane: 'startups' }, ownerHeaders))).status).toBe(200);
    expect(monitor.fullScanAction).toHaveBeenCalledWith('start', 'startups');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.github.com/repos/KhomenkoSerhii/Job-Search/actions/workflows/direct-scan.yml/dispatches');
    expect(JSON.parse(init.body)).toEqual({ ref: 'main', inputs: { lanes: 'startups' } });
    await POST(post({ action: 'full_resume' }, ownerHeaders));
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).inputs).toEqual({ lanes: 'main' });
    await POST(post({ action: 'full_pause' }, ownerHeaders));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('a full scan still starts when GitHub refuses, and the owner is told it will wait for the schedule', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
    const res = await POST(post({ action: 'full_start' }, ownerHeaders));
    expect(monitor.fullScanAction).toHaveBeenCalledWith('start', 'main');
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/Обхід позначено.*наступним запуском/);
  });

  it('delete_application calls the db for the owner, 400 without id, 401 logged out', async () => {
    const ok = await POST(post({ action: 'delete_application', id: 'a1' }, ownerHeaders));
    expect(ok.status).toBe(200);
    expect(db.deleteApplication).toHaveBeenCalledWith('a1');
    const bad = await POST(post({ action: 'delete_application' }, ownerHeaders));
    expect(bad.status).toBe(400);
    const out = await POST(post({ action: 'delete_application', id: 'a1' }));
    expect(out.status).toBe(401);
    expect(db.deleteApplication).toHaveBeenCalledTimes(1);
  });

  it('refuses a second startups refresh while one is running', async () => {
    vi.mocked(db.getSettings).mockResolvedValue({
      startupsRefresh: { status: 'running', startedAt: new Date().toISOString() },
    } as never);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = await POST(post({ action: 'startups_refresh' }, ownerHeaders));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Оновлення списку стартапів уже триває');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('/api/direct/tick', () => {
  it('a manual tick scans here and never starts GitHub (the cron starts GitHub itself)', async () => {
    vi.mocked(monitor.tick).mockResolvedValue([]);
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await tickRoute.POST(new Request('http://localhost/api/direct/tick', { method: 'POST', headers: { authorization: 'Bearer cron-secret' }, body: '{"lane":"main"}' }));
    expect(res.status).toBe(200);
    expect(monitor.tick).toHaveBeenCalledWith({ source: 'cron', fullScans: false, lanes: ['main'] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('tick requires cron secret or owner', async () => {
    vi.mocked(monitor.tick).mockResolvedValue([]);
    const no = await tickRoute.POST(new Request('http://localhost/api/direct/tick', { method: 'POST' }));
    expect(no.status).toBe(401);
    const yes = await tickRoute.POST(
      new Request('http://localhost/api/direct/tick', { method: 'POST', headers: { authorization: 'Bearer cron-secret' } }),
    );
    expect(yes.status).toBe(200);
    expect(await yes.json()).toEqual({ lanes: [] });
    expect(monitor.tick).toHaveBeenLastCalledWith({ source: 'cron', fullScans: false });
  });

  it('the owner pump and the cron can ask for one lane', async () => {
    vi.mocked(monitor.tick).mockResolvedValue([]);
    const mk = (headers: Record<string, string>) =>
      new Request('http://localhost/api/direct/tick', { method: 'POST', headers, body: JSON.stringify({ lane: 'startups' }) });
    await tickRoute.POST(mk(ownerHeaders));
    expect(monitor.tick).toHaveBeenLastCalledWith({ source: 'owner', fullScans: false, lanes: ['startups'] });
    await tickRoute.POST(mk({ authorization: 'Bearer cron-secret' }));
    expect(monitor.tick).toHaveBeenLastCalledWith({ source: 'cron', fullScans: false, lanes: ['startups'] });
  });
});

describe('/api/direct/login', () => {
  it('login sets an httpOnly cookie on the right secret and 401 otherwise', async () => {
    const mk = (secret: string) =>
      new Request('http://localhost/api/direct/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ secret }),
      });
    const ok = await loginRoute.POST(mk(SECRET));
    expect(ok.status).toBe(200);
    const cookie = ok.headers.get('set-cookie') ?? '';
    expect(cookie).toContain(`${OWNER_COOKIE}=${ownerToken(SECRET)}`);
    expect(cookie.toLowerCase()).toContain('httponly');
    expect(cookie).toMatch(/Path=\/(;|,|$)/);
    // The cookie from before the whole app was locked is removed.
    expect(cookie).toMatch(new RegExp(`${OWNER_COOKIE}=; Path=/api/direct; Max-Age=0`));
    const bad = await loginRoute.POST(mk('wrong'));
    expect(bad.status).toBe(401);
    expect(bad.headers.get('set-cookie')).toBeNull();
  });
});

describe('/api/direct/stats', () => {
  const get = (query = '', headers: Record<string, string> = ownerHeaders) => statsRoute.GET(new Request(`http://localhost/api/direct/stats${query}`, { headers }));
  const report = { now: { sources: {}, jobs: {}, today: {} }, days: [], ticks: [] };
  const run = (minute: number, seconds: number, status = 'completed') => ({
    created_at: `2026-12-15T10:${minute}:00Z`, run_started_at: `2026-12-15T10:${minute}:05Z`,
    updated_at: new Date(Date.parse(`2026-12-15T10:${minute}:05Z`) + seconds * 1000).toISOString(), status, conclusion: status === 'completed' ? 'success' : null,
  });
  const github = (pages: { all?: unknown; failed?: unknown; status?: number } = {}) => vi.fn(async (url: string) => {
    if (pages.status) return new Response('{}', { status: pages.status });
    return Response.json(String(url).includes('status=failure') ? pages.failed ?? { total_count: 0, workflow_runs: [] } : pages.all);
  });

  it('gives the owner the counters and the history, days clamped to 1–366', async () => {
    vi.stubGlobal('fetch', github({ all: { total_count: 0, workflow_runs: [] } }));
    vi.mocked(db.statsReport).mockResolvedValue(report as never);
    const res = await get();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ...report, runs: { total: 0, failed: 0, avgSeconds: null, last: null } });
    expect(db.statsReport).toHaveBeenLastCalledWith(90);
    await get('?days=7');
    expect(db.statsReport).toHaveBeenLastCalledWith(7);
    await get('?days=5000');
    expect(db.statsReport).toHaveBeenLastCalledWith(366);
    await get('?days=abc');
    expect(db.statsReport).toHaveBeenLastCalledWith(90);
  });

  it('adds the scan runs of the last day from GitHub', async () => {
    const fetchMock = github({ all: { total_count: 3, workflow_runs: [run(40, 0, 'in_progress'), run(30, 100), run(20, 200)] }, failed: { total_count: 1, workflow_runs: [] } });
    vi.stubGlobal('fetch', fetchMock);
    vi.mocked(db.statsReport).mockResolvedValue(report as never);
    const body = await (await get()).json();
    expect(body.runs).toEqual({ total: 3, failed: 1, avgSeconds: 150, last: { at: '2026-12-15T10:40:00Z', status: 'in_progress', conclusion: null } });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/^https:\/\/api\.github\.com\/repos\/KhomenkoSerhii\/Job-Search\/actions\/workflows\/direct-scan\.yml\/runs\?created=%3E\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ&per_page=100$/);
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer gh-token');
  });

  it('still answers when GitHub does not, with the reason', async () => {
    vi.stubGlobal('fetch', github({ status: 403 }));
    vi.mocked(db.statsReport).mockResolvedValue(report as never);
    const res = await get();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ...report, runs: null, runsError: 'GitHub: HTTP 403' });
  });

  it('refuses anyone but the owner, and says when there is no database', async () => {
    vi.stubGlobal('fetch', github({ all: { total_count: 0, workflow_runs: [] } }));
    expect((await get('', {})).status).toBe(401);
    vi.mocked(db.statsReport).mockRejectedValue(new db.DirectDbMissing('no db'));
    expect((await get()).status).toBe(503);
  });
});
