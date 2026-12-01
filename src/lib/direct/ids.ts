import { createHash } from "node:crypto";
export const idFor = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 24);
export const canonical = (value: string) => { const u = new URL(value); u.hash = ""; for (const k of [...u.searchParams.keys()]) if (/^(utm_|from$|source$)/.test(k)) u.searchParams.delete(k); return u.href.replace(/\/$/, ""); };
/** Public board URL of an ATS source ("lever:slug"); SmartRecruiters is the fallback platform. */
export const atsUrl = (ats: string) => {
  const [platform, slug] = ats.split(":");
  return platform === "lever" ? `https://jobs.lever.co/${slug}` : platform === "ashby" ? `https://jobs.ashbyhq.com/${slug}` : platform === "greenhouse" ? `https://job-boards.greenhouse.io/${slug}` : platform === "workable" ? `https://apply.workable.com/${slug}` : `https://careers.smartrecruiters.com/${slug}`;
};
/** A DOU category feed (jobs.dou.ua/vacancies/feeds/?category=…); kept here so scan-core stays free of network code. */
export const isDouCategoryUrl = (url: string): boolean => {
  try {
    const u = new URL(url);
    return u.hostname === "jobs.dou.ua" && u.pathname === "/vacancies/feeds/" && u.searchParams.has("category");
  } catch {
    return false;
  }
};
