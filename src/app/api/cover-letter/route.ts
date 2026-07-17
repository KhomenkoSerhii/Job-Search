import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { getProfile } from "@/lib/config";
import { getUid } from "@/lib/user";
import { checkRateLimit, rateLimitMessage } from "@/lib/ratelimit";

export const maxDuration = 60;

const MAX_DESC_LEN = 3000;
const MAX_PROFILE_LEN = 2000;

interface CoverLetterBody {
  title?: string;
  company?: string;
  description?: string;
  url?: string;
  lang?: "uk" | "en";
  profile?: string;
}

export async function POST(request: Request): Promise<Response> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "ANTHROPIC_API_KEY не задано" },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as CoverLetterBody;

  const uid = getUid(request);
  let profile = (body.profile ?? "").trim().slice(0, MAX_PROFILE_LEN);
  if (!profile) {
    profile = (await getProfile(uid)) ?? "";
  }
  if (!profile) {
    return NextResponse.json(
      { error: "Заповни профіль кандидата в налаштуваннях (⚙️)" },
      { status: 400 },
    );
  }

  const title = body.title ?? "";
  const company = body.company ?? "";
  const description = (body.description ?? "").slice(0, MAX_DESC_LEN);
  const url = body.url ?? "";
  const lang: "uk" | "en" = body.lang === "uk" ? "uk" : "en";

  const rl = await checkRateLimit(request, "cover-letter");
  if (!rl.ok) {
    return NextResponse.json({ error: rateLimitMessage() }, { status: 429 });
  }

  const client = new Anthropic({ apiKey });
  const model = process.env.AI_SCORE_MODEL || "claude-opus-4-8";

  const langName = lang === "uk" ? "українською" : "англійською";

  try {
    const message = await client.messages.create({
      model,
      max_tokens: 2000,
      system:
        `Напиши стислий, конкретний супровідний лист (~200–280 слів) ${langName}, ` +
        `від першої особи, спираючись ВИКЛЮЧНО на профіль кандидата та опис вакансії ` +
        `нижче — не вигадуй досягнень, яких немає в профілі. Пропусти адреси й дати. ` +
        `Заверши коротким закликом до дії. Поверни лише текст листа, без заголовків ` +
        `і пояснень.\n\nПрофіль кандидата: ${profile}`,
      messages: [
        {
          role: "user",
          content: JSON.stringify({ title, company, description, url }),
        },
      ],
    });

    if (message.stop_reason !== "end_turn") {
      return NextResponse.json(
        { error: `Модель не завершила відповідь коректно (stop_reason: ${message.stop_reason})` },
        { status: 502 },
      );
    }

    const textBlock = message.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      return NextResponse.json(
        { error: "Модель не повернула текстовий блок" },
        { status: 502 },
      );
    }

    return NextResponse.json({ letter: textBlock.text.trim() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Генерація супровідного листа не вдалась" },
      { status: 502 },
    );
  }
}
