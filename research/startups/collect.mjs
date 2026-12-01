#!/usr/bin/env node
// Collects startups that are hiring and whose jobs are readable through a public ATS API.
// Sources: Y Combinator hiring list (yc-oss community API), Hacker News "Who is hiring?" threads and the
// remoteintech/remote-jobs list of remote-first companies.
// Usage: node research/startups/collect.mjs   (writes research/startups/startups.json next to this file)
//        node research/startups/collect.mjs --supabase   (also upserts into Supabase; needs SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)

import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "startups.json");
const UA = "Mozilla/5.0 (JobSearch startup collector)";
const CONCURRENCY = 6;
const REQ_TIMEOUT_MS = 10_000;
const LIST_TIMEOUT_MS = 30_000;
const YC_BUDGET_MS = 22 * 60 * 1000; // stop starting new YC companies after this
const REMOTE_BUDGET_MS = 10 * 60 * 1000; // stop starting new remote-first companies after this
const TOTAL_BUDGET_MS = 34 * 60 * 1000; // the GitHub Actions job times out at 40 min
const HN_MONTHS = 6;

const YC_URL = "https://yc-oss.github.io/api/companies/hiring.json";
const HN_SEARCH =
  "https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&query=hiring&hitsPerPage=100";
const HN_ITEM = (id) => `https://hn.algolia.com/api/v1/items/${id}`;
const REMOTE_TREE = "https://api.github.com/repos/remoteintech/remote-jobs/git/trees/HEAD?recursive=1";
const REMOTE_RAW = (path) => `https://raw.githubusercontent.com/remoteintech/remote-jobs/HEAD/${path}`;
// Regions a candidate in Ukraine can be hired from; profiles without a region are kept too.
const REMOTE_REGIONS = new Set(["worldwide", "europe", "americas-europe", "emea"]);

const RELEVANT =
  /front.?end|full.?stack|react|typescript|next\.?js|product engineer|software engineer|web (developer|engineer)|ui engineer/i;
const PROVIDERS = ["ashby", "lever", "greenhouse", "workable"];
const ENDPOINTS = {
  ashby: (s) => `https://api.ashbyhq.com/posting-api/job-board/${s}`,
  lever: (s) => `https://api.lever.co/v0/postings/${s}?mode=json`,
  greenhouse: (s) => `https://boards-api.greenhouse.io/v1/boards/${s}/jobs`,
  workable: (s) => `https://apply.workable.com/api/v1/widget/accounts/${s}`,
};
const ATS_URL_RE =
  /(jobs\.ashbyhq\.com|jobs\.lever\.co|boards\.greenhouse\.io|job-boards\.greenhouse\.io|apply\.workable\.com)\/([A-Za-z0-9._-]+)/gi;
const DOMAIN_TO_PROVIDER = {
  "jobs.ashbyhq.com": "ashby",
  "jobs.lever.co": "lever",
  "boards.greenhouse.io": "greenhouse",
  "job-boards.greenhouse.io": "greenhouse",
  "apply.workable.com": "workable",
};
const RESERVED_SLUGS = new Set(["embed", "js", "api", "v0", "v1", "jobs", "postings", "widget"]);

const startedAt = Date.now();
const toSupabase = process.argv.includes("--supabase");
let requestCount = 0;

// ---------- helpers ----------

async function http(url, { text = false, timeout = REQ_TIMEOUT_MS } = {}) {
  requestCount++;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: text ? "text/html,*/*;q=0.8" : "application/json" },
      signal: AbortSignal.timeout(timeout),
      redirect: "follow",
    });
    if (!res.ok) return null;
    return text ? await res.text() : await res.json();
  } catch {
    return null; // timeouts, DNS errors, bad JSON: skip
  }
}

const NAMED_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decodeEntities(s) {
  return s.replace(/&(#[xX][0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, e) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return NAMED_ENTITIES[e.toLowerCase()] ?? m;
  });
}

// Company name = first segment of the HN comment before " | " (HTML stripped).
function hnCompanyName(html) {
  const firstLine = decodeEntities(html.replace(/<p>/gi, "\n").replace(/<[^>]+>/g, " ")).split("\n")[0];
  return firstLine.split(" | ")[0].replace(/\s+/g, " ").trim().slice(0, 80);
}

