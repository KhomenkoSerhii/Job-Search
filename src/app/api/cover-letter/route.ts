import { NextResponse } from "next/server";
import { aiClient, aiModel, aiText, aiErrorMessage, AI_KEY_MISSING } from "@/lib/ai";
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
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: AI_KEY_MISSING }, { status: 503 });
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

  const client = aiClient(apiKey);

  const langName = lang === "uk" ? "українською" : "англійською";

  try {
    const completion = await client.chat.completions.create({
      model: aiModel(),
      // Запас на reasoning-токени gpt-oss (див. коментар у lib/ai.ts).
      max_completion_tokens: 4000,
      reasoning_effort: "low",
      messages: [
        {
          role: "system",
          content:
            `Напиши стислий, конкретний супровідний лист (~200–280 слів) ${langName}, ` +
            `від першої особи, спираючись ВИКЛЮЧНО на профіль кандидата та опис вакансії ` +
            `нижче — не вигадуй досягнень, яких немає в профілі. Пропусти адреси й дати. ` +
            `Заверши коротким закликом до дії. Поверни лише текст листа, без заголовків ` +
            `і пояснень.\n\nПрофіль кандидата: ${profile}`,
        },
        {
          role: "user",
          content: JSON.stringify({ title, company, description, url }),
        },
      ],
    });

    return NextResponse.json({ letter: aiText(completion) });
  } catch (err) {
    return NextResponse.json(
      { error: aiErrorMessage(err, "Генерація супровідного листа не вдалась") },
      { status: 502 },
    );
  }
}
