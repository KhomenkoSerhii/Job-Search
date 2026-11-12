export interface DirectSource {
  id: string; name: string; url: string; ats?: string; enabled: boolean;
  status: "pending" | "ok" | "error" | "unsupported";
  lastChecked?: string; nextCheck?: string; error?: string; count?: number;
  baseline?: boolean; known: Record<string, string>;
  group?: "startups"; // startup boards from research/startups/startups.json; shown in their own tab
  dou?: string; // DOU company slug for the vacancy-feed fallback; "" when the catalog has none
}
export interface DirectMatch { kind: "match" | "review" | "skip"; score: number; technologies: string[]; evidence: string[]; reason: string }
export interface DirectJob {
  id: string; sourceId: string; company: string; title: string; url: string; applyUrl: string;
  description: string; locations: string[]; remote: "remote" | "hybrid" | "office" | "unknown";
  published: string | null; firstSeen: string; lastSeen: string; updatedAt: string;
  isNew: boolean; closed: boolean; viewed?: boolean; match: DirectMatch;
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
