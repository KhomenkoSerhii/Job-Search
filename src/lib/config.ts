// Конфіг Telegram-бота: налаштування, збережені користувачем через UI
// (KV `jss:config`, тип AppSettings), мають пріоритет над env — env-змінні
// працюють як дефолт. Без KV і без env — null. Помилка KV (мережа/таймаут)
// не має валити виклик — просто фолбек на env (або null).

import type { AppSettings, SettingsStatus } from "@/lib/types";
import { kvEnabled, kvGetJSON, kvSetJSON } from "@/lib/kv";
import { aiEnabled } from "@/lib/ai";
import { userKey } from "@/lib/user";

export interface TelegramConfig {
  token: string;
  chatId: string;
}

async function getKvConfig(uid: string | null): Promise<AppSettings | null> {
  if (!kvEnabled()) return null;
  try {
    return await kvGetJSON<AppSettings>(userKey(uid, "config"));
  } catch {
    return null;
  }
}

// Пріоритет: KV userKey(uid,"config") (явне налаштування з UI) → env (лише
// для owner/null, env належить власнику деплою) → null.
export async function getTelegramConfig(uid: string | null): Promise<TelegramConfig | null> {
  const kvConfig = await getKvConfig(uid);
  if (kvConfig?.telegramToken && kvConfig?.telegramChatId) {
    return { token: kvConfig.telegramToken, chatId: kvConfig.telegramChatId };
  }

  if (uid === null) {
    const envToken = process.env.TELEGRAM_BOT_TOKEN;
    const envChatId = process.env.TELEGRAM_CHAT_ID;
    if (envToken && envChatId) {
      return { token: envToken, chatId: envChatId };
    }
  }

  return null;
}

function maskChatId(chatId: string | null | undefined): string | null {
  if (!chatId) return null;
  if (chatId.length <= 6) return `${chatId.slice(0, 4)}…${chatId.slice(-2)}`;
  return `${chatId.slice(0, 4)}…${chatId.slice(-2)}`;
}

// Повний статус налаштувань для GET /api/settings. telegram.env показує true
// лише для owner (null) — env-конфіг Telegram належить власнику деплою.
export async function getSettingsStatus(uid: string | null): Promise<SettingsStatus> {
  const kv = kvEnabled();
  const ai = aiEnabled();

  const envToken = process.env.TELEGRAM_BOT_TOKEN;
  const envChatId = process.env.TELEGRAM_CHAT_ID;
  const envConfigured = uid === null && Boolean(envToken && envChatId);

  const kvConfig = await getKvConfig(uid);
  const kvConfigured = Boolean(kvConfig?.telegramToken && kvConfig?.telegramChatId);

  // Активний = той, що реально використовується (KV перемагає env)
  const activeChatId = kvConfigured ? kvConfig!.telegramChatId! : envConfigured ? envChatId! : null;

  return {
    kv,
    ai,
    telegram: {
      env: envConfigured,
      kvConfig: kvConfigured,
      chatIdMasked: maskChatId(activeChatId),
    },
    profileSaved: Boolean(kvConfig?.profile),
  };
}

// Профіль кандидата для AI-скорингу: лише з KV userKey(uid,"config"), без
// env-фолбека (профіль — персональні дані користувача, не власника деплою).
export async function getProfile(uid: string | null): Promise<string | null> {
  const kvConfig = await getKvConfig(uid);
  return kvConfig?.profile || null;
}

// Персональні фільтри дайджесту для крону: kw/regions можуть бути задані
// окремо (фолбек по кожному полю окремо на глобальний дефолт — env
// CRON_KEYWORDS/дефолтні ключові слова та захардкоджений рядок регіонів).
// Повертає null лише коли KV вимкнено (тоді крон працює суто на env/дефолтах).
const DEFAULT_CRON_KEYWORDS =
  "frontend, front-end, react, typescript, fullstack, full stack";
const DEFAULT_CRON_REGIONS = "Ukraine, Poland, Europe, EMEA, Remote";

// Збережені (не-дефолтні) значення для GET /api/settings — null, якщо
// користувач нічого не задавав (щоб UI показував плейсхолдер-дефолти).
export async function getDigestSettings(
  uid: string | null,
): Promise<{ keywords: string | null; regions: string | null; companies: string | null }> {
  const kvConfig = await getKvConfig(uid);
  return {
    keywords: kvConfig?.cronKeywords || null,
    regions: kvConfig?.cronRegions || null,
    companies: kvConfig?.cronCompanies || null,
  };
}

