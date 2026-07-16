import type { FilterState, Job } from "./types";
import { expandRegionTerm } from "./regions";

// Порт 1:1 з job-search-tool.html (FETCHERS.filterReason), але filters —
// параметр, а не читання з DOM. Порядок фільтрів: ключові слова → лише
// remote → локації → дата.
export function filterReason(job: Job, filters: FilterState): string | null {
  const kw = filters.keywords
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const regions = filters.regions
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const days = filters.days;
  const remoteOnly = filters.remoteOnly;
  const inDesc = filters.searchDesc;

  if (kw.length) {
    const hay =
      job.title.toLowerCase() +
      (inDesc ? " " + (job.description || "").toLowerCase() : "");
    if (!kw.some((k) => hay.includes(k))) return "ключові слова";
  }
  if (remoteOnly && !job.remote && !/remote/i.test(job.locations.join(" ")))
    return "лише remote";
  if (regions.length) {
    const locHay = (
      job.locations.join(" ") + (job.remote ? " remote" : "")
    ).toLowerCase();
    const matches = regions.some((rg) =>
      expandRegionTerm(rg).some((term) => locHay.includes(term)),
    );
    if (!matches) return "локації";
  }
  if (days) {
    if (!job.published) return "дата";
    const ageMs = Date.now() - new Date(job.published).getTime();
    if (ageMs > Number(days) * 86400000) return "дата";
  }
  if (filters.withSalary && !job.salary) return "зарплата";
  return null;
}

export function jobMatches(job: Job, filters: FilterState): boolean {
  return filterReason(job, filters) === null;
}

// Схлопує дублі (та сама компанія + назва): зливає локації, бере
// найсвіжішу дату, рахує кількість. Порт з dedupeJobs у референсі.
export function dedupeJobs(jobs: Job[]): Job[] {
  const map = new Map<string, Job>();
  jobs.forEach((j) => {
    const key = j.company + "|" + j.title.trim().toLowerCase();
    const ex = map.get(key);
    if (!ex) {
      map.set(key, { ...j, dupCount: 1 });
      return;
    }
    ex.dupCount = (ex.dupCount || 1) + 1;
    ex.locations = [...new Set([...ex.locations, ...j.locations])];
    ex.remote = ex.remote || j.remote;
    if (j.published && (!ex.published || j.published > ex.published)) {
      ex.published = j.published;
    }
    if (!ex.salary && j.salary) ex.salary = j.salary;
  });
  return mergeCrossSource([...map.values()]);
}

// Крос-джерельний дедуп (другий прохід): та сама вакансія опублікована і
// на ATS, і на джоб-борді (найчастіше — трохи різне написання назви
// компанії). Ключ — нормалізовані company+title. ATS-джерело перемагає
// board-джерело для url/source (пряме посилання на кар'єрну сторінку
// краще за агрегатор).
const ATS_SOURCES = new Set<string>([
  "ashby",
  "lever",
  "greenhouse",
  "smartrecruiters",
  "workable",
  "bamboohr",
  "workday",
]);

function isAtsSource(source: string): boolean {
  return ATS_SOURCES.has(source);
}

const COMPANY_SUFFIX_RE = /\b(inc|llc|gmbh|ltd|labs?)\b/g;

function normCompany(company: string): string {
  return company
    .toLowerCase()
    .replace(COMPANY_SUFFIX_RE, "")
    .replace(/[^a-z0-9]+/g, "");
}

function normTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function mergeCrossSource(jobs: Job[]): Job[] {
  const groups = new Map<string, Job[]>();
  for (const j of jobs) {
    const key = `${normCompany(j.company)}|${normTitle(j.title)}`;
    const arr = groups.get(key);
    if (arr) arr.push(j);
    else groups.set(key, [j]);
  }

  const out: Job[] = [];
  for (const group of groups.values()) {
    if (group.length === 1) {
      out.push(group[0]);
      continue;
    }
    const winner = group.find((j) => isAtsSource(j.source)) ?? group[0];
    const locations = [...new Set(group.flatMap((j) => j.locations))];
    const remote = group.some((j) => j.remote);
    let published = winner.published;
    for (const j of group) {
      if (j.published && (!published || j.published > published)) {
        published = j.published;
      }
    }
    const dupCount = group.reduce((sum, j) => sum + (j.dupCount ?? 1), 0);
    const salary = group.find((j) => j.salary)?.salary ?? winner.salary ?? null;

    out.push({
      ...winner,
      id: `${winner.source}:${winner.url}`,
      locations,
      remote,
      published,
      dupCount,
      salary,
    });
  }
  return out;
}

const BAD_TITLE_RE = /(intern|internship|director|vp |head of)/i;

// Новий скоринг для сортування «за релевантністю» (див. SPEC.md):
// +3 keyword у назві; +1 keyword в описі; +2 якщо локації містять
// Ukraine/Poland; +1 якщо Europe/EMEA; +1 remote; +2 якщо published ≤ 3
// днів, +1 якщо ≤ 14 днів; −2 якщо title матчить
// /(intern|internship|director|vp |head of)/i.
export function scoreJob(job: Job, filters: FilterState): number {
  const kw = filters.keywords
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const titleLower = job.title.toLowerCase();
  const descLower = (job.description || "").toLowerCase();

  let score = 0;
  if (kw.length && kw.some((k) => titleLower.includes(k))) score += 3;
  if (kw.length && kw.some((k) => descLower.includes(k))) score += 1;

  const locHay = (
    job.locations.join(" ") + (job.remote ? " remote" : "")
  ).toLowerCase();
  const ukrainePoland = [
    ...expandRegionTerm("ukraine"),
    ...expandRegionTerm("poland"),
  ];
  const europeEmea = [...expandRegionTerm("europe"), ...expandRegionTerm("emea")];
  if (ukrainePoland.some((t) => locHay.includes(t))) score += 2;
  if (europeEmea.some((t) => locHay.includes(t))) score += 1;
  if (job.remote) score += 1;

  if (job.published) {
    const ageDays = (Date.now() - new Date(job.published).getTime()) / 86400000;
    if (ageDays <= 3) score += 2;
    else if (ageDays <= 14) score += 1;
  }

  if (BAD_TITLE_RE.test(job.title)) score -= 2;

  return score;
}
