// AI-провайдер для /api/ai-score та /api/cover-letter — Groq
// (OpenAI-сумісний chat.completions). Ключ: GROQ_API_KEY, модель:
// AI_SCORE_MODEL (дефолт openai/gpt-oss-120b).
//
// Особливість gpt-oss: модель витрачає частину бюджету на reasoning-токени,
// які повертаються окремим полем `reasoning`, а не в `content`. Тому
// max_completion_tokens треба брати із запасом, інакше finish_reason буде
// "length" з порожнім content.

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

// Groq рахує ліміт токенів за хвилину як input + max_completion_tokens, тому
// завеликий бюджет відповіді дає 413 ще до генерації. На безкоштовному тарифі
// це 8000 TPM для gpt-oss — звідси обрізання описів і кількості вакансій у
// /api/ai-score. Повідомлення Groq про ліміт — сирий JSON, показуємо своє.
export function aiErrorMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : "";
  if (raw.includes("rate_limit_exceeded") || raw.includes("Request too large")) {
    return "Ліміт токенів Groq вичерпано — зачекай хвилину або зменш кількість вакансій";
  }
  return raw || fallback;
}

// Витягує текст відповіді або кидає помилку з причиною обриву. Повертає
// саме content (reasoning ігнорується — це внутрішні роздуми моделі).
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
