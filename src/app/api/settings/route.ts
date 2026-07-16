import { NextResponse } from "next/server";
import { kvEnabled } from "@/lib/kv";
import { getUid, registerUid } from "@/lib/user";
import {
  getSettingsStatus,
  saveUserConfig,
  validateTelegramToken,
} from "@/lib/config";

export async function GET(request: Request): Promise<Response> {
  const uid = getUid(request);
  const status = await getSettingsStatus(uid);
  return NextResponse.json(status);
}

interface PostBody {
  telegramToken?: string;
  telegramChatId?: string;
  profile?: string;
}

const MAX_PROFILE_LEN = 2000;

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

  await saveUserConfig(uid, {
    telegramToken: body.telegramToken,
    telegramChatId: body.telegramChatId,
    profile,
  });
  await registerUid(uid);

  // Кожен бот потребує власного вебхука — реєструємо його сервером,
  // щоб кнопки статусів у Telegram працювали без ручного curl.
  let webhook: "registered" | "failed" | "no_secret" | undefined;
  if (body.telegramToken) {
    webhook = await registerWebhook(request, body.telegramToken);
  }

  const status = await getSettingsStatus(uid);
  return NextResponse.json({ ...status, webhook });
}
