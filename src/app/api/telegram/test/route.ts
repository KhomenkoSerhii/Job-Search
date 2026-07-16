import { NextResponse } from "next/server";
import { getUid } from "@/lib/user";
import { getTelegramConfig } from "@/lib/config";

// Тестове повідомлення у бот користувача — щоб одразу перевірити, що
// токен і chat_id збережені правильно.
export async function POST(request: Request): Promise<Response> {
  const uid = getUid(request);
  const tg = await getTelegramConfig(uid);

  if (!tg) {
    return NextResponse.json(
      { error: "Бот не налаштований — збережи токен і chat_id вище" },
      { status: 400 },
    );
  }

  try {
    const r = await fetch(
      `https://api.telegram.org/bot${tg.token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: tg.chatId,
          text: "✅ Тестове повідомлення від Job Search — бот налаштований правильно!",
        }),
        signal: AbortSignal.timeout(15000),
      },
    );
    const data = (await r.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
    };
    if (data.ok !== true) {
      return NextResponse.json(
        { error: data.description || "Telegram відхилив повідомлення" },
        { status: 502 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Не вдалося звʼязатися з Telegram" },
      { status: 502 },
    );
  }
}