export async function getUserCronFilters(
  uid: string | null,
): Promise<{ keywords: string; regions: string } | null> {
  if (!kvEnabled()) return null;
  const kvConfig = await getKvConfig(uid);
  const keywords = kvConfig?.cronKeywords || process.env.CRON_KEYWORDS || DEFAULT_CRON_KEYWORDS;
  const regions = kvConfig?.cronRegions || DEFAULT_CRON_REGIONS;
  return { keywords, regions };
}

// Валідація токена через Bot API getMe.
export async function validateTelegramToken(token: string): Promise<boolean> {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) return false;
    const data = (await r.json()) as { ok?: boolean };
    return data.ok === true;
  } catch {
    return false;
  }
}

// Зберігає нові значення в userKey(uid,"config"): merge з наявним, порожній
// рядок у полі видаляє його. Викликач має сам перевірити kvEnabled() перед
// викликом і зареєструвати uid (registerUid).
export async function saveUserConfig(
  uid: string | null,
  input: {
    telegramToken?: string;
    telegramChatId?: string;
    profile?: string;
    cronKeywords?: string;
    cronRegions?: string;
    digestPaused?: boolean;
    cronCompanies?: string;
  },
): Promise<void> {
  const existing = (await getKvConfig(uid)) ?? {};
  const merged: AppSettings = { ...existing };

  if (input.telegramToken !== undefined) {
    if (input.telegramToken === "") delete merged.telegramToken;
    else merged.telegramToken = input.telegramToken;
  }
  if (input.telegramChatId !== undefined) {
    if (input.telegramChatId === "") delete merged.telegramChatId;
    else merged.telegramChatId = input.telegramChatId;
  }
  if (input.profile !== undefined) {
    if (input.profile === "") delete merged.profile;
    else merged.profile = input.profile;
  }
  if (input.cronKeywords !== undefined) {
    if (input.cronKeywords === "") delete merged.cronKeywords;
    else merged.cronKeywords = input.cronKeywords;
  }
  if (input.cronRegions !== undefined) {
    if (input.cronRegions === "") delete merged.cronRegions;
    else merged.cronRegions = input.cronRegions;
  }
  if (input.digestPaused !== undefined) {
    if (input.digestPaused === false) delete merged.digestPaused;
    else merged.digestPaused = true;
  }
  if (input.cronCompanies !== undefined) {
    if (input.cronCompanies === "") delete merged.cronCompanies;
    else merged.cronCompanies = input.cronCompanies;
  }

  await kvSetJSON(userKey(uid, "config"), merged);
}

// Чи призупинено дайджест для користувача — читає лише KV (без env-фолбека,
// пауза стосується персональних налаштувань). Дефолт false, коли нічого не
// збережено або KV вимкнено/недоступний.
export async function getDigestPaused(uid: string | null): Promise<boolean> {
  const kvConfig = await getKvConfig(uid);
  return Boolean(kvConfig?.digestPaused);
}

// Best-effort відкликання вебхука Telegram — помилки/таймаут ігноруються,
// видалення конфігу не має залежати від доступності Telegram API.
async function deleteWebhookBestEffort(token: string): Promise<void> {
  try {
    await fetch(`https://api.telegram.org/bot${token}/deleteWebhook`, {
      method: "POST",
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    // ignore — бот все одно буде видалений з нашого боку
  }
}

// Видаляє Telegram-бота користувача: best-effort deleteWebhook для
// збереженого токена, потім прибирає telegramToken/telegramChatId/
// digestPaused з KV-конфігу. Не чіпає profile/cronKeywords/cronRegions.
export async function deleteBotConfig(uid: string | null): Promise<void> {
  const existing = (await getKvConfig(uid)) ?? {};

  if (existing.telegramToken) {
    await deleteWebhookBestEffort(existing.telegramToken);
  }

  const merged: AppSettings = { ...existing };
  delete merged.telegramToken;
  delete merged.telegramChatId;
  delete merged.digestPaused;

  await kvSetJSON(userKey(uid, "config"), merged);
}
