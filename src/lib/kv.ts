// Мінімальний клієнт для Vercel KV / Upstash Redis через REST API — без
// npm-залежності, чистий fetch. Env: KV_REST_API_URL, KV_REST_API_TOKEN
// (стандартні імена інтеграції Vercel KV / Upstash).

export const KV_PREFIX = "jss:";

// Vercel-інтеграція Upstash залежно від версії створює KV_REST_API_* або
// UPSTASH_REDIS_REST_* — підтримуємо обидва набори імен.
function kvCreds(): { url: string; token: string } | null {
  const url =
    process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token =
    process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

export function kvEnabled(): boolean {
  return kvCreds() !== null;
}

// Виконує одну команду Redis через Upstash REST API: POST body = ["CMD", arg1, ...].
export async function kvCmd(cmd: (string | number)[]): Promise<unknown> {
  const creds = kvCreds();
  if (!creds) throw new Error("KV не налаштовано");
  const { url, token } = creds;

  const r = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(cmd),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`KV HTTP ${r.status}`);
  const data = (await r.json()) as { result?: unknown };
  return data.result;
}

export async function kvGetJSON<T>(key: string): Promise<T | null> {
  const result = await kvCmd(["GET", key]);
  if (result === null || result === undefined) return null;
  try {
    return JSON.parse(result as string) as T;
  } catch {
    return null;
  }
}

export async function kvSetJSON(
  key: string,
  value: unknown,
  ttlSec?: number,
): Promise<void> {
  const payload = JSON.stringify(value);
  const cmd: (string | number)[] = ["SET", key, payload];
  if (ttlSec) cmd.push("EX", ttlSec);
  await kvCmd(cmd);
}

export async function kvDel(key: string): Promise<void> {
  await kvCmd(["DEL", key]);
}

// Простий стабільний хеш для callback_data у Telegram-кнопках: FNV-1a 32-bit,
// вивід — 8-символьний hex.
export function urlHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
