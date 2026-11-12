// Prompt and response schema for AI job scoring, shared by /api/ai-score and the
// offline evaluation (scripts/direct/eval.mjs), so the eval measures the exact
// prompt the app uses. No runtime imports: plain Node loads it via type stripping.

export const SCORE_SCHEMA = {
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

export function scoreSystemPrompt(profile: string): string {
  return `Ти оцінюєш відповідність вакансій профілю кандидата. score 0–10, verdict — 1 коротке речення українською (чому так/red flags). Також повертай companyNote — ОДНЕ коротке речення українською про репутацію компанії (WLB, red flags, загальновідомі факти) на основі загальних знань, приблизно; якщо компанія невідома — порожній рядок "". Оціни КОЖНУ вакансію зі вхідного масиву, url копіюй без змін. Профіль: ${profile}`;
}

// ~200 tokens per job (url + verdict + companyNote in Ukrainian) plus headroom
// for gpt-oss reasoning tokens.
export function scoreMaxTokens(jobCount: number): number {
  return 300 + jobCount * 200;
}
