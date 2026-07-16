// Порт «Google-вкладки» з job-search-tool.html — усі функції чисті,
// параметри замінюють читання з document.*.

export interface Platform {
  id: string;
  name: string;
  site: string;
  note: string;
  warn?: boolean;
  idx: "good" | "mid" | "bad";
}

export const PLATFORMS: Platform[] = [
  {
    id: "ashby",
    name: "Ashby",
    site: "jobs.ashbyhq.com",
    note: "🟢 добре індексується",
    idx: "good",
  },
  {
    id: "lever",
    name: "Lever",
    site: "jobs.lever.co",
    note: "🟢 добре індексується",
    idx: "good",
  },
  {
    id: "gh",
    name: "Greenhouse",
    site: "job-boards.greenhouse.io",
    note: "🟡 середньо",
    idx: "mid",
  },
  {
    id: "gh2",
    name: "Greenhouse (old)",
    site: "boards.greenhouse.io",
    note: "🟡 старий домен",
    idx: "mid",
  },
  {
    id: "workday",
    name: "Workday",
    site: "myworkdayjobs.com",
    note: "🔴 погано (SPA)",
    warn: true,
    idx: "bad",
  },
  {
    id: "jobvite",
    name: "Jobvite",
    site: "jobs.jobvite.com",
    note: "🟡 середньо",
    idx: "mid",
  },
  {
    id: "icims",
    name: "iCIMS",
    site: "icims.com",
    note: "🔴 погано",
    warn: true,
    idx: "bad",
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    site: "linkedin.com/jobs",
    note: "🟢 (кращий фільтр на самому сайті)",
    idx: "good",
  },
  {
    id: "wellfound",
    name: "Wellfound",
    site: "wellfound.com",
    note: "🟢 стартапи",
    idx: "good",
  },
  {
    id: "workable",
    name: "Workable",
    site: "apply.workable.com",
    note: "🟡 середньо",
    idx: "mid",
  },
  {
    id: "bamboo",
    name: "BambooHR",
    site: "bamboohr.com",
    note: "🟡 піддомени компаній",
    idx: "mid",
  },
  {
    id: "smartr",
    name: "SmartRecruiters",
    site: "jobs.smartrecruiters.com",
    note: "🟢 добре індексується",
    idx: "good",
  },
  {
    id: "jazz",
    name: "JazzHR",
    site: "apply.jazz.co",
    note: "🟡 середньо",
    idx: "mid",
  },
];

// Слабко індексовані платформи не переживають жорсткий фільтр дати —
// суворіший вибір користувача автоматично пом'якшується до цих меж.
export const DATE_RANK: Record<string, number> = {
  "": 0,
  "qdr:m": 1,
  "qdr:w": 2,
  "qdr:d3": 3,
  "qdr:d": 4,
};

export const DATE_LABEL: Record<string, string> = {
  "qdr:m": "останній місяць",
  "qdr:w": "останній тиждень",
  "qdr:d3": "останні 3 дні",
  "qdr:d": "останні 24 години",
};

export const MAX_DATE_BY_IDX: Record<string, string> = {
  good: "qdr:d",
  mid: "qdr:w",
  bad: "qdr:m",
};

// Скорочене розгортання «Європи» для Google: ~12 термінів, щоб запит
// не впирався в ліміт Google (~32 слова).
export const EU_GROUP =
  '("remote" OR EU OR EMEA OR Europe OR Ukraine OR Poland OR Germany OR Spain OR Portugal OR Netherlands OR Romania OR Czechia)';

export const QDR_DAYS: Record<string, number> = {
  "qdr:d": 1,
  "qdr:d3": 3,
  "qdr:w": 7,
  "qdr:m": 30,
};

export const ENGINES = {
  google: (q: string) => "https://www.google.com/search?q=" + encodeURIComponent(q),
  bing: (q: string) => "https://www.bing.com/search?q=" + encodeURIComponent(q),
  ddg: (q: string) => "https://duckduckgo.com/?q=" + encodeURIComponent(q),
};

export function kwTerms(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  return trimmed
    .split(/\s+OR\s+/i)
    .map((t) => t.trim())
    .filter(Boolean);
}

export function kwGroup(raw: string, intitleOnly: boolean): string {
  const terms = kwTerms(raw);
  if (!terms.length) return "";
  const mapped = intitleOnly ? terms.map((t) => `intitle:${t}`) : terms;
  return `(${mapped.join(" OR ")})`;
}

export function locPart(expandLoc: boolean, locationField: string): string {
  return expandLoc ? EU_GROUP : locationField.trim();
}

export function afterPart(dateCode: string, now: Date = new Date()): string {
  const days = QDR_DAYS[dateCode];
  if (!days) return "";
  const d = new Date(now.getTime() - days * 86400000);
  return `after:${d.toISOString().slice(0, 10)}`;
}

export interface EffectiveDate {
  date: string;
  relaxed: boolean;
  chosen: string;
}

export function effectiveDate(platformIdx: string, chosenCode: string): EffectiveDate {
  const max = MAX_DATE_BY_IDX[platformIdx] || "qdr:d";
  if (DATE_RANK[chosenCode] > DATE_RANK[max]) {
    return { date: max, relaxed: true, chosen: chosenCode };
  }
  return { date: chosenCode, relaxed: false, chosen: chosenCode };
}

export interface BuildQueryOptions {
  keywords: string;
  intitleOnly: boolean;
  expandLoc: boolean;
  location: string;
  exclude: string;
  dateCode: string;
  noDate?: boolean;
  now?: Date;
}

export function buildQuery(sites: string[], opts: BuildQueryOptions): string {
  const siteGroup =
    sites.length === 1
      ? `site:${sites[0]}`
      : `(${sites.map((s) => `site:${s}`).join(" OR ")})`;
  return [
    siteGroup,
    kwGroup(opts.keywords, opts.intitleOnly),
    locPart(opts.expandLoc, opts.location),
    opts.exclude.trim(),
    opts.noDate ? "" : afterPart(opts.dateCode, opts.now),
  ]
    .filter(Boolean)
    .join(" ");
}

// Мінімальний запит без дати й локації — щоб перевірити, чи домен
// взагалі має проіндексовані вакансії за першим ключовим словом.
export function buildDiagnosticQuery(site: string, keywords: string): string {
  const m = keywords.match(/"([^"]+)"/);
  const first = m ? `"${m[1]}"` : keywords.trim().split(/\s+/)[0] || "";
  return `site:${site}` + (first ? ` ${first}` : "");
}

export function countWords(q: string): number {
  return q.split(/\s+/).filter(Boolean).length;
}
