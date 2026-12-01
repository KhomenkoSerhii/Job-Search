import { describe, expect, it } from "vitest";
import { dedupeSources, douSlugsById } from "../catalog-sources";

describe("dedupeSources", () => {
  it("keeps the later row but carries over an earlier DOU slug", () => {
    const merged = dedupeSources([
      { id: "a", name: "Capgemini Engineering", dou: "capgemini-engineering" },
      { id: "b", name: "Other", dou: "" },
      { id: "a", name: "Capgemini Engineering Ukraine", dou: "" },
    ]);
    expect(merged).toEqual([
      { id: "a", name: "Capgemini Engineering Ukraine", dou: "capgemini-engineering" },
      { id: "b", name: "Other", dou: "" },
    ]);
  });

  it("prefers the later row's own DOU slug", () => {
    expect(dedupeSources([{ id: "a", dou: "old" }, { id: "a", dou: "new" }])).toEqual([{ id: "a", dou: "new" }]);
  });

  it("leaves rows without a DOU field alone", () => {
    expect(dedupeSources([{ id: "a" }, { id: "a", name: "x" }])).toEqual([{ id: "a", name: "x" }]);
  });
});

describe("douSlugsById", () => {
  it("never replaces a slug with an empty one", () => {
    const slugs = douSlugsById([{ id: "a", dou: "luxoft" }, { id: "a", dou: "" }, { id: "b", dou: "" }]);
    expect(slugs.get("a")).toBe("luxoft");
    expect(slugs.get("b")).toBe("");
  });
});
