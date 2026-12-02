// Порт «Google-вкладки» з job-search-tool.html — усі функції чисті,
// параметри замінюють читання з document.*.

export interface Platform {
  id: string;
  name: string;
  /** Домени для `site:`; кілька доменів об'єднуються через OR. */
  sites: string[];
  note: string;
  warn?: boolean;
  idx: "good" | "mid" | "bad";
}

export const PLATFORMS: Platform[] = [
  {
    id: "ashby",
    name: "Ashby",
    sites: ["jobs.ashbyhq.com"],
    note: "🟢 добре індексується",
    idx: "good",
  },
  {
    id: "lever",
    name: "Lever",
    sites: ["jobs.lever.co", "jobs.eu.lever.co"],
    note: "🟢 добре індексується, + EU-домен",
    idx: "good",
  },
  {
    id: "gh",
    name: "Greenhouse",
    sites: ["job-boards.greenhouse.io", "job-boards.eu.greenhouse.io"],
    note: "🟡 середньо, + EU-домен",
    idx: "mid",
  },
  {
    id: "workable",
    name: "Workable",
    sites: ["apply.workable.com"],
    note: "🟡 середньо",
    idx: "mid",
  },
  {
    id: "teamtailor",
    name: "Teamtailor",
    sites: ["teamtailor.com"],
    note: "🟡 ЄС, Скандинавія, Україна",
    idx: "mid",
  },
  {
    id: "personio",
    name: "Personio",
    sites: ["jobs.personio.de", "jobs.personio.com"],
    note: "🟡 Німеччина, Іспанія",
    idx: "mid",
  },
  {
    id: "recruitee",
    name: "Recruitee",
    sites: ["recruitee.com"],
    note: "🟡 Нідерланди, ЄС",
    idx: "mid",
  },
  {
    id: "smartr",
    name: "SmartRecruiters",
    sites: ["jobs.smartrecruiters.com"],
    note: "🟢 добре індексується",
    idx: "good",
  },
  {
    id: "rippling",
    name: "Rippling",
    sites: ["ats.rippling.com"],
    note: "🟡 стартапи",
    idx: "mid",
  },
  {
    id: "breezy",
    name: "Breezy HR",
    sites: ["breezy.hr"],
    note: "🟡 піддомени компаній",
    idx: "mid",
  },
  {
    id: "bamboo",
    name: "BambooHR",
    sites: ["bamboohr.com"],
    note: "🟡 піддомени компаній",
    idx: "mid",
  },
  {
    id: "jobvite",
    name: "Jobvite",
    sites: ["jobs.jobvite.com"],
    note: "🟡 середньо",
    idx: "mid",
  },
  {
    id: "workday",
    name: "Workday",
    sites: ["myworkdayjobs.com"],
    note: "🔴 погано (SPA)",
    warn: true,
    idx: "bad",
  },
  {
    id: "icims",
    name: "iCIMS",
    sites: ["icims.com"],
    note: "🔴 погано, корпорації США",
    warn: true,
    idx: "bad",
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    sites: ["linkedin.com/jobs"],
    note: "🟢 (кращий фільтр на самому сайті)",
    idx: "good",
  },
  {
    id: "wellfound",
    name: "Wellfound",
    sites: ["wellfound.com"],
    note: "🟢 стартапи",
    idx: "good",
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

function siteGroup(sites: string[]): string {
  return sites.length === 1
    ? `site:${sites[0]}`
    : `(${sites.map((s) => `site:${s}`).join(" OR ")})`;
}

export function buildQuery(sites: string[], opts: BuildQueryOptions): string {
  return [
    siteGroup(sites),
    kwGroup(opts.keywords, opts.intitleOnly),
    locPart(opts.expandLoc, opts.location),
    opts.exclude.trim(),
    opts.noDate ? "" : afterPart(opts.dateCode, opts.now),
  ]
    .filter(Boolean)
    .join(" ");
}

// Google враховує ~32 слова запиту (оператори теж рахуються), а решту відкидає.
// Фільтри стоять у кінці, тож задовгий запит губить спершу дату й мінус-слова.
export const MAX_QUERY_WORDS = 32;

/** Greedily joins items into "a OR b" groups of at most maxWords words; an item that is too long stays alone. */
function orGroups(items: string[], maxWords: number): string[][] {
  const groups: string[][] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last && countWords([...last, item].join(" OR ")) <= maxWords) last.push(item);
    else groups.push([item]);
  }
  return groups;
}

/**
 * The same search as buildQuery, split so that each query fits Google's word limit:
 * first by sites, and by keywords only when they do not all fit next to one site.
 */
export function buildQueries(sites: string[], opts: BuildQueryOptions): string[] {
  const filterWords = countWords(buildQuery(sites.slice(0, 1), { ...opts, keywords: "" })) - 1;
  const terms = kwTerms(opts.keywords);
  const keywordGroups = terms.length ? orGroups(terms, MAX_QUERY_WORDS - filterWords - 1) : [[]];
  return keywordGroups.flatMap((group) => {
    const keywords = group.join(" OR ");
    const siteWords = MAX_QUERY_WORDS - filterWords - countWords(keywords);
    return orGroups(sites, siteWords).map((part) => buildQuery(part, { ...opts, keywords }));
  });
}

// Мінімальний запит без дати й локації — щоб перевірити, чи домен
// взагалі має проіндексовані вакансії за першим ключовим словом.
export function buildDiagnosticQuery(
  sites: string | string[],
  keywords: string,
): string {
  const m = keywords.match(/"([^"]+)"/);
  const first = m ? `"${m[1]}"` : keywords.trim().split(/\s+/)[0] || "";
  const group = siteGroup(Array.isArray(sites) ? sites : [sites]);
  return group + (first ? ` ${first}` : "");
}

export function countWords(q: string): number {
  return q.split(/\s+/).filter(Boolean).length;
}
