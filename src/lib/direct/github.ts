/** Starts a workflow in the repository's GitHub Actions (token: GITHUB_DISPATCH_TOKEN). */
export async function dispatchWorkflow(file: string, inputs?: Record<string, string>): Promise<void> {
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) throw new Error('GitHub Actions не налаштовані: задай GITHUB_DISPATCH_TOKEN');
  const repo = process.env.GITHUB_REPO || 'KhomenkoSerhii/Job-Search';
  const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/${file}/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: JSON.stringify({ ref: 'main', ...(inputs ? { inputs } : {}) }),
  });
  if (res.status !== 204) throw new Error(`GitHub не запустив ${file}: HTTP ${res.status}`);
}

/** The scan workflow over the last day: how often it ran, failed and how long a run took. */
export interface ScanRuns {
  /** Runs started in the last 24 hours. */
  total: number;
  failed: number;
  /** Mean duration of the finished runs among the latest 100, in seconds. */
  avgSeconds: number | null;
  last: { at: string; status: string; conclusion: string | null } | null;
}

interface RunsPage { total_count: number; workflow_runs: { created_at: string; run_started_at?: string; updated_at: string; status: string; conclusion: string | null }[] }

/** Reads the direct-scan.yml runs of the last 24 hours from the GitHub API (token optional: the repository is public). */
export async function scanRuns(now = Date.now()): Promise<ScanRuns> {
  const repo = process.env.GITHUB_REPO || 'KhomenkoSerhii/Job-Search';
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  const since = new Date(now - 24 * 3600_000).toISOString().replace(/\.\d+Z$/, 'Z');
  const get = async (query: string): Promise<RunsPage> => {
    const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/direct-scan.yml/runs?created=%3E${since}&${query}`, {
      headers: {
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`GitHub: HTTP ${res.status}`);
    return res.json() as Promise<RunsPage>;
  };
  const [all, failed] = await Promise.all([get('per_page=100'), get('status=failure&per_page=1')]);
  const finished = all.workflow_runs.filter((r) => r.status === 'completed' && r.run_started_at);
  const seconds = finished.map((r) => (Date.parse(r.updated_at) - Date.parse(r.run_started_at!)) / 1000);
  const last = all.workflow_runs[0];
  return {
    total: all.total_count,
    failed: failed.total_count,
    avgSeconds: seconds.length ? Math.round(seconds.reduce((a, b) => a + b, 0) / seconds.length) : null,
    last: last ? { at: last.created_at, status: last.status, conclusion: last.conclusion } : null,
  };
}
