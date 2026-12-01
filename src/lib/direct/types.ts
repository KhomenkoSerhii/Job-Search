export interface DirectSource {
  id: string; name: string; url: string; ats?: string; enabled: boolean;
  status: "pending" | "ok" | "error" | "unsupported";
  lastChecked?: string; nextCheck?: string; error?: string; count?: number;
  baseline?: boolean; known: Record<string, string>;
  group?: "startups"; // startup boards from research/startups/startups.json; shown in their own tab
  dou?: string; // DOU company slug for the vacancy-feed fallback; "" when the catalog has none
}
export interface DirectMatch { kind: "match" | "review" | "skip"; score: number; technologies: string[]; evidence: string[]; reason: string }
export type JobFlagKind = "gambling" | "adult" | "location" | "unpaid";
export interface JobFlag { kind: JobFlagKind; evidence: string }
export type JobRole = "frontend" | "fullstack" | "backend" | "mobile" | "general";
export type Seniority = "junior" | "mid" | "senior" | "lead";
export type Region = "worldwide" | "europe" | "emea" | "uk" | "us" | "americas" | "latam" | "apac" | "ukraine";
export interface Salary { min: number | null; max: number | null; currency: "USD" | "EUR" | "GBP" | "PLN" | "UAH"; period: "year" | "month" | "hour" }
export interface JobClass { role: JobRole | null; seniority: Seniority | null; regions: Region[]; openToUa: boolean | null; salary: Salary | null; stack: string[] }
export interface DirectJob {
  id: string; sourceId: string; company: string; title: string; url: string; applyUrl: string;
  description: string; locations: string[]; remote: "remote" | "hybrid" | "office" | "unknown";
  published: string | null; firstSeen: string; lastSeen: string; updatedAt: string;
  isNew: boolean; closed: boolean; viewed?: boolean; match: DirectMatch;
  /** Red flags computed at scan time from the full description. */
  flags?: JobFlag[];
  role?: JobRole | null; seniority?: Seniority | null; regions?: Region[]; openToUa?: boolean | null; salary?: Salary | null; stack?: string[];
}
export type ApplicationStatus = "queued" | "processing" | "needs_input" | "ready" | "submitting" | "submitted" | "uncertain" | "cancelled";
export interface Application {
  id: string; jobId: string; dispatch: boolean; status: ApplicationStatus; createdAt: string; updatedAt: string;
  message: string; fields?: string[]; answers: Record<string, string>; proof?: string;
}
export interface Candidate { name: string; email: string; phone: string; linkedin: string; github: string; location: string; resumeName: string }
export interface FullScan {
  id: string; status: "running" | "paused" | "completed"; startedAt: string; finishedAt?: string;
  sourceIds: string[]; completed: Record<string, "ok" | "error" | "skipped">;
}
export interface DirectState {
  version: 1; sources: DirectSource[]; jobs: DirectJob[]; applications: Application[];
  settings: { monitoring: boolean; autoApply: boolean; intervalMinutes: number; dailyLimit: number };
  /** Scan lane of startup sources; the main lane keeps the top-level scanLease/scanLeaseId/fullScan. */
  startupsScan?: LaneState;
  candidate: Candidate; workerMode?: "scan-only" | "applications"; workerHeartbeat?: string; lastScan?: string; scanLease?: number; scanLeaseId?: string; fullScan?: FullScan; startupsRefresh?: { status: "running" | "done" | "error"; startedAt: string; finishedAt?: string; error?: string; count?: number };
  totalCatalog: number;
}
export type Lane = "main" | "startups";
export interface LaneState { scanLease?: number; scanLeaseId?: string; fullScan?: FullScan }

export type SourceScanState = "pending" | "ok" | "error" | "skipped";
export type ScanSource = Omit<DirectSource, "known"> & { known: Record<string, string>; fullScan?: SourceScanState | null };
export interface FullScanMeta { id: string; status: "running" | "paused" | "completed"; startedAt: string; finishedAt?: string }
export interface LaneRow { lane: Lane; leaseId: string | null; leaseUntil: string | null; fullScan: FullScanMeta | null }
export type OldJob = Pick<DirectJob, "id" | "sourceId" | "firstSeen" | "updatedAt" | "isNew" | "viewed">;
export interface SourceResultPayload {
  lane: Lane;
  lastScan: string | null;
  source: {
    id: string; status: DirectSource["status"]; error: string | null; lastChecked: string; nextCheck: string | null;
    count: number | null; ats: string | null; url: string; baseline: boolean; known: Record<string, string>; fullScan: SourceScanState | null;
  };
  upsert: DirectJob[];
  close: string[];
  queue: string[];
}
export interface TickLogEntry { at?: string; lane: Lane; checked: number; errors: number; newJobs: number; durationMs: number; note: string }
export interface DirectSettingsRow {
  settings: DirectState["settings"]; candidate: Candidate; workerHeartbeat: string | null; workerMode: string | null;
  lastScan: string | null; startupsRefresh: DirectState["startupsRefresh"] | null; totalCatalog: number;
}
export type SnapshotJob = Omit<DirectJob, "description">;
export interface FullScanProgress { total: number; pending: number; ok: number; error: number; skipped: number }
export interface DirectSnapshot extends DirectSettingsRow {
  sources: (Omit<DirectSource, "known"> & { trackedCount: number })[];
  jobs: SnapshotJob[]; applications: Application[];
  lanes: Record<Lane, FullScanMeta | null>;
  progress: Record<Lane, FullScanProgress | null>;
  ticks: TickLogEntry[]; revision: number;
}
