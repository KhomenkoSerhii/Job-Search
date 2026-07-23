import { NextResponse } from "next/server";
import { aiClient, aiModel, aiText, aiErrorMessage, AI_KEY_MISSING } from "@/lib/ai";
import { MAX_AI_JOBS, MAX_AI_DESC_LEN } from "@/lib/ai-limits";
import type { AiScore } from "@/lib/types";
import { getProfile } from "@/lib/config";
import { getUid } from "@/lib/user";
import { checkRateLimit, rateLimitMessage } from "@/lib/ratelimit";

export const maxDuration = 60;

const MAX_JOBS = MAX_AI_JOBS;
const MAX_DESC_LEN = MAX_AI_DESC_LEN;
const MAX_PROFILE_LEN = 2000;

interface AiScoreJobInput {
  url: string;
  title: string;
  company: string;
  locations: string[];
  description?: string;
}

const SCHEMA = {
  type: "object",
  properties: {
    scores: {
      type: "array",
      items: {
        type: "object",
        properties: {
          url: { type: "string" },
          score: { type: "integer" },
          verdict: { type: "string" },
          companyNote: { type: "string" },
        },
        required: ["url", "score", "verdict", "companyNote"],
        additionalProperties: false,
      },
    },
  },
  required: ["scores"],
  additionalProperties: false,
};

export async function POST(request: Request): Promise<Response> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: AI_KEY_MISSING }, { status: 503 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    jobs?: AiScoreJobInput[];
    profile?: string;
  };
  const jobs = (body.jobs ?? []).slice(0, MAX_JOBS).map((j) => ({
    url: j.url,
    title: j.title,
    company: j.company,
    locations: j.locations,
    description: (j.description ?? "").slice(0, MAX_DESC_LEN),
  }));

  if (jobs.length === 0) {
    return NextResponse.json({ scores: [] as AiScore[] });
  }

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

  const rl = await checkRateLimit(request, "ai-score");
  if (!rl.ok) {
    return NextResponse.json({ error: rateLimitMessage() }, { status: 429 });
  }

  const client = aiClient(apiKey);

  try {
    const completion = await client.chat.completions.create({
      model: aiModel(),
      // ~200 токенів на вакансію (url + verdict + companyNote українською)
      // плюс запас на reasoning-токени gpt-oss.
      max_completion_tokens: 300 + jobs.length * 200,
      reasoning_effort: "low",
      messages: [
        {
          role: "system",
          content: `Ти оцінюєш відповідність вакансій профілю кандидата. score 0–10, verdict — 1 коротке речення українською (чому так/red flags). Також повертай companyNote — ОДНЕ коротке речення українською про репутацію компанії (WLB, red flags, загальновідомі факти) на основі загальних знань, приблизно; якщо компанія невідома — порожній рядок "". Оціни КОЖНУ вакансію зі вхідного масиву, url копіюй без змін. Профіль: ${profile}`,
        },
        {
          role: "user",
          content: JSON.stringify(jobs),
        },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: "ai_scores", strict: true, schema: SCHEMA },
      },
    });

    const parsed = JSON.parse(aiText(completion)) as { scores: AiScore[] };
    return NextResponse.json({ scores: parsed.scores });
  } catch (err) {
    return NextResponse.json(
      { error: aiErrorMessage(err, "AI-скоринг не вдався") },
      { status: 502 },
    );
  }
}
