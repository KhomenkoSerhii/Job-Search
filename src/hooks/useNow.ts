"use client";

import { useEffect, useState } from "react";

// Current wall-clock time as state.
//
// Reading Date.now() during render makes a component impure: its output then
// depends on *when* React happens to re-render, and the value never refreshes on
// its own — leave the tab open past midnight and "today" keeps claiming today.
// Consumers that format ages or compare deadlines take this instead, so render
// stays a pure function of props and state.
//
// The default tick is a minute because every consumer so far is day-granular
// (job age, overdue follow-ups); there is nothing to gain from a faster clock.
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);

  return now;
}
