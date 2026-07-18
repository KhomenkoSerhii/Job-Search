"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Check, Square, X } from "lucide-react";
import { useLocalStorage, subscribeKey } from "@/hooks/useLocalStorage";
import { useI18n } from "@/hooks/useI18n";
import { getUserId } from "@/hooks/useUserId";

const KEY_ONBOARDING = "jobSearchBuilder.onboarding.v1";
const KEY_PROFILE = "jobSearchBuilder.profile";
const KEY_CACHE = "jobSearchBuilder.cache.v1";

interface OnboardingState {
  dismissed?: boolean;
}

// Raw (non-JSON) localStorage-key presence check, reactive to same-tab
// writes via subscribeKey (cross-tab via the browser's native `storage`
// event isn't wired here — same-tab pub/sub is enough for this banner: the
// KEY_CACHE writer (JobsTab's saveJSON) and the KEY_PROFILE writer
// (SettingsModal's saveProfile → notifyKey) both live in this tab).
function useKeyPresent(key: string): boolean {
  const getSnapshot = useCallback(() => {
    if (typeof window === "undefined") return "";
    try {
      return window.localStorage.getItem(key) ?? "";
    } catch {
      return "";
    }
  }, [key]);
  const getServerSnapshot = useCallback(() => "", []);
  const sub = useCallback((cb: () => void) => subscribeKey(key, cb), [key]);
  const raw = useSyncExternalStore(sub, getSnapshot, getServerSnapshot);
  return raw.trim().length > 0;
}

// B3: compact 3-step onboarding checklist rendered above the tabs. Steps:
// 1. candidate profile saved (localStorage jobSearchBuilder.profile)
// 2. Telegram bot connected (GET /api/settings → telegram.kvConfig || env)
// 3. jobs loaded at least once (localStorage jobSearchBuilder.cache.v1)
export function OnboardingBanner({
  onOpenSettings,
  onSwitchTab,
}: {
  onOpenSettings: () => void;
  onSwitchTab: (id: string) => void;
}) {
  const { t } = useI18n();
  const [state, setState] = useLocalStorage<OnboardingState>(KEY_ONBOARDING, {});
  const profileDone = useKeyPresent(KEY_PROFILE);
  const cacheDone = useKeyPresent(KEY_CACHE);
  const [telegramDone, setTelegramDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch("/api/settings", {
          headers: { "x-user-id": getUserId() },
        });
        if (!r.ok) return;
        const data = await r.json();
        if (!cancelled) {
          setTelegramDone(Boolean(data?.telegram?.kvConfig || data?.telegram?.env));
        }
      } catch {
        // settings unreachable — step just stays "not done" until reload
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const allDone = profileDone && telegramDone && cacheDone;

  // Auto-hide forever once all 3 steps are done — persisted the same way as
  // a manual dismiss so it never reappears after a reload.
  useEffect(() => {
    if (allDone && !state.dismissed) {
      setState({ dismissed: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allDone]);

  if (state.dismissed) return null;

  const steps: { key: string; done: boolean; label: string; onClick: () => void }[] = [
    {
      key: "profile",
      done: profileDone,
      label: t("onboarding.step.profile"),
      onClick: onOpenSettings,
    },
    {
      key: "telegram",
      done: telegramDone,
      label: t("onboarding.step.telegram"),
      onClick: onOpenSettings,
    },
    {
      key: "jobs",
      done: cacheDone,
      label: t("onboarding.step.jobs"),
      onClick: () => onSwitchTab("jobs"),
    },
  ];

  return (
    <div className="mb-4.5 rounded-[14px] border border-(--accent) bg-(--card) px-4 py-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold">{t("onboarding.title")}</span>
        <button
          type="button"
          onClick={() => setState({ dismissed: true })}
          aria-label={t("onboarding.dismiss")}
          title={t("onboarding.dismiss")}
          className="inline-flex cursor-pointer items-center rounded-[7px] px-1.5 py-1 text-sm text-(--muted) hover:text-(--fg)"
        >
          <X size={14} className="inline shrink-0" />
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {steps.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={s.onClick}
            className={
              "flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold " +
              (s.done
                ? "border-(--ok) text-(--ok)"
                : "border-(--border) bg-(--bg) text-(--fg)")
            }
          >
            {s.done ? (
              <Check size={14} className="inline shrink-0" />
            ) : (
              <Square size={14} className="inline shrink-0" />
            )}
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}
