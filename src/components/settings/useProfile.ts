"use client";

import { useCallback, useState } from "react";
import { notifyKey } from "@/hooks/useLocalStorage";

const KEY_PROFILE = "jobSearchBuilder.profile";

// The candidate profile is stored as a plain string rather than JSON, so
// /api/ai-score and other client code can read it without going through
// useLocalStorage (which would wrap it in quotes).
export function loadProfile(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(KEY_PROFILE) ?? "";
  } catch {
    return "";
  }
}

function writeProfile(value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY_PROFILE, value);
  } catch {
    // quota exceeded — not critical
  }
  // Lets same-tab readers of the profile key react without polling; the profile
  // is written as a raw string, not through saveJSON.
  notifyKey(KEY_PROFILE);
}

export interface ProfileState {
  /** Current textarea contents — may differ from what is stored while typing. */
  draft: string;
  setDraft: (value: string) => void;
  /** Whether a non-empty profile exists in localStorage. */
  saved: boolean;
  /** Writes to localStorage and syncs both flags above. */
  persist: (value: string) => void;
}

// Owned by SettingsModal and passed down, because two panels touch it: the
// profile editor, and the backup import in the help panel. The modal only ever
// mounts on the client, so the initial value can be read straight from storage
// instead of being patched in by an effect.
export function useProfile(): ProfileState {
  const [draft, setDraft] = useState(loadProfile);
  const [saved, setSaved] = useState(() => Boolean(loadProfile()));

  const persist = useCallback((value: string) => {
    writeProfile(value);
    setDraft(value);
    setSaved(Boolean(value));
  }, []);

  return { draft, setDraft, saved, persist };
}
