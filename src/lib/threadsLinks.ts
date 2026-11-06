// Threads only returns search results to signed-in users (an anonymous fetch of
// threads.com/search gets an empty app shell), and logging a server in with a
// personal session would risk that account. So instead of scraping, the tab
// builds links that open in the user's own browser, where they are signed in.

import { ENGINES, QDR_DAYS, afterPart } from "./google-query";

export const THREADS_PRESETS = [
  "шукаємо frontend",
  "вакансія react",
  "шукаємо react розробника",
  "шукаємо fullstack",
  "вакансія full stack",
  "шукаємо product engineer",
  "вакансія next.js",
  "hiring react developer",
  "hiring frontend engineer remote",
  "hiring full stack engineer",
  "hiring product engineer",
  "hiring AI engineer typescript",
  "hiring next.js developer",
] as const;

// Threads itself has no date filter; the "Recent" tab (filter=recent) sorts newest first.
export function threadsSearchUrl(query: string, recent = false): string {
  return "https://www.threads.com/search?q=" + encodeURIComponent(query.trim()) + "&serp_type=default" + (recent ? "&filter=recent" : "");
}

// Threads posts are indexed under both domains; the old one still shows up in results.
export function threadsGoogleQuery(query: string, dateCode: string, now: Date = new Date()): string {
  return ["(site:threads.com OR site:threads.net)", query.trim(), afterPart(dateCode, now)]
    .filter(Boolean)
    .join(" ");
}

// after: only has day precision and follows the indexing date, so the URL also sets
// Google's own time filter (tbs=qdr:d / qdr:w / qdr:m) for a real "past 24 hours".
export function threadsGoogleUrl(query: string, dateCode: string, now: Date = new Date()): string {
  const url = ENGINES.google(threadsGoogleQuery(query, dateCode, now));
  return QDR_DAYS[dateCode] ? `${url}&tbs=${encodeURIComponent(dateCode)}` : url;
}
