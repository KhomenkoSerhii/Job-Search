export type AtsSource =
  | "ashby" | "lever" | "greenhouse" | "smartrecruiters" | "workable"
  | "bamboohr" | "workday";
export type BoardSource =
  | "remotive" | "remoteok" | "arbeitnow" | "jobicy" | "hnhiring" | "dou";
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
  score: number;   // 0–10 відповідність профілю
  verdict: string; // коротке пояснення
}

export interface SyncState {
  statuses: StatusMap;
  seen: string[];
  updatedAt: number;
}

export interface AppSettings {
  // зберігається в KV (jss:config); env-змінні мають пріоритет
  telegramToken?: string;
  telegramChatId?: string;
  profile?: string; // профіль кандидата для AI-скорингу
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
