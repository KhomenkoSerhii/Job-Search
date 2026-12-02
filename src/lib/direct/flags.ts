// Red flags a person would otherwise catch by reading every description:
// gambling and adult products, residency/citizenship requirements outside
// Ukraine (in the text, or a location list with no Ukrainian or European place),
// and unpaid "opportunities". Heuristic keyword rules; a flag is a prompt to
// read, not a verdict, so each one carries the text that triggered it.
import type { DirectJob, JobFlag, JobFlagKind } from "./types.ts";

export type { JobFlag, JobFlagKind };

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

// A location list is flagged only when it names a known place outside Ukraine and
// Europe and nothing inside them; unknown or generic ("Remote", "за кордоном") never is.
const UKRAINE_OR_EUROPE = new RegExp([
  "ukrain", "україн", "київ", "kyiv", "kiev", "львів", "lviv", "харків", "kharkiv", "одес", "odesa", "odessa", "дніпр", "dnipro",
  "вінниц", "vinnyts", "івано", "ivano", "запоріж", "zaporizh", "ужгород", "uzhhorod", "чернівц", "chernivts", "тернопіл", "ternopil",
  "луцьк", "lutsk", "рівне", "rivne", "житомир", "zhytomyr", "черкас", "cherkas", "полтав", "poltav", "хмельниц", "khmelnyts",
  "чернігів", "chernihiv", "миколаїв", "mykolaiv", "суми", "sumy", "краматорськ",
  "europ", "європ", "emea", "poland", "polska", "польщ", "warsaw", "warszawa", "варшав", "krak", "cracow", "краків", "wroc", "вроцлав",
  "lodz", "łódź", "lublin", "ряшів", "rzesz", "germany", "deutschland", "berlin", "munich", "münchen", "hamburg", "united kingdom", "london",
  "england", "ireland", "dublin", "spain", "españa", "barcelona", "madrid", "valencia", "portugal", "lisbon", "porto(?! alegre)", "france", "paris",
  "netherlands", "amsterdam", "belgium", "brussels", "luxembourg", "switzerland", "zurich", "zürich", "geneva", "austria", "vienna", "italy",
  "milan", "rome", "czech", "prague", "praha", "slovakia", "словаччин", "bratislava", "братислав", "hungary", "budapest", "romania", "bucharest",
  "bulgaria", "sofia", "croatia", "zagreb", "slovenia", "ljubljana", "maribor", "serbia", "belgrade", "beograd", "novi sad", "bosnia",
  "sarajevo", "banja luka", "montenegro", "albania", "macedonia", "skopje", "greece", "athens", "cyprus", "limassol", "malta", "estonia",
  "tallinn", "latvia", "riga", "lithuania", "vilnius", "finland", "helsinki", "sweden", "stockholm", "norway", "oslo", "denmark",
  "copenhagen", "moldova", "chisinau", "gibraltar",
].join("|"), "i");
const ELSEWHERE = new RegExp("\\b(?:" + [
  "united states", "america", "new york", "california", "san francisco", "seattle", "bellevue", "torrance", "boston", "austin", "chicago",
  "canada", "toronto", "vancouver", "montreal", "india", "bangalore", "bengaluru", "hyderabad", "pune", "chennai", "gurugram", "gurgaon", "noida", "mumbai", "delhi",
  "latam", "latin america", "argentin", "buenos aires", "rosario", "colombia", "bogot", "brazil", "brasil", "uruguay", "montevideo",
  "mexico", "chile", "egypt", "south africa", "pretoria", "turkey", "türkiye", "istanbul", "izmir", "armenia", "israel", "tel aviv",
  "philippines", "vietnam", "singapore", "australia", "sydney", "melbourne", "japan", "tokyo", "taiwan", "taipei", "korea", "seoul", "hong kong", "china", "pittsburgh", "denver", "atlanta", "dallas", "los angeles", "washington", "dubai", "emirates", "nigeria", "kenya", "pakistan",
].join("|") + ")|\\bremote\\.(?:us|ca|in|ar|co|br|mx|cl)\\b", "i");
// Country codes only in capitals, so "us" or "tr" inside ordinary words never match.
const UKRAINE_OR_EUROPE_CODE = /\b(?:UA|EU|UK|CET)\b/;
const ELSEWHERE_CODE = /\b(?:US|USA|TR|NYC|AMER)\b/;
// "Boulder, CO". Codes that are also European countries (DE, AL, MD, ME, MT) are left out.
const US_STATE = /,\s?(?:AK|AZ|AR|CA|CO|CT|DC|FL|GA|HI|IA|ID|IL|IN|KS|KY|LA|MA|MI|MN|MO|MS|NC|ND|NE|NH|NJ|NM|NV|NY|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VA|VT|WA|WI|WV|WY)\b/;
const EVERYWHERE = /\b(?:worldwide|world[- ]wide|anywhere|global(?:ly)?)\b/i;

/** Whether a location list names a place in Ukraine or Europe (or the whole world), only places elsewhere, or neither. */
export function placeOf(locations: string[]): "inside" | "outside" | null {
  const places = locations.join("; ");
  if (UKRAINE_OR_EUROPE.test(places) || UKRAINE_OR_EUROPE_CODE.test(places) || EVERYWHERE.test(places)) return "inside";
  return ELSEWHERE.test(places) || ELSEWHERE_CODE.test(places) || US_STATE.test(places) ? "outside" : null;
}

// Residency wording is fine when it already includes Ukraine or a wider region.
const ALLOWED_REGION = /ukrain|україн|украин|europe|європ|emea|anywhere|worldwide/i;
const SENTENCE_END = /[.!?\n]/;

function sentenceAround(text: string, start: number, end: number): string {
  let from = start, to = end;
  while (from > 0 && start - from < 200 && !SENTENCE_END.test(text[from - 1])) from--;
  while (to < text.length && to - end < 200 && !SENTENCE_END.test(text[to])) to++;
  return text.slice(from, to).replace(/\s+/g, " ").trim();
}

/** Stored flags when present; recomputed only for jobs without them (old MCP data). */
export const flagsOf = (job: Pick<DirectJob, "title" | "company" | "flags"> & { description?: string; locations?: string[] }): JobFlag[] =>
  job.flags ?? jobFlags({ ...job, description: job.description ?? "" });

export function jobFlags(job: Pick<DirectJob, "title" | "company" | "description"> & { locations?: string[] }): JobFlag[] {
  const text = `${job.title}\n${job.company}\n${job.description}`;
  const flags: JobFlag[] = [];
  for (const { kind, re } of RULES) {
    const m = re.exec(text);
    if (!m) continue;
    const evidence = sentenceAround(text, m.index, m.index + m[0].length);
    if (kind === "location" && ALLOWED_REGION.test(evidence)) continue;
    flags.push({ kind, evidence });
  }
  const locations = job.locations ?? [];
  if (!flags.some((f) => f.kind === "location") && placeOf(locations) === "outside") {
    flags.push({ kind: "location", evidence: `Локації: ${locations.join("; ")}` });
  }
  return flags;
}
