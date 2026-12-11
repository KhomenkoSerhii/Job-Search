import { describe, expect, it } from "vitest";
import type { StatusMap } from "../../types";
import { boardCounts } from "../board-stats";

describe("boardCounts", () => {
  it("counts the Board without hidden jobs, and every stage past «applied» as applied", () => {
    const at = (status: StatusMap[string]["status"]) => ({ status, ts: 1 });
    const map: StatusMap = { a: at("star"), b: at("applied"), c: at("screening"), d: at("interview"), e: at("offer"), f: at("rejected"), g: at("hidden") };
    expect(boardCounts(map)).toEqual({ inBoard: 6, starred: 1, applied: 5, interviews: 2, offers: 1 });
    expect(boardCounts({})).toEqual({ inBoard: 0, starred: 0, applied: 0, interviews: 0, offers: 0 });
  });
});
