import { describe, expect, it } from "vitest";
import { navParams, resolveNav } from "../sections";

describe("resolveNav", () => {
  it("defaults to the inbox with its first view", () => {
    expect(resolveNav(null, null)).toEqual({ section: "inbox", view: "matches", resources: false });
    expect(resolveNav("nope", null)).toEqual({ section: "inbox", view: "matches", resources: false });
  });
  it("reads new section URLs and falls back to the section's default view", () => {
    expect(resolveNav("search", "threads")).toEqual({ section: "search", view: "threads", resources: false });
    expect(resolveNav("search", "bogus")).toEqual({ section: "search", view: "google", resources: false });
    expect(resolveNav("board", null)).toEqual({ section: "board", view: null, resources: false });
    // The Board has no sub-views: old ones are dropped.
    expect(resolveNav("board", "applications")).toEqual({ section: "board", view: null, resources: false });
    expect(resolveNav("board", "kanban")).toEqual({ section: "board", view: null, resources: false });
    expect(resolveNav("monitor", "anything")).toEqual({ section: "monitor", view: null, resources: false });
  });
  it.each([
    ["google", "search", "google"],
    ["jobs", "search", "jobs"],
    ["threads", "search", "threads"],
    ["board", "board", null],
    ["apply", "board", null],
    ["direct", "inbox", "matches"],
    ["startups", "inbox", "startups"],
    ["feed", "inbox", "engineering"],
  ])("maps legacy ?tab=%s to %s/%s", (tab, section, view) => {
    expect(resolveNav(tab, null)).toEqual({ section, view, resources: false });
  });
  it.each([["all", "matches"], ["direct", "matches"], ["startups", "startups"], ["feed", "engineering"], ["toString", "matches"]])(
    "maps the old inbox view %s to the %s segment", (view, segment) => {
      expect(resolveNav("inbox", view)).toEqual({ section: "inbox", view: segment, resources: false });
    });
  it("ignores inherited Object.prototype keys as legacy tabs", () => {
    const inboxDefault = { section: "inbox", view: "matches", resources: false };
    expect(resolveNav("constructor", null)).toEqual(inboxDefault);
    expect(resolveNav("toString", null)).toEqual(inboxDefault);
  });
  it("opens the Resources dialog for the legacy resources tab", () => {
    expect(resolveNav("resources", null)).toEqual({ section: "inbox", view: "matches", resources: true });
  });
});

describe("navParams", () => {
  it("writes the section and only a meaningful view", () => {
    expect(navParams("search", "jobs")).toEqual({ tab: "search", view: "jobs" });
    expect(navParams("monitor", "x")).toEqual({ tab: "monitor", view: null });
    expect(navParams("board", "bogus")).toEqual({ tab: "board", view: null });
  });
});
