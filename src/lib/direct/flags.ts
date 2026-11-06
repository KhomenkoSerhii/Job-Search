// Red flags a person would otherwise catch by reading every description:
// gambling and adult products, residency/citizenship requirements outside
// Ukraine, and unpaid "opportunities". Heuristic keyword rules; a flag is a
// prompt to read, not a verdict, so each one carries the text that triggered it.
import type { DirectJob } from "./types";

export type JobFlagKind = "gambling" | "adult" | "location" | "unpaid";
export interface JobFlag { kind: JobFlagKind; evidence: string }

export const FLAG_LABELS: Record<JobFlagKind, string> = {
  gambling: "Гемблінг",
  adult: "Адалт",
  location: "Обмеження локації",
  unpaid: "Без оплати",
};

const RULES: { kind: JobFlagKind; re: RegExp }[] = [
  { kind: "gambling", re: /\b(i-?gaming|casinos?|sportsbook|sports betting|betting|gambling|bookmakers?|poker|lottery)\b|казино|азартн|гемблінг|гемблинг|беттінг|беттинг|букмекер|лотере/i },
  { kind: "adult", re: /\b(adult (content|entertainment|industry)|onlyfans|webcam (models?|platform)|nsfw)\b|адалт|вебкам|контент для дорослих/i },
  { kind: "location", re: /\b(must|should|need to|required to) (be )?(based|located|resid(e|ing)|living) in\b|\b(only|exclusively) (candidates |applicants )?(based|located|residing) in\b|\bU\.?S\.? citizen(ship)?\b|\bgreen card\b|\bsecurity clearance\b|\bauthori[sz]ed to work in the (US|U\.S\.|United States|UK)\b|\brelocation (is )?(required|mandatory)\b|релокаці\S* (обов|необхідн)/i },
  { kind: "unpaid", re: /\b(unpaid (position|role|internship)|on a volunteer basis|equity[- ]only|no salary)\b|працюють безоплатно|на волонтерських засадах|без оплати праці/i },
];

// Residency wording is fine when it already includes Ukraine or a wider region.
const ALLOWED_REGION = /ukrain|україн|украин|europe|європ|emea|anywhere|worldwide/i;
const SENTENCE_END = /[.!?\n]/;

function sentenceAround(text: string, start: number, end: number): string {
  let from = start, to = end;
  while (from > 0 && start - from < 200 && !SENTENCE_END.test(text[from - 1])) from--;
  while (to < text.length && to - end < 200 && !SENTENCE_END.test(text[to])) to++;
  return text.slice(from, to).replace(/\s+/g, " ").trim();
}

export function jobFlags(job: Pick<DirectJob, "title" | "company" | "description">): JobFlag[] {
  const text = `${job.title}\n${job.company}\n${job.description}`;
  const flags: JobFlag[] = [];
  for (const { kind, re } of RULES) {
    const m = re.exec(text);
    if (!m) continue;
    const evidence = sentenceAround(text, m.index, m.index + m[0].length);
    if (kind === "location" && ALLOWED_REGION.test(evidence)) continue;
    flags.push({ kind, evidence });
  }
  return flags;
}
