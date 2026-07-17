// Денний рейт-ліміт для AI-роутів (/api/ai-score, /api/cover-letter).
// Ідентичність: uid з getUid(request); якщо null (owner/невалідний заголовок) —
// фолбек на IP (перший запис x-forwarded-for).
//
// З KV: INCR jss:rl:{bucket}:{identity}:{YYYYMMDD}, EXPIRE 90000 сек (~25г,
// із запасом на часові пояси) виставляється лише коли INCR повернув 1 (перший
// запит дня — ключа ще не було).
//
// Без KV (або якщо KV раптом кинув помилку): модульна in-memory Map з тією ж
// семантикою (лічильник на bucket+identity+день). Це слабкий фолбек — стан
// живе лише в межах одного lambda-інстансу (втрачається на холодному
// старті/новому інстансі, не шариться між інстансами) — але краще, ніж
// жодного обмеження.

import { kvCmd, kvEnabled } from "@/lib/kv";
import { getUid } from "@/lib/user";

const DEFAULT_LIMIT = 20;
const KV_TTL_SEC = 90000;

interface MemEntry {
  count: number;
}

const memStore = new Map<string, MemEntry>();

function getLimit(): number {
  const raw = process.env.AI_RATE_LIMIT;
  const n = raw !== undefined ? Number(raw) : NaN;
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_LIMIT;
}

function todayKey(): string {
  const d = new Date();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

function identity(request: Request): string {
  const uid = getUid(request);
  if (uid) return uid;
  const fwd = request.headers.get("x-forwarded-for");
  const ip = fwd ? fwd.split(",")[0].trim() : "unknown";
  return ip || "unknown";
}

function memIncr(key: string): number {
  const existing = memStore.get(key);
  const count = existing ? existing.count + 1 : 1;
  memStore.set(key, { count });
  return count;
}

export async function checkRateLimit(
  request: Request,
  bucket: string,
): Promise<{ ok: boolean; remaining: number }> {
  const limit = getLimit();
  const key = `jss:rl:${bucket}:${identity(request)}:${todayKey()}`;

  if (kvEnabled()) {
    try {
      const result = await kvCmd(["INCR", key]);
      const count = Number(result);
      if (count === 1) {
        await kvCmd(["EXPIRE", key, KV_TTL_SEC]);
      }
      return { ok: count <= limit, remaining: Math.max(0, limit - count) };
    } catch {
      // KV помилка (мережа/таймаут) — фолбек на in-memory нижче, щоб не
      // валити запит через недоступність KV.
    }
  }

  const count = memIncr(key);
  return { ok: count <= limit, remaining: Math.max(0, limit - count) };
}

export function rateLimitMessage(limit?: number): string {
  const n = limit ?? getLimit();
  return `Ліміт AI-запитів на сьогодні вичерпано (${n}/день)`;
}
