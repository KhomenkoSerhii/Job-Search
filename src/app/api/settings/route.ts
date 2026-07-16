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

  const status = await getSettingsStatus(uid);
  return NextResponse.json(status);
}
