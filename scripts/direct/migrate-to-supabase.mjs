// Moves local Direct data (.direct/state.json, .direct/resume.pdf) into Supabase.
//   node scripts/direct/migrate-to-supabase.mjs [--dry-run]
// Idempotent: every table is upserted by primary key. --dry-run builds all rows,
// prints counts only and never loads db.ts or touches the network.
// Without .direct/state.json the initial state is built from research/ catalogs.
import { readFile, access } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPANY_PACKS } from '../../src/lib/catalog.ts';
import { jobFlags } from '../../src/lib/direct/flags.ts';
import { idFor, canonical, atsUrl } from '../../src/lib/direct/ids.ts';
import { dedupeSources, douSlugsById } from '../../src/lib/direct/catalog-sources.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const dataDir = join(root, '.direct');
const dryRun = process.argv.includes('--dry-run');
const BATCH = 500;

// Same rule as douSlug() in src/lib/direct/dou.ts (that module is not loadable under plain Node).
const douSlug = (douUrl) => /jobs\.dou\.ua\/companies\/([\w-]+)/.exec(douUrl)?.[1] ?? '';
const exists = (file) => access(file).then(() => true, () => false);
const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));

async function readCatalog() {
  return readJson(join(root, 'research/ua-companies/companies.json'));
}

// Copied from the old store.ts initial() so a fresh install can still be seeded.
async function initialState() {
  const catalog = await readCatalog();
  const sources = [];
  const listed = catalog.filter((c) => c.website_status === 'listed_on_source_not_live_verified');
  for (const c of listed) {
    const url = c.career_url || c.website;
    sources.push({ id: idFor(canonical(url)), name: c.name, url, enabled: true, status: 'pending', known: {}, dou: douSlug(c.dou_url || '') });
  }
  const named = { ajax: 'Ajax Systems', nix: 'N-iX', 'people-ai': 'People.ai', devpro: 'Dev-Pro', verygoodsecurity: 'Very Good Security' };
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const ats of COMPANY_PACKS.filter((p) => ['uaProduct', 'uaServices'].includes(p.id)).flatMap((p) => p.lines)) {
    const slug = ats.split(':')[1];
    const name = named[slug] || slug;
    const existing = sources.find((s) => norm(s.name) === norm(name));
    const url = atsUrl(ats);
    if (existing) existing.ats = ats;
    else sources.push({ id: idFor(url), name, url, ats, enabled: true, status: 'pending', known: {} });
  }
  const priority = new Map(catalog.map((c) => [c.name, c.directory_vacancy_count || 0]));
  sources.sort(
    (a, b) =>
      Number(!!b.ats) - Number(!!a.ats) ||
      Number(b.name === 'Flamingo') - Number(a.name === 'Flamingo') ||
      (priority.get(b.name) || 0) - (priority.get(a.name) || 0),
  );

  const startups = [];
  const startupsFile = join(root, 'research/startups/startups.json');
  if (await exists(startupsFile)) {
    const list = await readJson(startupsFile);
    for (const x of Array.isArray(list) ? list : []) {
      if (typeof x?.name !== 'string' || typeof x?.ats !== 'string' || !/^(lever|ashby|greenhouse|workable|smartrecruiters):[^:\s/]+$/.test(x.ats)) continue;
      const url = atsUrl(x.ats);
      startups.push({ id: idFor(canonical(url)), name: x.name, url, ats: x.ats, enabled: true, status: 'pending', known: {}, group: 'startups' });
    }
  }
  return {
    version: 1,
    sources: dedupeSources([...sources, ...startups]),
    jobs: [],
    applications: [],
    totalCatalog: catalog.length,
    settings: { monitoring: true, autoApply: false, intervalMinutes: 30, dailyLimit: 10 },
    candidate: { name: '', email: '', phone: '', linkedin: '', github: '', location: '', resumeName: '' },
  };
}

async function backfillDou(sources) {
  const catalog = await readCatalog();
  const slugs = douSlugsById(
    catalog
      .filter((x) => x.website_status === 'listed_on_source_not_live_verified')
      .map((c) => ({ id: idFor(canonical(c.career_url || c.website)), dou: douSlug(c.dou_url || '') })),
  );
  for (const s of sources) {
    if (s.dou === undefined || s.dou === null) s.dou = slugs.get(s.id) ?? '';
  }
}

/** Per-source full-scan marker for one lane; null when the lane has no unfinished scan. */
function scanMarkers(scan) {
  const markers = new Map();
  if (!scan || scan.status === 'completed') return markers;
  const completed = scan.completed || {};
  for (const id of scan.sourceIds || []) markers.set(id, completed[id] ?? 'pending');
  return markers;
}

function laneMeta(scan) {
  if (!scan) return null;
  const meta = { ...scan };
  delete meta.sourceIds;
  delete meta.completed;
  return meta;
}

