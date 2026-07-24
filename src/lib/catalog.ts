// Curated company packs (SPEC-phase8 B7). Every slug below was verified live
// with curl right before shipping (ashby: posting-api returns jobs.length>0,
// greenhouse: boards-api /jobs non-empty, lever: /v0/postings?mode=json
// non-empty array, workable: widget accounts endpoint has jobs.length>0).
// Re-verify periodically — ATS boards get renamed/retired over time.
export interface CompanyPack {
  id: string;
  labelKey: string;
  lines: string[];
}

export const COMPANY_PACKS: CompanyPack[] = [
  {
    // Українські / UA-founded продуктові компанії на підтримуваних ATS.
    // Перевірено live (див. probe у scratchpad) — усі повертають jobs>0.
    // Флагмани зі своїми career-сайтами (Grammarly, MacPaw, Uklon, Monobank,
    // YouScan, Netpeak, Boosta) сюди не входять — їх ATS-API не віддає;
    // фронтенд-вакансії з них ловить борд-джерело DOU (галочка DOU нижче).
    id: "uaProduct",
    labelKey: "catalog.pack.uaProduct",
    lines: [
      "lever:ajax",
      "ashby:preply",
      "ashby:solidgate",
      "ashby:restream",
      "ashby:genesis",
      "ashby:headway",
      "ashby:universe",
      "ashby:obrio",
      "ashby:holywater",
      "lever:people-ai",
      "workable:laba",
      "greenhouse:gitlab",
      "greenhouse:pandadoc",
      "lever:airslate",
      "lever:verygoodsecurity",
    ],
  },
  {
    // Українські IT-послуги / аутсорс (Clutch-стиль). Знайдено офлайн-детектом
    // ATS по великому списку UA-компаній (scratchpad/enrich.mjs) — усі
    // повертають jobs>0. N-iX особливо багатий на фронтенд (React+Next.js).
    id: "uaServices",
    labelKey: "catalog.pack.uaServices",
    lines: [
      "greenhouse:nix",
      "workable:devpro",
      "lever:eleks",
      "lever:intellias",
      "greenhouse:innovecs",
      "greenhouse:symphony",
      "greenhouse:railsware",
      "smartrecruiters:Sigmasoftware",
    ],
  },
  {
    // UA-friendly глобальні продукти, що активно наймають remote з України.
    id: "uaFriendly",
    labelKey: "catalog.pack.uaFriendly",
    lines: [
      "lever:binance",
      "greenhouse:remotecom",
      "ashby:ramp",
      "greenhouse:turing",
      "lever:toptal",
      "ashby:andela",
      "ashby:sift",
    ],
  },
  {
    id: "euRemote",
    labelKey: "catalog.pack.euRemote",
    lines: [
      "ashby:supabase",
      "ashby:elevenlabs",
      "ashby:posthog",
      "ashby:watershed",
      "ashby:substack",
      "greenhouse:gitlab",
      "greenhouse:discord",
      "lever:spotify",
      "lever:ro",
      "workable:netguru",
      "workable:infinum",
    ],
  },
  {
    id: "aiCompanies",
    labelKey: "catalog.pack.aiCompanies",
    lines: [
      "ashby:openai",
      "ashby:cohere",
      "ashby:deepgram",
      "ashby:perplexity",
      "ashby:harvey",
      "ashby:sierra",
      "ashby:decagon",
      "ashby:baseten",
      "ashby:modal",
      "ashby:lambda",
      "ashby:suno",
      "ashby:writer",
      "ashby:synthesia",
    ],
  },
  {
    id: "greatStartups",
    labelKey: "catalog.pack.greatStartups",
    lines: [
      "greenhouse:stripe",
      "greenhouse:databricks",
      "greenhouse:figma",
      "greenhouse:coinbase",
      "greenhouse:robinhood",
      "greenhouse:airbnb",
      "greenhouse:pinterest",
      "greenhouse:asana",
      "greenhouse:duolingo",
      "greenhouse:twilio",
      "ashby:ramp",
      "ashby:notion",
      "ashby:clickup",
      "lever:palantir",
      "lever:binance",
    ],
  },
];
