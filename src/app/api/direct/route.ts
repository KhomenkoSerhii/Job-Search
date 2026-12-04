import { NextResponse } from 'next/server';
import { HttpError, isOwner, isWorker, requireOwner } from '@/lib/direct/auth';
import * as db from '@/lib/direct/db';
import { claim, fullScanAction, scanSource, tick } from '@/lib/direct/monitor';
import { refreshStatus } from '@/lib/direct/startups-refresh';
import type { ApplicationStatus } from '@/lib/direct/types';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

function json(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: NO_STORE });
}

// Maps thrown errors to HTTP responses; every response is uncacheable.
async function handle(fn: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    if (e instanceof db.DirectDbMissing) return json({ error: e.message }, 503);
    return json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
}

export function GET(request: Request): Promise<NextResponse> {
  return handle(async () => {
    const params = new URL(request.url).searchParams;
    const action = params.get('action');
    if (action === 'resume') {
      if (!isWorker(request) && !isOwner(request)) throw new HttpError(401, 'Потрібен вхід');
      return json({ url: await db.resumeSignedUrl(60) });
    }
    requireOwner(request);
    if (action === 'version') return json(await db.version());
    if (action === 'job') {
      const job = await db.getJob(params.get('id') ?? '');
      if (!job) throw new HttpError(404, 'Вакансію не знайдено');
      return json(job);
    }
    return json(await db.snapshot());
  });
}

/** Starts a workflow in the repository's GitHub Actions (token: GITHUB_DISPATCH_TOKEN). */
async function dispatchWorkflow(file: string, inputs?: Record<string, string>): Promise<void> {
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) throw new Error('GitHub Actions не налаштовані: задай GITHUB_DISPATCH_TOKEN');
  const repo = process.env.GITHUB_REPO || 'KhomenkoSerhii/Job-Search';
  const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/${file}/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: JSON.stringify({ ref: 'main', ...(inputs ? { inputs } : {}) }),
  });
  if (res.status !== 204) throw new Error(`GitHub не запустив ${file}: HTTP ${res.status}`);
}

async function dispatchStartupsRefresh(): Promise<void> {
  const current = (await db.getSettings()).startupsRefresh;
  if (refreshStatus(current ?? undefined) === 'running') throw new Error('Оновлення списку стартапів уже триває');
  await dispatchWorkflow('startups-refresh.yml');
  await db.setStartupsRefresh({ status: 'running', startedAt: new Date().toISOString() });
}