async function build() {
  const statePath = join(dataDir, 'state.json');
  const hasState = await exists(statePath);
  const state = hasState ? await readJson(statePath) : await initialState();
  await backfillDou(state.sources);

  const markers = {
    main: scanMarkers(state.fullScan),
    startups: scanMarkers(state.startupsScan?.fullScan),
  };
  const sources = [];
  const seen = new Set();
  for (const s of state.sources) {
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    const lane = s.group === 'startups' ? 'startups' : 'main';
    sources.push({
      id: s.id,
      name: s.name,
      url: s.url,
      ats: s.ats ?? null,
      enabled: s.enabled !== false,
      status: s.status ?? 'pending',
      grp: s.group === 'startups' ? 'startups' : null,
      dou: s.dou ?? '',
      last_checked: s.lastChecked ?? null,
      next_check: s.nextCheck ?? null,
      error: s.error ?? null,
      count: s.count ?? null,
      baseline: !!s.baseline,
      known: s.known ?? {},
      full_scan: markers[lane].get(s.id) ?? null,
    });
  }

  const jobs = [];
  const jobIds = new Set();
  let skippedJobs = 0;
  for (const j of state.jobs) {
    if (!seen.has(j.sourceId) || jobIds.has(j.id)) {
      skippedJobs++;
      continue;
    }
    jobIds.add(j.id);
    jobs.push({
      id: j.id,
      source_id: j.sourceId,
      company: j.company,
      title: j.title,
      url: j.url,
      apply_url: j.applyUrl ?? '',
      description: j.description ?? '',
      locations: j.locations ?? [],
      remote: j.remote ?? 'unknown',
      published: j.published ?? null,
      first_seen: j.firstSeen,
      last_seen: j.lastSeen,
      updated_at: j.updatedAt,
      is_new: !!j.isNew,
      closed: !!j.closed,
      viewed: !!j.viewed,
      match: j.match,
      match_kind: j.match.kind,
      flags: jobFlags(j),
    });
  }

  const applications = [];
  let skippedApps = 0;
  for (const a of state.applications) {
    if (!jobIds.has(a.jobId)) {
      skippedApps++;
      continue;
    }
    applications.push({
      id: a.id,
      job_id: a.jobId,
      dispatch: a.dispatch !== false,
      status: a.status,
      created_at: a.createdAt,
      updated_at: a.updatedAt,
      message: a.message ?? '',
      fields: a.fields ?? null,
      answers: a.answers ?? {},
      proof: a.proof ?? null,
    });
  }

  const settingsIn = { monitoring: true, autoApply: false, intervalMinutes: 30, dailyLimit: 10, ...state.settings };
  const oldInterval = settingsIn.intervalMinutes;
  let intervalNote = '';
  if (!(oldInterval > 10)) {
    settingsIn.intervalMinutes = 30;
    intervalNote = `intervalMinutes ${oldInterval} -> 30 (дозволено 10..1440, 10 було старим дефолтом)`;
  }
  const { resumeName, ...candidate } = state.candidate ?? {};
  const settings = {
    id: 1,
    settings: settingsIn,
    candidate,
    resume_name: resumeName ?? '',
    last_scan: state.lastScan ?? null,
    startups_refresh: state.startupsRefresh ?? null,
    total_catalog: state.totalCatalog ?? 0,
  };

  const lanes = [
    { lane: 'main', full_scan: laneMeta(state.fullScan) },
    { lane: 'startups', full_scan: laneMeta(state.startupsScan?.fullScan) },
  ];
  const resumePath = join(dataDir, 'resume.pdf');
  const resume = (await exists(resumePath)) ? resumePath : null;
  return { hasState, sources, jobs, applications, settings, lanes, intervalNote, resume, resumeName: settings.resume_name, skippedJobs, skippedApps };
}

async function upsert(db, table, rows, onConflict) {
  for (let i = 0; i < rows.length; i += BATCH) {
    const { error } = await db.from(table).upsert(rows.slice(i, i + BATCH), { onConflict });
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

const data = await build();
const scanCounts = { pending: 0, ok: 0, error: 0, skipped: 0 };
for (const s of data.sources) if (s.full_scan) scanCounts[s.full_scan]++;

const summary = [
  `джерело даних: ${data.hasState ? '.direct/state.json' : 'початковий каталог (state.json немає)'}`,
  `direct_sources: ${data.sources.length}`,
  `  full_scan pending/ok/error/skipped: ${scanCounts.pending}/${scanCounts.ok}/${scanCounts.error}/${scanCounts.skipped}`,
  `direct_jobs: ${data.jobs.length} (пропущено без відомого джерела: ${data.skippedJobs})`,
  `direct_applications: ${data.applications.length} (пропущено без вакансії: ${data.skippedApps})`,
  `direct_settings: 1`,
  `direct_lanes: ${data.lanes.length}`,
  `intervalMinutes: ${data.intervalNote || 'без змін'}`,
  `резюме: ${data.resume ? 'є, буде завантажено' : 'немає'}`,
];

if (dryRun) {
  console.log('[dry-run] у Supabase нічого не записано');
  console.log(summary.join('\n'));
  process.exit(0);
}

const { client, uploadResume } = await import('../../src/lib/direct/db.ts');
const db = client();
await upsert(db, 'direct_sources', data.sources, 'id');
await upsert(db, 'direct_jobs', data.jobs, 'id');
await upsert(db, 'direct_applications', data.applications, 'id');
await upsert(db, 'direct_settings', [data.settings], 'id');
await upsert(db, 'direct_lanes', data.lanes, 'lane');
if (data.resume) await uploadResume(data.resumeName || 'resume.pdf', await readFile(data.resume));
console.log(summary.join('\n'));
if (data.intervalNote) console.log(`Примітка: ${data.intervalNote}`);
console.log('Міграцію завершено.');
