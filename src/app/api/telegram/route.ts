import { NextResponse } from "next/server";
import type { JobStatus, StatusMap } from "@/lib/types";
import { kvGetJSON, kvSetJSON, KV_PREFIX } from "@/lib/kv";
import { getTelegramConfig } from "@/lib/config";
import { userKey } from "@/lib/user";

const STATUS_LABELS: Record<string, string> = {
  star: "⭐ Збережено",
  hidden: "🙈 Приховано",
  applied: "📨 Позначено як «відгукнувся»",
};

const CALLBACK_RE = /^s:(star|hidden|applied):([0-9a-f]{8})$/;

interface TelegramCallbackQuery {
  id: string;
  data?: string;
}

interface TelegramUpdate {
  callback_query?: TelegramCallbackQuery;
}

// jss:cb:{h} у фазі 4 зберігає JSON {url, uid}; сумісність зі старим
// форматом (просто рядок-url, до мультикористувацького режиму) — uid=null.
interface CallbackMapping {
  url: string;
  uid: string | null;
}

async function answerCallbackQuery(
  token: string,
  callbackQueryId: string,
  text: string,
): Promise<void> {
  try {
    await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ callback_query_id: callbackQueryId, text }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    // мережева помилка сюди не має валити відповідь вебхука
  }
}

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const headerSecret = request.headers.get("x-telegram-bot-api-secret-token");
  if (headerSecret !== secret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as TelegramUpdate;
  const cq = body.callback_query;

  if (!cq || !cq.data) {
    // Не callback_query (або без data) — нема що обробляти, але вебхук
    // завжди має відповідати 200.
    return NextResponse.json({ ok: true });
  }

  const match = CALLBACK_RE.exec(cq.data);
  if (!match) {
    return NextResponse.json({ ok: true });
  }

  const [, status, hash] = match as unknown as [string, JobStatus, string];

  try {
    const raw = await kvGetJSON<CallbackMapping | string>(`${KV_PREFIX}cb:${hash}`);
    if (!raw) {
      // Немає uid у контексті "застарілої кнопки" — відповідаємо як owner,
      // це best-effort (сам факт відповіді важливіший за точний бот-акаунт).
      const ownerTg = await getTelegramConfig(null);
      if (ownerTg?.token) await answerCallbackQuery(ownerTg.token, cq.id, "Застаріла кнопка");
      return NextResponse.json({ ok: true });
    }

    const { url, uid } = typeof raw === "string" ? { url: raw, uid: null } : raw;

    const statusesKey = userKey(uid, "statuses");
    const statuses = (await kvGetJSON<StatusMap>(statusesKey)) ?? {};
    const existing = statuses[url];
    statuses[url] = {
      ...existing,
      status,
      ts: Date.now(),
    };
    await kvSetJSON(statusesKey, statuses);

    const tg = await getTelegramConfig(uid);
    if (tg?.token) {
      await answerCallbackQuery(tg.token, cq.id, STATUS_LABELS[status] ?? "Збережено");
    }
  } catch {
    // KV/Telegram помилка не має валити відповідь вебхука — Telegram все
    // одно очікує 200, інакше ретраїть доставку.
  }

  return NextResponse.json({ ok: true });
}
