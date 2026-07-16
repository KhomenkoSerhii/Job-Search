// Спільні хелпери для всіх фетчерів (server-side, без DOM).

export const USER_AGENT = "Mozilla/5.0 (job-search-next)";
export const FETCH_TIMEOUT_MS = 15000;
export const MAX_DESC_LEN = 5000;

const ENTITY_MAP: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
  apos: "'",
  nbsp: " ",
};

// Прибирає HTML-теги і декодує основні сутності — без DOM (сервер).
export function stripHtml(html: string | null | undefined): string {
  if (!html) return "";
  const withoutTags = html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  const decoded = withoutTags.replace(
    /&(#39|amp|lt|gt|quot|apos|nbsp);/g,
    (_, ent: string) => ENTITY_MAP[ent] ?? `&${ent};`,
  );
  return decoded.replace(/\s+/g, " ").trim();
}

export function truncateDesc(s: string): string {
  return s.length > MAX_DESC_LEN ? s.slice(0, MAX_DESC_LEN) : s;
}

export function toIso(d: Date | string | number | null | undefined): string | null {
  if (d === null || d === undefined) return null;
  const date = d instanceof Date ? d : new Date(d);
  const t = date.getTime();
  return Number.isNaN(t) ? null : date.toISOString();
}

export async function fetchJson(url: string, init?: RequestInit): Promise<unknown> {
  const r = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "application/json",
      ...(init?.headers || {}),
    },
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
