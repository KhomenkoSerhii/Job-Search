import { describe, expect, it } from "vitest";
import type { DirectJob } from "../types";
import { agreement, parseCsv, sampleForLabels, toCsv, type SheetRow } from "../eval";

const row = (over: Partial<SheetRow>): SheetRow => ({
  id: "1", company: "Acme", title: "Dev", url: "https://x", matcher_kind: "match", matcher_score: "80", label: "", notes: "", ...over,
});

describe("CSV round trip", () => {
  it("quotes commas, quotes and newlines and parses them back", () => {
    const rows = [row({ title: 'Senior "React", Node', notes: "line one\nline two" })];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });

  it("reads Excel's semicolon CSV with a BOM and CRLF", () => {
    expect(parseCsv("﻿id;label\r\n7;fit\r\n\r\n")).toEqual([{ id: "7", label: "fit" }]);
  });
});

describe("sampleForLabels", () => {
  const job = (id: string, kind: "match" | "review" | "skip", closed = false) =>
    ({ id, company: "C", title: "T", url: `https://x/${id}`, closed, match: { kind, score: 50, technologies: [], evidence: [], reason: "" } }) as unknown as DirectJob;
  const jobs = [...["m1", "m2", "m3", "m4"].map((id) => job(id, "match")), ...["r1", "r2"].map((id) => job(id, "review")), job("s", "skip"), job("c", "match", true)];

  it("balances match and review jobs, skips closed and skipped ones, and is reproducible", () => {
    const a = sampleForLabels(jobs, 4, 7);
    expect(a.filter((r) => r.matcher_kind === "match")).toHaveLength(2);
    expect(a.filter((r) => r.matcher_kind === "review")).toHaveLength(2);
    expect(a.map((r) => r.id)).toEqual(sampleForLabels(jobs, 4, 7).map((r) => r.id));
  });

  it("fills from the larger group when one side runs out", () => {
    const ids = sampleForLabels(jobs, 6).map((r) => r.id).sort();
    expect(ids).toEqual(["m1", "m2", "m3", "m4", "r1", "r2"]);
  });
});

describe("agreement", () => {
  it("computes precision, recall and accuracy without maybe labels", () => {
    const result = agreement([
      { id: "a", label: "fit", predictedFit: true, score: 9 },
      { id: "b", label: "fit", predictedFit: false, score: 4 },
      { id: "c", label: "no", predictedFit: true, score: 7 },
      { id: "d", label: "no", predictedFit: false, score: 1 },
      { id: "e", label: "maybe", predictedFit: true, score: 6 },
    ]);
    expect(result.confusion).toEqual({ tp: 1, fp: 1, fn: 1, tn: 1 });
    expect(result).toMatchObject({ labelled: 5, maybe: 1, precision: 0.5, recall: 0.5, accuracy: 0.5, disagreements: ["b", "c"] });
    expect(result.meanScore).toEqual({ fit: 6.5, maybe: 6, no: 4 });
  });

  it("returns null ratios when there is nothing to divide by", () => {
    expect(agreement([]).precision).toBeNull();
  });
});
