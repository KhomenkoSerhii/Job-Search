import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import type { AiScore } from "@/lib/types";
import { getProfile } from "@/lib/config";
import { getUid } from "@/lib/user";
import { checkRateLimit, rateLimitMessage } from "@/lib/ratelimit";

export const maxDuration = 60;

const MAX_JOBS = 25;
const MAX_DESC_LEN = 1200;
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
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "ANTHROPIC_API_KEY не задано" },
      { status: 503 },
    );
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

  const client = new Anthropic({ apiKey });
  const model = process.env.AI_SCORE_MODEL || "claude-opus-4-8";

  try {
    const message = await client.messages.create({
      model,
      max_tokens: 4000,
      system: `Ти оцінюєш відповідність вакансій профілю кандидата. score 0–10, verdict — 1 коротке речення українською (чому так/red flags). Також повертай companyNote — ОДНЕ коротке речення українською про репутацію компанії (WLB, red flags, загальновідомі факти) на основі загальних знань, приблизно; якщо компанія невідома — порожній рядок "". Профіль: ${profile}`,
      messages: [
        {
          role: "user",
          content: JSON.stringify(jobs),
        },
      ],
      output_config: {
        format: { type: "json_schema", schema: SCHEMA },
      },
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

    const parsed = JSON.parse(textBlock.text) as { scores: AiScore[] };
    return NextResponse.json({ scores: parsed.scores });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "AI-скоринг не вдався" },
      { status: 502 },
    );
  }
}