function guessSlugs(company) {
  const name = company.name ?? "";
  const candidates = [
    company.slug?.toLowerCase(),
    name.toLowerCase().replace(/[^a-z0-9]/g, ""),
    name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""),
  ];
  return [...new Set(candidates.filter((s) => s && s.length >= 2 && !RESERVED_SLUGS.has(s)))];
}

const titleOf = (job) => String(job.title ?? job.text ?? "");

// probe: returns {ats, jobs, relevantJobs} on a valid hit, else null. Cached per provider+slug.
const probeCache = new Map();
function probe(provider, slug) {
  const key = `${provider}:${slug.toLowerCase()}`;
  if (!probeCache.has(key)) probeCache.set(key, doProbe(provider, slug));
  return probeCache.get(key);
}
async function doProbe(provider, slug) {
  const body = await http(ENDPOINTS[provider](encodeURIComponent(slug)));
  const jobs = Array.isArray(body) ? body : body?.jobs;
  if (!Array.isArray(jobs) || jobs.length < 1) return null;
  return {
    ats: `${provider}:${slug}`,
    jobs: jobs.length,
    relevantJobs: jobs.filter((j) => RELEVANT.test(titleOf(j))).length,
  };
}

async function fetchHomepage(url) {
  const html = await http(url.startsWith("http") ? url : `https://${url}`, { text: true });
  return typeof html === "string" ? html : "";
}

// Resolve one company: ATS links in the given text and pages first, then guessed slugs. Stop at first hit.
async function resolveCompany(company, { pages = [], text = "" } = {}) {
  const attempts = [];
  const linksIn = (html) => {
    for (const m of html.matchAll(ATS_URL_RE)) attempts.push([DOMAIN_TO_PROVIDER[m[1].toLowerCase()], m[2]]);
  };
  linksIn(text);
  for (const page of pages.filter(Boolean)) linksIn(await fetchHomepage(page));
  for (const slug of guessSlugs(company)) {
    for (const provider of PROVIDERS) attempts.push([provider, slug]);
  }

  const tried = new Set();
  for (const [provider, slug] of attempts) {
    if (!provider || !slug) continue;
    const key = `${provider}:${slug.toLowerCase()}`;
    if (tried.has(key)) continue;
    tried.add(key);
    const hit = await probe(provider, slug);
    if (hit) return hit;
  }
  return null;
}

const resolveYC = (company) => resolveCompany(company, { pages: [company.website] });

// Simple pool: runs fn over items with at most CONCURRENCY in flight.
async function pool(items, fn) {
  let next = 0;
  const workers = Array.from({ length: CONCURRENCY }, async () => {
    while (next < items.length) {
      const item = items[next++];
      await fn(item);
    }
  });
  await Promise.all(workers);
}

// ---------- main ----------

const results = new Map(); // lowercased ats -> entry
const counts = {
  ycTotal: 0, ycChecked: 0, ycHits: 0, hnThreads: 0, hnComments: 0, hnCandidates: 0, hnHits: 0,
  remoteTotal: 0, remoteInRegion: 0, remoteChecked: 0, remoteHits: 0,
};

function upsert(hit, { name, website = "", source, ycBatch = "" }) {
  const key = hit.ats.toLowerCase();
  let entry = results.get(key);
  if (!entry) {
    entry = {
      name,
      ats: hit.ats,
      website,
      sources: [],
      ycBatch,
      jobs: hit.jobs,
      relevantJobs: hit.relevantJobs,
      checkedAt: new Date().toISOString(),
    };
    results.set(key, entry);
  }
  if (!entry.sources.includes(source)) entry.sources.push(source);
  if (!entry.website && website) entry.website = website;
  return entry;
}

function log(msg) {
  console.log(`[${((Date.now() - startedAt) / 1000).toFixed(0)}s] ${msg}`);
}

