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
