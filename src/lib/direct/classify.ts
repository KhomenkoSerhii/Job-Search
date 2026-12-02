import profile from "../../../research/ua-companies/matching-profile.json" with { type: "json" };
import { AI_NATIVE, isAiNative } from "./ai-native.ts";
import { placeOf } from "./flags.ts";
import type { JobClass, JobFlag, JobRole, Region, Salary, Seniority } from "./types.ts";

// Regex classification of a vacancy for the Feed. Pure and total: anything it
// cannot tell is null/empty, never an exception, so it can never fail a scan.

const NOT_ENGINEERING =
  /\b(manager|recruiter|director|head of|designer|product owner|sales|marketing|account|qa|quality|tester|testing|devops|sre|site reliability|data (?:engineer|scientist|analyst)|analyst|support|writer|layout|rtl|asic|fpga|analog|hardware)\b/i;

const ROLE_RULES: [JobRole, RegExp][] = [
  ["fullstack", /full[ -]?stack/i],
  ["mobile", /\b(ios|android|mobile|react[ .-]?native|flutter|swift)\b/i],
  ["frontend", /front[ -]?end|\bUI (?:engineer|developer)\b/i],
  ["backend", /back[ -]?end|server[ -]side/i],
  ["frontend", /\b(react|angular|vue|svelte|next\.?js|javascript|typescript|web (?:developer|engineer))\b/i],
  ["backend", /\b(node(?:\.?js)?|python|java|golang|ruby|rails|php|scala|elixir|rust|kotlin)\b|(?:^|[^a-z0-9])(?:c#|\.net)(?![a-z0-9])/i],
  ["general", /\b(software|application|platform|product|AI)\s+(engineer|developer)\b|\b(AI|LLM)[- ]native\b.*\bengineer\b|\b(developer|programmer)\b/i],
];

const SENIORITY_RULES: [Seniority, RegExp][] = [
  ["lead", /\b(lead|staff|principal|head|architect)\b/i],
  ["senior", /\b(senior|sr)\b\.?/i],
  ["junior", /\b(junior|jr|intern|trainee|graduate|entry[ -]level)\b/i],
  ["mid", /\b(middle|mid(?:-level)?|intermediate)\b/i],
];

const REGION_RULES: [Region, RegExp][] = [
  ["worldwide", /\b(anywhere|worldwide|world-wide|globally|any (?:location|country|time ?zone))\b/i],
  ["europe", /\b(europe|european)\b|\bEU\b|\b(?:CET|CEST|EET|EEST)\b|\bGMT\s?[+±]\s?[0-3]\b/],
  ["europe", /\b(europe|european)\b/i],
  ["emea", /\bEMEA\b/i],
  ["ukraine", /\b(ukraine|kyiv|kiev|lviv|kharkiv|odesa|odessa|dnipro)\b|україн/i],
  ["uk", /\bunited kingdom\b/i],
  ["uk", /\bUK\b/],
  ["us", /\bunited states\b/i],
  ["us", /\b(?:USA|US)\b|\bU\.S\./],
  ["latam", /\b(latam|latin america|south america)\b/i],
  ["americas", /\b(americas|north america|canada|mexico|brazil|latam|latin america|south america)\b/i],
  ["apac", /\b(apac|asia|australia|india|singapore|japan)\b/i],
];
const OPEN: Region[] = ["worldwide", "europe", "emea", "ukraine"];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const EXTRA_STACK = ["Python", "Golang", "Java", "Kotlin", "Swift", "C#", ".NET", "PHP", "Ruby", "Rust", "Scala", "Vue", "Angular", "Svelte", "React Native", "Flutter", "AWS", "GCP", "Azure", "PostgreSQL", "MySQL", "Kubernetes", "Docker"];
const aliases: Record<string, string[]> = profile.technology_aliases;
const STACK = [...new Set([...Object.values(profile.technologies).flat(), ...EXTRA_STACK])].map((name) => ({
  name,
  re: new RegExp(`(?:^|[^a-z0-9])(?:${[name, ...(aliases[name] ?? [])].map(escape).join("|")})(?=$|[^a-z0-9])`, "i"),
}));

const CURRENCY: Record<string, Salary["currency"]> = { $: "USD", usd: "USD", "€": "EUR", eur: "EUR", "£": "GBP", gbp: "GBP", pln: "PLN", "zł": "PLN", uah: "UAH", "₴": "UAH" };
// Each number is followed by NUM_END so it can never be cut short by backtracking
// ("$150M" must not become "$15"): no further digit and no magnitude suffix.
const NUM_END = String.raw`(?!\d|\s?(?:m|mm|b|bn|million|billion)\b)`;
const CUR = String.raw`(?:[$€£₴]|\b(?:USD|EUR|GBP|PLN|UAH)\b)`;
const NUM = String.raw`(\d[\d,.\s]*\d|\d)`;
const SALARY = new RegExp(
  `(${CUR})\\s?${NUM}\\s?(k)?${NUM_END}(?:\\s?(?:-|–|—|to)\\s?${CUR}?\\s?${NUM}\\s?(k)?${NUM_END})?(?:\\s*(?:\\/|per|a|an)\\s*(year|yr|annum|month|mo|hour|hr)\\b)?`,
  "gi",
);
const SALARY_HINT = /salary|compensation|\bpay\b|per (?:year|month|hour)|\/(?:year|yr|month|mo|hour|hr)/i;

function amount(raw: string | undefined, k: string | undefined): number | null {
  if (!raw) return null;
  // "120,000", "120.000" and "90 000" are thousands separators; "4.5" stays a decimal.
  const value = Number(raw.replace(/[\s,.](?=\d{3}(?!\d))/g, "").replace(",", "."));
  if (!Number.isFinite(value)) return null;
  return k ? value * 1000 : value;
}

function salaryOf(text: string): Salary | null {
  let first: Salary | null = null;
  for (const m of text.matchAll(SALARY)) {
    let min = amount(m[2], m[3]);
    // The min's k carries over to a bare max ("120k-150") but not to a full amount ("120k - 150,000").
    const bareMax = amount(m[4], undefined);
    let max = m[5] || bareMax === null || bareMax >= 1000 ? amount(m[4], m[5]) : amount(m[4], m[3]);
    // "$80-120k": the k applies to both ends.
    if (min !== null && max !== null && !m[3] && m[5] && min < 1000) min *= 1000;
    // Implausible range ("$120k - $150,000" misread): drop the max.
    if (min !== null && max !== null && (max < min || max > 10 * min)) max = null;
    if (min === null || min < 15) continue;
    const unit = m[6]?.toLowerCase();
    const period: Salary["period"] =
      unit === "hour" || unit === "hr" ? "hour" : unit === "month" || unit === "mo" ? "month" : unit ? "year" : min < 500 ? "hour" : min < 20000 ? "month" : "year";
    const salary: Salary = { min, max, currency: CURRENCY[m[1].toLowerCase()] ?? "USD", period };
    const near = text.slice(Math.max(0, m.index - 40), m.index) + m[0];
    if (SALARY_HINT.test(near)) return salary;
    first ??= salary;
  }
  return first;
}

export function classifyJob(input: { title: string; description: string; locations: string[]; flags?: JobFlag[] }): JobClass {
  const { title, description, locations, flags = [] } = input;
  const role = NOT_ENGINEERING.test(title) ? null : (ROLE_RULES.find(([, re]) => re.test(title))?.[0] ?? null);
  const seniority = SENIORITY_RULES.find(([, re]) => re.test(title))?.[0] ?? null;
  const where = `${locations.join(" | ")} ${description}`;
  const regions = [...new Set(REGION_RULES.filter(([, re]) => re.test(where)).map(([region]) => region))];
  // The location list and flags outrank the description, where "customers worldwide" says nothing about hiring.
  const place = placeOf(locations);
  const openToUa =
    place === "outside" || flags.some((f) => f.kind === "location")
      ? false
      : place === "inside" || regions.some((r) => OPEN.includes(r))
        ? true
        : regions.length
          ? false
          : null;
  const stack = STACK.filter((t) => t.re.test(`${title}. ${description}`)).map((t) => t.name);
  if (isAiNative(title, description)) stack.unshift(AI_NATIVE);
  return { role, seniority, regions, openToUa, salary: salaryOf(description), stack };
}