async function collectYC() {
  const list = await http(YC_URL, { timeout: LIST_TIMEOUT_MS });
  if (!Array.isArray(list)) throw new Error(`YC hiring list unavailable: ${YC_URL}`);

  // Dedupe by slug, then prioritise batches from 2021 onward (newest first) so a time cut-off loses old batches first.
  const seen = new Set();
  const companies = list.filter((c) => {
    if (!c?.name || seen.has(c.slug)) return false;
    seen.add(c.slug);
    return true;
  });
  const yearOf = (batch) => {
    const m = /(\d{4})/.exec(batch ?? "");
    return m ? Number(m[1]) : 0;
  };
  companies.sort((a, b) => {
    const recentA = yearOf(a.batch) >= 2021 ? 1 : 0;
    const recentB = yearOf(b.batch) >= 2021 ? 1 : 0;
    return recentB - recentA || yearOf(b.batch) - yearOf(a.batch);
  });
  counts.ycTotal = companies.length;
  log(`YC hiring list: ${companies.length} companies`);

  let index = 0;
  const workers = Array.from({ length: CONCURRENCY }, async () => {
    while (index < companies.length) {
      if (Date.now() - startedAt > YC_BUDGET_MS) return;
      const company = companies[index++];
      const hit = await resolveYC(company);
      counts.ycChecked++;
      if (hit) {
        counts.ycHits++;
        if (hit.relevantJobs >= 1) {
          upsert(hit, {
            name: company.name,
            website: company.website ?? "",
            source: "yc",
            ycBatch: company.batch && company.batch !== "Unspecified" ? company.batch : "",
          });
        }
      }
      if (counts.ycChecked % 100 === 0) {
        log(`YC progress: ${counts.ycChecked}/${companies.length} checked, ${counts.ycHits} ATS boards found`);
      }
    }
  });
  await Promise.all(workers);
  if (counts.ycChecked < companies.length) {
    log(`YC time budget reached: ${counts.ycChecked}/${companies.length} checked (older batches skipped)`);
  }
}

async function collectHN() {
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - HN_MONTHS);

  const search = await http(HN_SEARCH, { timeout: LIST_TIMEOUT_MS });
  const threads = (search?.hits ?? []).filter(
    (h) => /^Ask HN: Who is hiring\?/i.test(h.title ?? "") && new Date(h.created_at) >= cutoff,
  );
  counts.hnThreads = threads.length;
  log(`HN: ${threads.length} "Who is hiring?" threads since ${cutoff.toISOString().slice(0, 10)}`);

  // Collect ATS links from all comments in these threads.
  const candidates = new Map(); // lowercased ats -> {name, provider, slug}
  for (const thread of threads) {
    const item = await http(HN_ITEM(thread.objectID), { timeout: LIST_TIMEOUT_MS });
    if (!item) continue;
    const stack = [...(item.children ?? [])];
    while (stack.length) {
      const comment = stack.pop();
      stack.push(...(comment.children ?? []));
      if (typeof comment.text !== "string") continue;
      counts.hnComments++;
      const name = hnCompanyName(comment.text);
      const decoded = decodeEntities(comment.text);
      for (const m of decoded.matchAll(ATS_URL_RE)) {
        const provider = DOMAIN_TO_PROVIDER[m[1].toLowerCase()];
        const slug = m[2];
        const key = `${provider}:${slug.toLowerCase()}`;
        if (!candidates.has(key) && name) candidates.set(key, { name, provider, slug });
      }
    }
  }
  counts.hnCandidates = candidates.size;
  log(`HN: parsed ${counts.hnComments} comments, ${candidates.size} unique ATS board links`);

  await pool([...candidates.values()], async (c) => {
    const hit = await probe(c.provider, c.slug);
    if (!hit) return;
    counts.hnHits++;
    if (hit.relevantJobs >= 1) upsert(hit, { name: c.name, source: "hn" });
  });
}

