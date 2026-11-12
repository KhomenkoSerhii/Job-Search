import { describe, expect, it } from "vitest";
import { threadsGoogleQuery, threadsGoogleUrl, threadsSearchUrl } from "../threadsLinks";

const now = new Date("2026-11-06T12:00:00Z");

describe("threadsSearchUrl", () => {
  it("encodes the trimmed query for the Threads search page", () => {
    expect(threadsSearchUrl("  шукаємо frontend ")).toBe(
      "https://www.threads.com/search?q=%D1%88%D1%83%D0%BA%D0%B0%D1%94%D0%BC%D0%BE%20frontend&serp_type=default",
    );
  });

  it("opens the Recent tab on request", () => {
    expect(threadsSearchUrl("react", true)).toBe("https://www.threads.com/search?q=react&serp_type=default&filter=recent");
  });
});

describe("threadsGoogleQuery", () => {
  it("limits results to both Threads domains and the chosen period", () => {
    expect(threadsGoogleQuery("hiring react", "qdr:w", now)).toBe(
      "(site:threads.com OR site:threads.net) hiring react after:2026-10-30",
    );
  });

  it("drops the date filter for an unknown period", () => {
    expect(threadsGoogleQuery("hiring react", "", now)).toBe("(site:threads.com OR site:threads.net) hiring react");
  });

  it("builds a Google URL with Google's own time filter", () => {
    expect(threadsGoogleUrl("react", "qdr:d", now)).toBe(
      "https://www.google.com/search?q=" +
        encodeURIComponent("(site:threads.com OR site:threads.net) react after:2026-11-05") +
        "&tbs=qdr%3Ad",
    );
    expect(threadsGoogleUrl("react", "", now)).not.toContain("tbs=");
  });
});
