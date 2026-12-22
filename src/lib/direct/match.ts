import profile from "../../../research/ua-companies/matching-profile.json" with { type: "json" };
import { aiNativeTitle } from "./ai-native.ts";
import type { DirectMatch } from "./types.ts";
const escape = (s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
const groups = Object.values(profile.technologies).flat();
const aliases:Record<string,string[]> = profile.technology_aliases;
const terms = groups.map(name=>({name,re:new RegExp(`(?:^|[^a-z0-9])(?:${[name,...(aliases[name]||[])].map(escape).join("|")})(?=$|[^a-z0-9])`,"i")}));
// An AI-native title only counts with the CV's own stack; a title naming another one stays out.
const CV_STACK=/\b(?:typescript|javascript|react(?:\.js|js)?|next\.?js|node(?:\.?js)?)\b/i;
const OTHER_STACK=/\b(?:python|java|kotlin|php|go|golang|ruby|rails|rust|scala|elixir|vue(?:\.js)?|angular|flutter|ios|android|mobile|wordpress)\b|(?:^|[^a-z0-9])(?:c#|c\+\+|\.net)/i;
// Founding, product and full-stack engineers build the whole product: the title plus the CV's stack is enough,
// without a sentence about frontend. React is case-sensitive ("react quickly"); plain JavaScript says too little.
const PRODUCT_ROLE=/\bfounding\b|\bproduct (?:engineer(?:ing)?|developer)\b|\bfull[ \u2011-]?stack\b/i;
const PRODUCT_STACK=/\b(?:TypeScript|typescript|React(?:\.js|JS)?(?![ .-]*Native)|Next\.?js|NextJS|Node(?:\.?js|JS)?)\b/;
const WEAK=/nice.to.have|bonus|optional|plus|familiarity|exposure/i;
const JAVA_TITLE=/\bjava\b/i;
const NOT_ROLE=/manager|recruiter|director|head of|product owner|designer/i;
export function matchJob(title:string, description:string):DirectMatch {
  const text=`${title}. ${description}`;
  const technologies=terms.filter(t=>t.re.test(text)).map(t=>t.name);
  const webText=text.replace(/react[ .-]*native/ig,"");
  const react=/\breact(?:\.js|js)?\b|\bnext(?:\.js|js)\b/i.test(webText);
  const frontTitle=/front[ -]?end|\bUI\b|web (?:developer|engineer)/i.test(title);
  const engineering=/engineer|developer|розробник|інженер/i.test(title);
  const sentences=description.split(/(?<=[.!?;])\s+|\n+/).filter(Boolean);
  const frontendEvidence=sentences.filter(s=>/front[ -]?end|user interface|\bUI\b|client[ -]side/i.test(s) && /build|develop|implement|own|architect|work|створ|розроб/i.test(s));
  const evidence=sentences.filter(s=>/\breact\b|\bnext\.js\b/i.test(s)).slice(0,2).map(s=>s.slice(0,400));
  const nativeOnly=/react[ .-]*native/i.test(title) && !/web|front[ -]?end/i.test(title);
  const weakOnly=evidence.length>0 && evidence.every(s=>WEAK.test(s));
  let kind:DirectMatch["kind"]="skip",reason="Немає достатньої React frontend-відповідності";
  if(NOT_ROLE.test(title)) {kind="skip";reason="Роль поза розробкою frontend";}
  else if(JAVA_TITLE.test(title)) {kind="skip";reason="Java у назві вакансії";}
  else if(nativeOnly) {kind="review";reason="React Native: перевірити, чи є web frontend";}
  else if(react && (frontTitle || engineering && frontendEvidence.length>0) && !weakOnly) {kind="match";reason=frontTitle?"React / Next.js frontend-роль":"React та явні обов’язки з розробки frontend";}
  else if(frontTitle || react && engineering) {kind="review";reason="Потрібно уточнити стек або частку frontend";}
  if(kind!=="match" && !nativeOnly && aiNativeTitle(title) && !OTHER_STACK.test(title) && !NOT_ROLE.test(title)) {
    const ours=CV_STACK.test(text);
    if(ours || kind==="skip"){kind=ours?"match":"review";reason=ours?"AI-native роль із твоїм стеком (TypeScript / Node.js / React)":"AI-native роль: потрібно уточнити стек";}
    if(ours && !evidence.length) evidence.push(...sentences.filter(s=>CV_STACK.test(s)).slice(0,2).map(s=>s.slice(0,400)));
  }
  if(kind!=="match" && !nativeOnly && engineering && PRODUCT_ROLE.test(title) && !OTHER_STACK.test(title) && !NOT_ROLE.test(title)) {
    const stack=[title,...sentences].filter(s=>PRODUCT_STACK.test(s) && !WEAK.test(s));
    if(stack.length){kind="match";reason="Founding / product / full-stack роль із твоїм стеком (TypeScript / Node.js / React)";if(!evidence.length)evidence.push(...stack.slice(0,2).map(s=>s.slice(0,400)));}
  }
  return {kind,score:kind==="skip"?0:Math.min(100,(kind==="match"?65:25)+technologies.length*2),technologies,evidence:[...evidence,...frontendEvidence.slice(0,1).map(s=>s.slice(0,400))],reason};
}
export function arrangement(text:string): "remote"|"hybrid"|"office"|"unknown" {
 if(/\bhybrid\b|гібрид/i.test(text))return "hybrid";
 if(/not remote|no remote|on[ -]?site|office.only/i.test(text))return "office";
 if(/\bremote\b|віддален|дистанційн/i.test(text))return "remote";
 return "unknown";
}
