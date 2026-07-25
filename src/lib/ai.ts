// AI provider for /api/ai-score and /api/cover-letter — Groq
// (OpenAI-compatible chat.completions). Key: GROQ_API_KEY, model:
// AI_SCORE_MODEL (default openai/gpt-oss-120b).
//
// gpt-oss quirk: the model spends part of its budget on reasoning tokens,
// which are returned in a separate `reasoning` field, not in `content`. So
// max_completion_tokens must be set generously, otherwise finish_reason is
// "length" with empty content.

import Groq from "groq-sdk";

export const DEFAULT_AI_MODEL = "openai/gpt-oss-120b";

export function aiEnabled(): boolean {
  return Boolean(process.env.GROQ_API_KEY);
}

export function aiModel(): string {
  return process.env.AI_SCORE_MODEL || DEFAULT_AI_MODEL;
}

export function aiClient(apiKey: string): Groq {
  return new Groq({ apiKey });
}

export const AI_KEY_MISSING = "GROQ_API_KEY не задано";

// Groq counts the per-minute token limit as input + max_completion_tokens, so
// an oversized response budget returns 413 before generation. On the free tier
// that's 8000 TPM for gpt-oss — hence the description and job-count truncation
// in /api/ai-score. Groq's limit message is raw JSON, so we show our own.
export function aiErrorMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : "";
  if (raw.includes("rate_limit_exceeded") || raw.includes("Request too large")) {
    return "Ліміт токенів Groq вичерпано — зачекай хвилину або зменш кількість вакансій";
  }
  return raw || fallback;
}

// Extracts the response text or throws with the reason it was cut off. Returns
// the content specifically (reasoning is ignored — it's the model's internal thoughts).
export function aiText(completion: Groq.Chat.ChatCompletion): string {
  const choice = completion.choices[0];
  if (!choice) throw new Error("Модель не повернула жодного варіанту відповіді");

  if (choice.finish_reason !== "stop") {
    throw new Error(
      `Модель не завершила відповідь коректно (finish_reason: ${choice.finish_reason})`,
    );
  }

  const text = choice.message?.content?.trim();
  if (!text) throw new Error("Модель повернула порожню відповідь");

  return text;
}
