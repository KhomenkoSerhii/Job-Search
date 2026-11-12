// Local auto-apply worker. Claims queued applications from the deployed app
// (Vercel + Supabase), drives a local browser, and reports results back.
// Env: DIRECT_APP_URL (https://<prod>), DIRECT_WORKER_TOKEN.
import { writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { withBrowser } from './direct/browser.mjs';
import { applyInPage } from './direct/apply.mjs';

const base = process.env.DIRECT_APP_URL;
const token = process.env.DIRECT_WORKER_TOKEN;
if (!base || !token) throw new Error('Set DIRECT_APP_URL and DIRECT_WORKER_TOKEN');

let stopping = false;
process.on('SIGTERM', () => { stopping = true; });
process.on('SIGINT', () => { stopping = true; });

async function api(body) {
  const r = await fetch(`${base}/api/direct`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(240000),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
  return data;
}

async function downloadResume(path) {
  const r = await fetch(`${base}/api/direct?action=resume`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(30000),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
  if (!data.url) throw new Error('Не вдалося отримати CV: немає посилання');
  const file = await fetch(data.url, { signal: AbortSignal.timeout(60000) });
  if (!file.ok) throw new Error(`Не вдалося завантажити CV: HTTP ${file.status}`);
  await writeFile(path, Buffer.from(await file.arrayBuffer()), { mode: 0o600 });
}

async function sleep(seconds) {
  for (let i = 0; i < seconds && !stopping; i++) await new Promise((r) => setTimeout(r, 1000));
}

async function runTask(task) {
  const resumePath = join(tmpdir(), `direct-resume-${process.pid}.pdf`);
  let reported = false;
  try {
    await downloadResume(resumePath);
    await withBrowser(async (context) => {
      const page = await context.newPage();
      await applyInPage(page, task, {
        resumePath,
        report: (status, message, fields = [], proof = '') => {
          reported = true;
          return api({ action: 'result', id: task.application.id, status, message, fields, proof });
        },
      });
    });
  } catch (e) {
    // Failed before applyInPage reported anything: release the application instead of leaving it processing.
    if (!reported) {
      try {
        await api({
          action: 'result',
          id: task.application.id,
          status: 'needs_input',
          message: String(e.message || e).slice(0, 500),
          fields: [],
          proof: '',
        });
      } catch (e2) {
        console.error(new Date().toISOString(), `result failed: ${e2.message}`);
      }
    }
    throw e;
  } finally {
    await rm(resumePath, { force: true });
  }
}

while (!stopping) {
  let delaySeconds = 10;
  try {
    let task;
    try {
      task = await api({ action: 'claim' });
    } catch (e) {
      console.error(new Date().toISOString(), `claim failed: ${e.message}`);
      delaySeconds = 30;
    }
    if (task) await runTask(task);
    else delaySeconds = 30;
  } catch (e) {
    console.error(new Date().toISOString(), e.message);
  }
  if (process.argv.includes('--once')) break;
  await sleep(delaySeconds);
}