async function uploadResume(request: Request): Promise<NextResponse> {
  const form = await request.formData();
  const file = form.get('resume');
  if (!(file instanceof File) || file.size > 4_000_000) throw new Error('Потрібен PDF до 4 MB');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (Buffer.from(bytes.subarray(0, 5)).toString() !== '%PDF-') throw new Error('Файл має бути PDF');
  await db.uploadResume(file.name.replace(/[\r\n]/g, '').slice(0, 150), bytes);
  return json({ ok: true });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Body = Record<string, any>;

async function ownerAction(body: Body): Promise<NextResponse> {
  switch (body.action) {
    case 'scan':
      // Manual scans run under maxDuration 60, so use a shorter budget than the cron tick. Only the
      // main lane: startups are scanned in GitHub Actions every 20 min.
      return json({ lanes: await tick({ force: true, budgetMs: 30000, source: 'owner', lanes: ['main'], fullScans: false }) });
    case 'scan_source':
      if (typeof body.id !== 'string') throw new Error('Невалідне джерело');
      await scanSource(body.id);
      break;
    case 'full_start':
    case 'full_pause':
    case 'full_resume': {
      const action = body.action === 'full_start' ? 'start' : body.action === 'full_pause' ? 'pause' : 'resume';
      const lane = body.lane === 'startups' ? 'startups' : 'main';
      await fullScanAction(action, lane);
      // The scan itself runs in GitHub Actions; the scheduled run picks it up too, this only starts it sooner.
      if (action !== 'pause') {
        await dispatchWorkflow('direct-scan.yml', { lanes: lane }).catch((e: unknown) => {
          throw new Error(`Обхід позначено, але GitHub не запустився (${e instanceof Error ? e.message : String(e)}). Він почнеться з наступним запуском за розкладом, до 20 хв.`);
        });
      }
      break;
    }
    case 'settings': {
      const patch: Record<string, unknown> = {};
      for (const key of ['monitoring', 'autoApply'] as const) {
        if (typeof body[key] === 'boolean') patch[key] = body[key];
      }
      if (Number.isInteger(body.intervalMinutes) && body.intervalMinutes >= 10 && body.intervalMinutes <= 1440) {
        patch.intervalMinutes = body.intervalMinutes;
      }
      if (Number.isInteger(body.dailyLimit) && body.dailyLimit >= 1 && body.dailyLimit <= 100) {
        patch.dailyLimit = body.dailyLimit;
      }
      await db.updateSettings(patch);
      break;
    }
    case 'viewed':
      if (typeof body.viewed !== 'boolean') throw new Error('Невалідна позначка');
      if (typeof body.jobId !== 'string') throw new Error('Вакансію не знайдено');
      await db.setViewed(body.jobId, body.viewed);
      break;
    case 'candidate': {
      const patch: Record<string, string> = {};
      for (const k of ['name', 'email', 'phone', 'linkedin', 'github', 'location'] as const) {
        if (typeof body[k] === 'string') patch[k] = body[k].trim().slice(0, 300);
      }
      await db.updateCandidate(patch);
      break;
    }
    case 'source':
      if (typeof body.id !== 'string') throw new Error('Джерело не знайдено');
      if (typeof body.enabled === 'boolean') await db.setSourceEnabled(body.id, body.enabled);
      break;
    case 'prepare':
    case 'apply':
      if (typeof body.jobId !== 'string') throw new Error('Вакансію не знайдено');
      await db.prepareApplication(body.jobId, body.action === 'apply');
      break;
    case 'cancel':
      if (typeof body.id !== 'string') throw new Error('Неможливо скасувати на цьому етапі');
      await db.cancelApplication(body.id);
      break;
    case 'delete_application':
      if (typeof body.id !== 'string') throw new Error('Заявку не знайдено');
      await db.deleteApplication(body.id);
      break;
    case 'answers': {
      if (typeof body.id !== 'string') throw new Error('Заявка не очікує відповіді');
      if (typeof body.answers !== 'object' || body.answers === null) throw new Error('Невалідні відповіді');
      const answers: Record<string, string> = {};
      for (const [k, v] of Object.entries(body.answers)) {
        if (typeof v === 'string' && k.length <= 300 && !['__proto__', 'constructor', 'prototype'].includes(k)) {
          answers[k] = v.slice(0, 3000);
        }
      }
      await db.saveAnswers(body.id, answers);
      break;
    }
    case 'startups_refresh':
      await dispatchStartupsRefresh();
      break;
    default:
      throw new Error('Невідома дія');
  }
  return json({ ok: true });
}

export function POST(request: Request): Promise<NextResponse> {
  return handle(async () => {
    if (Number(request.headers.get('content-length')) > 4_500_000) throw new Error('Запит завеликий');
    if (request.headers.get('content-type')?.startsWith('multipart/form-data')) {
      requireOwner(request);
      return uploadResume(request);
    }
    const body: Body = await request.json();
    if (body.action === 'claim' || body.action === 'result') {
      if (!isWorker(request)) throw new HttpError(403, 'Лише worker');
      if (body.action === 'claim') return NextResponse.json(await claim(), { headers: NO_STORE });
      if (typeof body.id !== 'string') throw new Error('Невалідна заявка');
      const fields = Array.isArray(body.fields)
        ? body.fields.filter((x: unknown) => typeof x === 'string').slice(0, 30)
        : undefined;
      const proof = typeof body.proof === 'string' ? body.proof.slice(0, 500) : undefined;
      await db.applyWorkerResult(
        body.id,
        body.status as ApplicationStatus,
        String(body.message || '').slice(0, 1000),
        fields,
        proof,
      );
      return json({ ok: true });
    }
    requireOwner(request);
    return ownerAction(body);
  });
}
