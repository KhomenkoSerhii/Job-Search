import type { CSSProperties } from "react";
import { scoreHue } from "./labels";

/** "71/100", coloured from red to green. */
export function MatchScore({ score }: { score: number }) {
  return (
    <span className="job-score font-mono font-semibold" style={{ "--score-hue": scoreHue(score) } as CSSProperties} title="Оцінка збігу">
      <span className="sr-only">Оцінка збігу </span>
      {score}/100
    </span>
  );
}