/** Minimal YAML front matter reader: top-level "key: value" lines only (all this list needs). */
function frontMatter(md) {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(md)?.[1] ?? "";
  const fields = {};
  for (const line of block.split(/\r?\n/)) {
    const m = /^([a-z_]+):\s*(.*)$/.exec(line);
    if (m) fields[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
  return fields;
}

async function collectRemote() {
  const tree = await http(REMOTE_TREE, { timeout: LIST_TIMEOUT_MS });
  const paths = (tree?.tree ?? [])
    .map((t) => t.path)
    .filter((p) => /^src\/companies\/[^/]+\.md$/.test(p));
  if (!paths.length) throw new Error(`remoteintech company list unavailable: ${REMOTE_TREE}`);
  counts.remoteTotal = paths.length;
  log(`remoteintech: ${paths.length} remote-first company profiles`);

  const phaseStart = Date.now();
  const outOfTime = () => Date.now() - phaseStart > REMOTE_BUDGET_MS || Date.now() - startedAt > TOTAL_BUDGET_MS;
  await pool(paths, async (path) => {
    if (outOfTime()) return;
    const md = await http(REMOTE_RAW(path), { text: true });
    if (typeof md !== "string") return;
    const f = frontMatter(md);
    const region = (f.region ?? "").toLowerCase();
    if (region && !REMOTE_REGIONS.has(region)) return;
    counts.remoteInRegion++;
    const name = f.title || path.replace(/^.*\/|\.md$/g, "");
    const slug = f.slug || path.replace(/^.*\/|\.md$/g, "");
    // The careers page usually links the ATS board; the homepage is the fallback when there is none.
    const hit = await resolveCompany({ name, slug }, { text: md, pages: [f.careers_url || f.website] });
    counts.remoteChecked++;
    if (!hit) return;
    counts.remoteHits++;
    if (hit.relevantJobs >= 1) upsert(hit, { name, website: f.website ?? "", source: "remote" });
  });
  if (counts.remoteChecked < counts.remoteInRegion || outOfTime()) {
    log(`remoteintech time budget reached: ${counts.remoteChecked} companies checked`);
  }
}

const SOURCE_ORDER = { yc: 0, hn: 1, remote: 2 };
const SUPABASE_ATS_RE = /^(lever|ashby|greenhouse|workable|smartrecruiters):[^:\s/]+$/;

async function main() {
  const startedIso = new Date(startedAt).toISOString();
  let db = null;
  let ids = null;
  try {
    if (toSupabase) {
      // Loaded lazily so plain mode never needs Supabase env. The first write fails fast when env is missing.
      db = await import("../../src/lib/direct/db.ts");
      ids = await import("../../src/lib/direct/ids.ts");
      await db.setStartupsRefresh({ status: "running", startedAt: startedIso });
    }

    await collectYC();
    await collectHN();
    await collectRemote();

    const entries = [...results.values()]
      .filter((e) => e.relevantJobs >= 1)
      .map((e) => ({ ...e, sources: [...e.sources].sort((a, b) => SOURCE_ORDER[a] - SOURCE_ORDER[b]) }))
      .sort((a, b) => b.relevantJobs - a.relevantJobs || b.jobs - a.jobs);

    await writeFile(OUT, JSON.stringify(entries, null, 2) + "\n");

    const byAts = {};
    const bySource = { yc: 0, hn: 0, remote: 0 };
    for (const e of entries) {
      const p = e.ats.split(":")[0];
      byAts[p] = (byAts[p] ?? 0) + 1;
      for (const s of e.sources) bySource[s]++;
    }
    const totalRelevant = entries.reduce((sum, e) => sum + e.relevantJobs, 0);
    log(`Done in ${((Date.now() - startedAt) / 60000).toFixed(1)} min, ${requestCount} HTTP requests`);
    console.log(JSON.stringify({ ...counts, entries: entries.length, byAts, bySource, totalRelevant }, null, 2));
    console.log(`Wrote ${entries.length} entries to ${OUT}`);

    if (toSupabase) {
      // Map to the direct_sources row shape; dedupe by the same id the app derives for a public ATS board.
      const byId = new Map();
      for (const e of entries) {
        if (!SUPABASE_ATS_RE.test(e.ats)) continue;
        const url = ids.atsUrl(e.ats);
        const id = ids.idFor(ids.canonical(url));
        if (!byId.has(id)) byId.set(id, { id, name: e.name, ats: e.ats, url });
      }
      const count = await db.upsertStartups([...byId.values()]);
      await db.setStartupsRefresh({
        status: "done",
        startedAt: startedIso,
        finishedAt: new Date().toISOString(),
        count,
      });
      log(`Supabase: upserted ${count} startups`);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Startups refresh failed: ${message}`);
    if (db) {
      await db
        .setStartupsRefresh({
          status: "error",
          startedAt: startedIso,
          finishedAt: new Date().toISOString(),
          error: message.slice(0, 300),
        })
        .catch(() => {});
    }
    process.exit(1);
  }
}

await main();
