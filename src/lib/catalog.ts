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
