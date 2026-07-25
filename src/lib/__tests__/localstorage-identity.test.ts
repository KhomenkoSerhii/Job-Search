import { describe, expect, it } from "vitest";
import { parseStable } from "@/hooks/useLocalStorage";

// Regression guard for a real bug: useLocalStorage used to re-parse on every
// render, so consumers got a brand-new object even when nothing had changed.
// Anything keyed on the result (or a nested part of it) then re-fired on every
// render — which broke the Jobs tab's "show more" pagination, because its reset
// effect depends on `state.filters` and so kept snapping back to the first page.
describe("parseStable", () => {
  it("returns the identical object for the same key and raw string", () => {
    const raw = JSON.stringify({ filters: { days: "7" }, view: "all" });
    const a = parseStable("k.identity", raw, null);
    const b = parseStable("k.identity", raw, null);

    expect(a).toBe(b);
  });

  it("keeps nested objects identical too — those are what land in dep arrays", () => {
    const raw = JSON.stringify({ filters: { days: "7" } });
    const a = parseStable<{ filters: object }>("k.nested", raw, { filters: {} });
    const b = parseStable<{ filters: object }>("k.nested", raw, { filters: {} });

    expect(a.filters).toBe(b.filters);
  });

  it("re-parses once the stored string changes", () => {
    const first = parseStable<{ n: number }>("k.change", JSON.stringify({ n: 1 }), { n: 0 });
    const second = parseStable<{ n: number }>("k.change", JSON.stringify({ n: 2 }), { n: 0 });

    expect(first).not.toBe(second);
    expect(second.n).toBe(2);
  });

  it("hands back the caller's own fallback when nothing is stored", () => {
    const fallback = { a: 1 };
    expect(parseStable("k.missing", null, fallback)).toBe(fallback);
  });

  it("does not leak one key's value to another key", () => {
    const raw = JSON.stringify({ shared: true });
    const one = parseStable("k.one", raw, null);
    const two = parseStable("k.two", raw, null);

    expect(one).not.toBe(two);
    expect(two).toEqual({ shared: true });
  });

  it("falls back when the stored string is not valid JSON", () => {
    const fallback = { ok: true };
    expect(parseStable("k.broken", "{not json", fallback)).toBe(fallback);
  });
});
