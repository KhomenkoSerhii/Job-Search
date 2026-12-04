// Runs the Direct scan outside Vercel (GitHub Actions or locally), with the same code and
// database as the cron tick: `npm run direct:scan -- startups` (lanes: main, startups, or
// auto = startups, plus main while its full scan runs; the schedule uses auto).
// Repeats ticks until no source is due or the time budget is spent. A lane that another
// scan is working on (lease taken) is left alone, so this can run next to the cron.
import * as db from "../../src/lib/direct/db.ts";
import { tick } from "../../src/lib/direct/monitor.ts";
import type { Lane } from "../../src/lib/direct/types.ts";

const LANES: Lane[] = ["main", "startups"];
const arg = process.argv[2] ?? "auto";
const lanes = (arg === "auto"
  ? ["startups", ...((await db.getLane("main")).fullScan?.status === "running" ? ["main"] : [])]
  : arg.split(",").map((lane) => lane.trim())) as Lane[];
if (!lanes.length || lanes.some((lane) => !LANES.includes(lane))) {
  console.error(`Usage: npm run direct:scan -- auto | <${LANES.join("|")}>[,…]`);
  process.exit(2);
}
// Whole-run budget; each tick has its own shorter one inside.
const budgetMs = Number(process.env.SCAN_BUDGET_MS ?? 8 * 60_000);
const started = Date.now();
const totals = { checked: 0, errors: 0, newJobs: 0, ticks: 0 };
let open = [...lanes];
console.log(`lanes: ${lanes.join(", ")}`);

while (open.length && Date.now() - started < budgetMs) {
  const reports = await tick({ lanes: open, source: "cron", budgetMs: Math.min(80_000, budgetMs - (Date.now() - started)) });
  totals.ticks++;
  for (const r of reports) {
    totals.checked += r.checked;
    totals.errors += r.errors;
    totals.newJobs += r.newJobs;
    console.log(`${r.lane}: checked ${r.checked}, errors ${r.errors}, new matches ${r.newJobs}${r.skipped ? ` (skipped: ${r.skipped})` : ""}`);
  }
  // A lane is done when nothing was due, monitoring is off, or another scan holds it.
  open = open.filter((lane) => {
    const r = reports.find((x) => x.lane === lane);
    return r && !r.skipped && r.checked > 0;
  });
}
console.log(`done in ${Math.round((Date.now() - started) / 1000)} s: ${totals.ticks} ticks, ${totals.checked} sources checked, ${totals.errors} errors, ${totals.newJobs} new matches`);
