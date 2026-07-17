import { NextResponse } from "next/server";
import { kvEnabled } from "@/lib/kv";
import { getUid, registerUid } from "@/lib/user";
import { ATS } from "@/lib/fetchers";
import {
  deleteBotConfig,
  getDigestPaused,
  getDigestSettings,
  getSettingsStatus,
  saveUserConfig,
  validateTelegramToken,
} from "@/lib/config";

const ATS_KEYS = Object.keys(ATS);

// Розбирає "platform:slug" список — рядки і/або коми — для валідації
// персональних компаній дайджесту (A2). Дзеркалить парсер /api/cron.
function parseCompanyEntries(raw: string): string[] {
  return raw
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function countValidCompanyEntries(raw: string): number {
  let n = 0;
  for (const line of parseCompanyEntries(raw)) {
    const i = line.indexOf(":");
    if (i === -1) continue;
    const platform = line.slice(0, i).trim();
    const slug = line.slice(i + 1).trim();
    if (slug && ATS_KEYS.includes(platform)) n++;
  }
  return n;
}

export async function GET(request: Request): Promise<Response> {
  const uid = getUid(request);
  const status = await getSettingsStatus(uid);
  const digest = await getDigestSettings(uid);
  const digestPaused = await getDigestPaused(uid);
  return NextResponse.json({ ...status, digest, digestPaused });
}

interface PostBody {
  telegramToken?: string;
  telegramChatId?: string;
  profile?: string;
  cronKeywords?: string;
  cronRegions?: string;
  digestPaused?: boolean;
  deleteBot?: true;
  cronCompanies?: string;
}

const MAX_PROFILE_LEN = 2000;
const MAX_DIGEST_FILTER_LEN = 500;
const MAX_CRON_COMPANIES_LEN = 1500;
const MAX_CRON_COMPANIES_COUNT = 30;

// Автоматична реєстрація Telegram-вебхука для щойно збереженого бота:
// тестерам не треба знати TELEGRAM_WEBHOOK_SECRET і ганяти curl руками.
// Повертає статус для UI.
async function registerWebhook(
  request: Request,
  token: string,
): Promise<"registered" | "failed" | "no_secret"> {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret) return "no_secret";

  const proto = request.headers.get("x-forwarded-proto") ?? "https";
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return "failed";

  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: `${proto}://${host}/api/telegram`,
        secret_token: secret,
      }),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await r.json().catch(() => ({}))) as { ok?: boolean };
    return data.ok === true ? "registered" : "failed";
  } catch {
    return "failed";
  }
}

export async function POST(request: Request): Promise<Response> {
  const uid = getUid(request);

  if (!kvEnabled()) {
    return NextResponse.json(
      { error: "Спершу підключи KV (Vercel Storage)" },
      { status: 400 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as PostBody;

  if (body.deleteBot === true) {
    await deleteBotConfig(uid);
    const status = await getSettingsStatus(uid);
    const digest = await getDigestSettings(uid);
    const digestPaused = await getDigestPaused(uid);
    return NextResponse.json({ ...status, digest, digestPaused });
  }

  if (body.telegramToken) {
    const valid = await validateTelegramToken(body.telegramToken);
    if (!valid) {
      return NextResponse.json({ error: "Невалідний токен" }, { status: 400 });
    }
  }

  let profile: string | undefined;
  if (body.profile !== undefined) {
    profile = body.profile.trim();
    if (profile.length > MAX_PROFILE_LEN) {
      return NextResponse.json(
        { error: `Профіль занадто довгий (макс ${MAX_PROFILE_LEN} символів)` },
        { status: 400 },
      );
    }
  }

  let cronKeywords: string | undefined;
  if (body.cronKeywords !== undefined) {
    cronKeywords = body.cronKeywords.trim();
    if (cronKeywords.length > MAX_DIGEST_FILTER_LEN) {
      return NextResponse.json(
        { error: `Ключові слова дайджесту занадто довгі (макс ${MAX_DIGEST_FILTER_LEN} символів)` },
        { status: 400 },
      );
    }
  }

  let cronRegions: string | undefined;
  if (body.cronRegions !== undefined) {
    cronRegions = body.cronRegions.trim();
    if (cronRegions.length > MAX_DIGEST_FILTER_LEN) {
      return NextResponse.json(
        { error: `Регіони дайджесту занадто довгі (макс ${MAX_DIGEST_FILTER_LEN} символів)` },
        { status: 400 },
      );
    }
  }

  let cronCompanies: string | undefined;
  if (body.cronCompanies !== undefined) {
    cronCompanies = body.cronCompanies.trim();
    if (cronCompanies.length > MAX_CRON_COMPANIES_LEN) {
      return NextResponse.json(
        { error: `Список компаній занадто довгий (макс ${MAX_CRON_COMPANIES_LEN} символів)` },
        { status: 400 },
      );
    }
    if (cronCompanies && countValidCompanyEntries(cronCompanies) > MAX_CRON_COMPANIES_COUNT) {
      return NextResponse.json(
        { error: `Забагато компаній (макс ${MAX_CRON_COMPANIES_COUNT})` },
        { status: 400 },
      );
    }
  }

  await saveUserConfig(uid, {
    telegramToken: body.telegramToken,
    telegramChatId: body.telegramChatId,
    profile,
    cronKeywords,
    cronRegions,
    digestPaused: body.digestPaused,
    cronCompanies,
  });
  await registerUid(uid);

  // Кожен бот потребує власного вебхука — реєструємо його сервером,
  // щоб кнопки статусів у Telegram працювали без ручного curl.
  let webhook: "registered" | "failed" | "no_secret" | undefined;
  if (body.telegramToken) {
    webhook = await registerWebhook(request, body.telegramToken);
  }

  const status = await getSettingsStatus(uid);
  const digest = await getDigestSettings(uid);
  const digestPaused = await getDigestPaused(uid);
  return NextResponse.json({ ...status, webhook, digest, digestPaused });
}
