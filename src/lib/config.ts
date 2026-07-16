// Конфіг Telegram-бота: налаштування, збережені користувачем через UI
// (KV `jss:config`, тип AppSettings), мають пріоритет над env — env-змінні
// працюють як дефолт. Без KV і без env — null. Помилка KV (мережа/таймаут)
// не має валити виклик — просто фолбек на env (або null).

import type { AppSettings, SettingsStatus } from "@/lib/types";
import { kvEnabled, kvGetJSON, kvSetJSON } from "@/lib/kv";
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
  const ai = Boolean(process.env.ANTHROPIC_API_KEY);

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

  await kvSetJSON(userKey(uid, "config"), merged);
}
