// Threads only returns search results to signed-in users (an anonymous fetch of
// threads.com/search gets an empty app shell), and logging a server in with a
// personal session would risk that account. So instead of scraping, the tab
// builds links that open in the user's own browser, where they are signed in.

import { ENGINES, afterPart } from "./google-query";

export const THREADS_PRESETS = [
  "шукаємо frontend",
  "вакансія react",
  "шукаємо react розробника",
  "hiring react developer",
  "hiring frontend engineer remote",
] as const;

export function threadsSearchUrl(query: string): string {
  return "https://www.threads.com/search?q=" + encodeURIComponent(query.trim()) + "&serp_type=default";
}

// Threads posts are indexed under both domains; the old one still shows up in results.
export function threadsGoogleQuery(query: string, dateCode: string, now: Date = new Date()): string {
  return ["(site:threads.com OR site:threads.net)", query.trim(), afterPart(dateCode, now)]
    .filter(Boolean)
    .join(" ");
}

export function threadsGoogleUrl(query: string, dateCode: string, now: Date = new Date()): string {
  return ENGINES.google(threadsGoogleQuery(query, dateCode, now));
}
