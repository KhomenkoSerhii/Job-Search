# Independent scan lanes: direct vs startups

## Problem
One scan lease and one `fullScan` cover every source. Starting a full scan of the
direct base wipes startup jobs too, startup sources sit at the end of its queue
(~1450 sources behind), and the regular schedule is frozen while it runs. So the
«Стартапи» tab stays empty for ~25 minutes after a full scan starts.

## Design
Two lanes over the same `state.json`:

- `main` — every source without `group: "startups"`.
- `startups` — sources with `group: "startups"`.

`laneOf(source)` picks the lane. `laneState(state, lane)` returns the lane's
`{scanLease, scanLeaseId, fullScan}`: for `main` it is the existing top-level
fields (no change for the direct tab or old state), for `startups` it is the new
`state.startupsScan` object.

- `runScan({lane})` acquires only its lane's lease, selects due / full-scan
  sources only from its lane and writes only its lane's progress.
- `scan()` runs both lanes in parallel. Network I/O is outside transactions, so
  the lanes do not block each other.
- `scanSource(id)` uses the lane of that source.
- `fullScanAction(action, lane = "main")` starts, pauses or resumes one lane; on
  start it drops jobs (without applications) and baselines of that lane only.
- `claim()` stays blocked while a full scan of either lane runs.
- Migration (idempotent, on every scan): startup ids are removed from the main
  `fullScan`; those that were still pending get `nextCheck` cleared so the
  startups lane picks them up right away.

## API / worker / UI
- `POST /api/direct` `full_start|full_pause|full_resume` accept `lane: "startups"`;
  default is `main`.
- `GET ?action=status` reports `fullScan.status: "running"` when either lane runs,
  so the worker keeps its 2-second cadence (old worker processes keep working).
- New `FullScanPanel` component (button + progress), used by the direct tab
  (main lane, unchanged texts) and the startups tab (startups lane).

## Testing
In `monitor.test.ts`: a main full scan keeps startup jobs; the startups lane
scans while the main lease is held; each lane completes its own full scan; the
migration strips startup ids from the main full scan. One test run at the end.
