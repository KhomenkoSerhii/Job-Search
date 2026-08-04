export type AtsSource =
  | "ashby" | "lever" | "greenhouse" | "smartrecruiters" | "workable"
  | "bamboohr" | "workday";
export type BoardSource =
  | "remotive" | "remoteok" | "arbeitnow" | "jobicy" | "hnhiring" | "dou" | "djinni";
export type Source = AtsSource | BoardSource;

export interface Job {
  id: string;            // стабільний: `${source}:${url}`
  source: Source;
  company: string;
  title: string;
  url: string;
  locations: string[];
  remote: boolean;
  published: string | null;  // ISO 8601
  description: string;       // plain text, обрізаний до 5000 симв.
  dupCount?: number;          // після dedupeJobs
  salary?: string | null;     // текстова вилка, якщо джерело її віддає
}

export interface FetchError { source: string; message: string }

export interface JobsResponse { jobs: Job[]; errors: FetchError[] }

export type JobStatus =
  | "star" | "hidden" | "applied" | "screening" | "interview" | "offer" | "rejected";

export interface JobStatusEntry {
  status: JobStatus;
  ts: number;                 // час останньої зміни — вирішує merge при синхронізації
  note?: string;
  followupAt?: number | null; // нагадування (ms epoch); крон шле в Telegram і скидає
  title?: string;             // знімок для CRM-дошки (картка має назву без кешу вакансій)
  company?: string;
  url?: string;               // дублюємо url у значенні — щоб дошка мала лінк за ключем
  description?: string;       // опис вакансії (ручні записи + деталі картки), ≤5000
  manual?: boolean;           // створено вручну на дошці (ключ manual:<uuid>)
}

export type StatusMap = Record<string, JobStatusEntry>; // key = job.url

export interface FilterState {
  keywords: string;      // кома-розділені
  regions: string;       // кома-розділені
  days: string;          // "" | "1" | "3" | "7" | "14" | "30" | "90"
  remoteOnly: boolean;
  searchDesc: boolean;
  withSalary?: boolean;  // показувати лише вакансії з зарплатною вилкою
}

export interface AiScore {
  url: string;
  score: number;       // 0–10 відповідність профілю
  verdict: string;     // коротке пояснення
  companyNote?: string; // якісна нотатка про репутацію компанії (AI, приблизно)
}

export interface ThreadsPost {
  id: string;             // stable: `threads:${permalink}`
  text: string;           // post text, plain, truncated
  authorHandle: string;   // "@handle"
  permalink: string;      // https://www.threads.net/@handle/post/xxxx
  publishedAt: string | null; // ISO 8601
}

export interface SyncState {
  statuses: StatusMap;
  seen: string[];
  updatedAt: number;
}

export interface AppSettings {
  // stored in KV (jss:u:{uid}:config), per-user
  telegramToken?: string;
  telegramChatId?: string;
  profile?: string;      // профіль кандидата для AI-скорингу
  cronKeywords?: string; // персональні ключові слова дайджесту (кома-розділені)
  cronRegions?: string;  // персональні регіони дайджесту (кома-розділені)
  digestPaused?: boolean; // ⏸ дайджест призупинено (бот лишається налаштованим)
  cronCompanies?: string; // персональні компанії дайджесту (кома-розділені platform:slug, кап 30)
}

export interface SettingsStatus {
  kv: boolean;
  ai: boolean;
  telegram: {
    env: boolean;      // токен+чат задані через env
    kvConfig: boolean; // токен+чат збережені через UI в KV
    chatIdMasked: string | null;
  };
  profileSaved: boolean;
}
