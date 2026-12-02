import { describe, expect, it } from "vitest";
import { scoreHue } from "../labels";

describe("scoreHue", () => {
  it("goes from red to green and stays inside the range", () => {
    expect([0, 25, 55, 85, 100].map(scoreHue)).toEqual([25, 25, 85, 145, 145]);
  });
  it("never goes back towards red as the score grows", () => {
    const hues = Array.from({ length: 101 }, (_, score) => scoreHue(score));
    expect(hues).toEqual([...hues].sort((a, b) => a - b));
  });
});
