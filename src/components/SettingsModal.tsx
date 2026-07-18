"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Check,
  Coffee,
  Copy,
  Download,
  Minus,
  Pause,
  Play,
  Trash2,
  Upload,
  MessageSquare,
  X,
} from "lucide-react";
import { useI18n, type Lang } from "@/hooks/useI18n";
import { useTheme, ACCENT_PRESETS, type ThemeMode } from "@/hooks/useTheme";
import { getUserId } from "@/hooks/useUserId";
import { loadJSON, saveJSON, notifyKey } from "@/hooks/useLocalStorage";
import type { AiScore, SettingsStatus, StatusMap } from "@/lib/types";

const KEY_PROFILE = "jobSearchBuilder.profile";
const KEY_STATUS = "jobSearchBuilder.status.v1";
const KEY_AI = "jobSearchBuilder.ai.v1";
const MAX_PROFILE_LEN = 2000;
const MAX_DIGEST_LEN = 500;
const MAX_DIGEST_COMPANIES_LEN = 1500;

// api/settings/route.ts extends the GET/POST response inline with `digest`
// without touching types.ts (per SPEC-phase8 A1) — mirror that shape here.
type SettingsStatusWithDigest = SettingsStatus & {
  digest?: { keywords: string | null; regions: string | null; companies?: string | null };
  digestPaused?: boolean;
};

// Same literal defaults config.ts falls back to (env CRON_KEYWORDS / default
// keywords, and the hardcoded regions string) — used only as UI placeholders.
const DEFAULT_CRON_KEYWORDS_PLACEHOLDER =
  "frontend, front-end, react, typescript, fullstack, full stack";
const DEFAULT_CRON_REGIONS_PLACEHOLDER = "Ukraine, Poland, Europe, EMEA, Remote";

// Inlined at build time; empty/undefined hides the tip jar link entirely.
const TIP_URL = process.env.NEXT_PUBLIC_TIP_URL;
// «На чай» криптою: USDT TRC-20 адреса (показується з кнопкою копіювання).
// Задається пізніше одним env-рядком на Vercel, без зміни коду.
const TIP_USDT_TRC20 = process.env.NEXT_PUBLIC_TIP_USDT_TRC20;
const FEEDBACK_URL =
  process.env.NEXT_PUBLIC_FEEDBACK_URL || "https://github.com/KhomenkoSerhii/Job-Search/issues";

interface BackupFile {
  statuses: StatusMap;
  profile: string;
  aiScores: Record<string, AiScore>;
  exportedAt: number;
}

// Профіль зберігається як звичайний рядок (не JSON), щоб /api/ai-score та
// інший клієнтський код могли читати його без залежності від useLocalStorage.
function loadProfile(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(KEY_PROFILE) ?? "";
  } catch {
    return "";
  }
}

function saveProfile(value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY_PROFILE, value);
  } catch {
    // quota exceeded — не критично
  }
  // B3: lets OnboardingBanner's "заповни профіль" step flip to done in the
  // same tab without polling localStorage.
  notifyKey(KEY_PROFILE);
}

// Small helper — prefixes a confirmation message with a Check icon, used at
// every "saved / sent / imported" success setter call site below.
function SuccessMsg({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Check size={13} className="inline shrink-0" /> {children}
    </span>
  );
}

function StatusRow({ label, ok }: { label: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between border-b border-(--border) py-1.5 text-[13px] last:border-b-0">
      <span className="text-(--muted)">{label}</span>
      <span className={"inline-flex items-center " + (ok ? "text-(--ok)" : "text-(--muted)")}>
        {ok ? (
          <Check size={14} className="inline shrink-0" />
        ) : (
          <Minus size={14} className="inline shrink-0" />
        )}
      </span>
    </div>
  );
}

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const { t, lang, setLang } = useI18n();
  const [theme, setTheme] = useTheme();
  const [status, setStatus] = useState<SettingsStatusWithDigest | null>(null);
  const [statusFailed, setStatusFailed] = useState(false);
  const [token, setToken] = useState("");
  const [chatId, setChatId] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saveMsg, setSaveMsg] = useState<ReactNode>("");
  const [howToOpen, setHowToOpen] = useState(false);
  const [origin, setOrigin] = useState("");
  const [profile, setProfile] = useState("");
  const [profileSavedLocally, setProfileSavedLocally] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSaveMsg, setProfileSaveMsg] = useState<ReactNode>("");
  const [digestKeywords, setDigestKeywords] = useState("");
  const [digestRegions, setDigestRegions] = useState("");
  const [digestCompanies, setDigestCompanies] = useState("");
  const [digestSaving, setDigestSaving] = useState(false);
  const [digestSaveMsg, setDigestSaveMsg] = useState<ReactNode>("");
  const [digestPaused, setDigestPaused] = useState(false);
  const [pauseToggling, setPauseToggling] = useState(false);
  const [botMsg, setBotMsg] = useState<ReactNode>("");
  const [deleteBotConfirming, setDeleteBotConfirming] = useState(false);
  const [deletingBot, setDeletingBot] = useState(false);
  const [importMsg, setImportMsg] = useState<ReactNode>("");
  const [tipCopied, setTipCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const stored = loadProfile();
    setProfile(stored);
    setProfileSavedLocally(Boolean(stored));
  }, []);

  useEffect(() => {
    setOrigin(window.location.origin);
    (async () => {
      try {
        const r = await fetch("/api/settings", {
          headers: { "x-user-id": getUserId() },
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data: SettingsStatusWithDigest = await r.json();
        setStatus(data);
        setDigestKeywords(data.digest?.keywords ?? "");
        setDigestRegions(data.digest?.regions ?? "");
        setDigestCompanies(data.digest?.companies ?? "");
        setDigestPaused(Boolean(data.digestPaused));
      } catch {
        setStatusFailed(true);
      }
    })();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const kvOk = status?.kv ?? false;

  const handleSaveProfile = async () => {
    setProfileSaving(true);
    setProfileSaveMsg("");
    saveProfile(profile);
    setProfileSavedLocally(Boolean(profile));
    try {
      if (kvOk) {
        const r = await fetch("/api/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-user-id": getUserId() },
          body: JSON.stringify({ profile }),
        });
        const data = await r.json();
        if (!r.ok) {
          setProfileSaveMsg(data.error || t("settings.telegram.saveErrorGeneric"));
          return;
        }
        setStatus(data as SettingsStatus);
      }
      setProfileSaveMsg(<SuccessMsg>{t("settings.telegram.saveSuccess")}</SuccessMsg>);
    } catch (e) {
      setProfileSaveMsg((e as Error).message || t("settings.telegram.saveErrorGeneric"));
    } finally {
      setProfileSaving(false);
    }
  };

  const saveDigestFilters = async () => {
    setDigestSaving(true);
    setDigestSaveMsg("");
    try {
      const r = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-user-id": getUserId() },
        body: JSON.stringify({
          cronKeywords: digestKeywords,
          cronRegions: digestRegions,
          cronCompanies: digestCompanies,
        }),
      });
      const data = await r.json();
      if (!r.ok) {
        setDigestSaveMsg(data.error || t("settings.telegram.saveErrorGeneric"));
        return;
      }
      setStatus(data as SettingsStatusWithDigest);
      setDigestSaveMsg(<SuccessMsg>{t("settings.telegram.saveSuccess")}</SuccessMsg>);
    } catch (e) {
      setDigestSaveMsg((e as Error).message || t("settings.telegram.saveErrorGeneric"));
    } finally {
      setDigestSaving(false);
    }
  };

  const handleExport = () => {
    const backup: BackupFile = {
      statuses: loadJSON<StatusMap>(KEY_STATUS, {}),
      profile: loadProfile(),
      aiScores: loadJSON<Record<string, AiScore>>(KEY_AI, {}),
      exportedAt: Date.now(),
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "job-search-backup.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (file: File) => {
    setImportMsg("");
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<BackupFile>;
        let count = 0;

        // Merge statuses by ts (newer wins) — same rule as KV sync — never
        // drop a note the incoming record doesn't carry.
        if (parsed.statuses && typeof parsed.statuses === "object") {
          const current = loadJSON<StatusMap>(KEY_STATUS, {});
          const merged: StatusMap = { ...current };
          for (const [url, incoming] of Object.entries(parsed.statuses)) {
            const cur = merged[url];
            if (!cur || incoming.ts >= cur.ts) {
              merged[url] = { ...cur, ...incoming };
            }
            count += 1;
          }
          saveJSON(KEY_STATUS, merged);
        }

        // Overwrite the profile only if the import actually has one.
        if (parsed.profile && parsed.profile.trim()) {
          saveProfile(parsed.profile);
          setProfile(parsed.profile);
          setProfileSavedLocally(true);
        }

        if (parsed.aiScores && typeof parsed.aiScores === "object") {
          const current = loadJSON<Record<string, AiScore>>(KEY_AI, {});
          const merged = { ...current, ...parsed.aiScores };
          saveJSON(KEY_AI, merged);
        }

        setImportMsg(<SuccessMsg>{t("settings.help.importSuccess", { n: count })}</SuccessMsg>);
      } catch {
        setImportMsg(t("settings.help.importError"));
      }
    };
    reader.readAsText(file);
  };

  const saveTelegram = async () => {
    setSaving(true);
    setSaveMsg("");
    try {
      const r = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-user-id": getUserId() },
        body: JSON.stringify({
          ...(token ? { telegramToken: token } : {}),
          ...(chatId ? { telegramChatId: chatId } : {}),
        }),
      });
      const data = await r.json();
      if (!r.ok) {
        setSaveMsg(data.error || t("settings.telegram.saveErrorGeneric"));
        return;
      }
      setStatus(data as SettingsStatus);
      setToken("");
      const webhook = (data as { webhook?: string }).webhook;
      setSaveMsg(
        <SuccessMsg>
          {webhook === "registered"
            ? t("settings.telegram.saveSuccessWebhook")
            : webhook === "failed"
              ? t("settings.telegram.saveSuccessWebhookFailed")
              : t("settings.telegram.saveSuccess")}
        </SuccessMsg>,
      );
    } catch (e) {
      setSaveMsg((e as Error).message || t("settings.telegram.saveErrorGeneric"));
    } finally {
      setSaving(false);
    }
  };

  const sendTest = async () => {
    setTesting(true);
    try {
      const r = await fetch("/api/telegram/test", {
        method: "POST",
        headers: { "x-user-id": getUserId() },
      });
      const data = (await r.json().catch(() => ({}))) as { error?: string };
      setSaveMsg(
        r.ok ? (
          <SuccessMsg>{t("settings.telegram.testSent")}</SuccessMsg>
        ) : (
          data.error || t("settings.telegram.saveErrorGeneric")
        ),
      );
    } catch (e) {
      setSaveMsg((e as Error).message || t("settings.telegram.saveErrorGeneric"));
    } finally {
      setTesting(false);
    }
  };

  const togglePause = async () => {
    setPauseToggling(true);
    setBotMsg("");
    const next = !digestPaused;
    try {
      const r = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-user-id": getUserId() },
        body: JSON.stringify({ digestPaused: next }),
      });
      const data = await r.json();
      if (!r.ok) {
        setBotMsg(data.error || t("settings.telegram.saveErrorGeneric"));
        return;
      }
      setStatus(data as SettingsStatusWithDigest);
      setDigestPaused(Boolean((data as SettingsStatusWithDigest).digestPaused));
    } catch (e) {
      setBotMsg((e as Error).message || t("settings.telegram.saveErrorGeneric"));
    } finally {
      setPauseToggling(false);
    }
  };

  const handleDeleteBot = async () => {
    if (!deleteBotConfirming) {
      setDeleteBotConfirming(true);
      return;
    }
    setDeletingBot(true);
    setBotMsg("");
    try {
      const r = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-user-id": getUserId() },
        body: JSON.stringify({ deleteBot: true }),
      });
      const data = await r.json();
      if (!r.ok) {
        setBotMsg(data.error || t("settings.telegram.saveErrorGeneric"));
        return;
      }
      setStatus(data as SettingsStatusWithDigest);
      setDigestPaused(Boolean((data as SettingsStatusWithDigest).digestPaused));
      setBotMsg(<SuccessMsg>{t("settings.telegram.deleteBotSuccess")}</SuccessMsg>);
    } catch (e) {
      setBotMsg((e as Error).message || t("settings.telegram.saveErrorGeneric"));
    } finally {
      setDeletingBot(false);
      setDeleteBotConfirming(false);
    }
  };

  const webhookCurl = `curl -X POST "https://api.telegram.org/bot<TOKEN>/setWebhook" \\
  -H "Content-Type: application/json" \\
  -d '{"url": "${origin || "https://<your-domain>"}/api/telegram", "secret_token": "<TELEGRAM_WEBHOOK_SECRET>"}'`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-2 sm:px-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-[860px] overflow-y-auto rounded-[14px] border border-(--border) bg-(--card) p-5 sm:max-h-[90vh]"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[16px] font-semibold">{t("settings.title")}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("settings.close")}
            className="inline-flex cursor-pointer items-center rounded-[7px] border border-(--border) bg-(--bg) px-2.5 py-1 text-sm text-(--fg)"
          >
            <X size={14} className="inline shrink-0" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">

        {/* Мова */}
        <section className="mb-0">
          <h3 className="mb-2 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
            {t("settings.section.language")}
          </h3>
          <div className="inline-flex overflow-hidden rounded-[9px] border border-(--border)">
            {(["uk", "en"] as Lang[]).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                className={
                  "cursor-pointer px-3.5 py-1.5 text-[13px] font-semibold " +
                  (lang === l
                    ? "bg-(--accent) text-(--accent-fg)"
                    : "bg-(--card) text-(--fg)")
                }
              >
                {l === "uk" ? t("lang.ua") : t("lang.en")}
              </button>
            ))}
          </div>
        </section>

        {/* Тема */}
        <section className="mb-0">
          <h3 className="mb-2 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
            {t("settings.section.theme")}
          </h3>
          <div className="mb-3">
            <label className="mb-1.5 block text-[13px] font-semibold">
              {t("settings.theme.mode")}
            </label>
            <div className="inline-flex overflow-hidden rounded-[9px] border border-(--border)">
              {(
                [
                  ["auto", t("settings.theme.auto")],
                  ["light", t("settings.theme.light")],
                  ["dark", t("settings.theme.dark")],
                ] as [ThemeMode, string][]
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTheme((prev) => ({ ...prev, mode: m }))}
                  className={
                    "cursor-pointer px-3.5 py-1.5 text-[13px] font-semibold " +
                    (theme.mode === m
                      ? "bg-(--accent) text-(--accent-fg)"
                      : "bg-(--card) text-(--fg)")
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-[13px] font-semibold">
              {t("settings.theme.accent")}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {ACCENT_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  title={p.label}
                  onClick={() => setTheme((prev) => ({ ...prev, accent: p.value }))}
                  style={{ background: p.value }}
                  className={
                    "h-7 w-7 cursor-pointer rounded-full border-2 " +
                    (theme.accent.toLowerCase() === p.value.toLowerCase()
                      ? "border-(--fg)"
                      : "border-(--border)")
                  }
                />
              ))}
              <input
                type="color"
                title={t("settings.theme.customColor")}
                value={theme.accent}
                onChange={(e) => setTheme((prev) => ({ ...prev, accent: e.target.value }))}
                className="h-7 w-9 cursor-pointer rounded-[7px] border border-(--border) bg-(--bg) p-0.5"
              />
            </div>
          </div>
        </section>

        {/* Telegram-бот */}
        <section className="mb-0">
          <h3 className="mb-2 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
            {t("settings.section.telegram")}
          </h3>
          <div className="mb-3 rounded-[9px] border border-(--border) bg-(--bg) px-3 py-1">
            {statusFailed || !status ? (
              <div className="py-1.5 text-[13px] text-(--muted)">
                {t("settings.unknown")}
              </div>
            ) : (
              <>
                <StatusRow label={t("settings.telegram.statusEnv")} ok={status.telegram.env} />
                <StatusRow
                  label={t("settings.telegram.statusKvConfig")}
                  ok={status.telegram.kvConfig}
                />
                <StatusRow label={t("settings.telegram.statusKv")} ok={status.kv} />
                <StatusRow label={t("settings.telegram.statusAi")} ok={status.ai} />
                {status.telegram.chatIdMasked ? (
                  <div className="flex items-center justify-between py-1.5 text-[13px]">
                    <span className="text-(--muted)">
                      {t("settings.telegram.chatIdMasked")}
                    </span>
                    <span>{status.telegram.chatIdMasked}</span>
                  </div>
                ) : null}
              </>
            )}
          </div>

          {!kvOk ? (
            <div className="mb-3 text-xs text-(--muted)">
              {t("settings.telegram.needKv")}
              <br />
              {t("settings.telegram.noKvDeploy")}
            </div>
          ) : null}

          <div className="mb-2 flex flex-wrap gap-2.5">
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder={t("settings.telegram.tokenPlaceholder")}
              disabled={!kvOk}
              autoComplete="off"
              className="min-w-[200px] flex-1 rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2 text-sm text-(--fg) disabled:opacity-50"
            />
            <input
              type="text"
              value={chatId}
              onChange={(e) => setChatId(e.target.value)}
              placeholder={t("settings.telegram.chatIdPlaceholder")}
              disabled={!kvOk}
              className="min-w-[140px] flex-1 rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2 text-sm text-(--fg) disabled:opacity-50"
            />
            <button
              type="button"
              disabled={!kvOk || saving}
              onClick={saveTelegram}
              className="cursor-pointer rounded-[9px] border border-(--accent) bg-(--accent) px-3.5 py-2 text-[13px] font-semibold text-(--accent-fg) disabled:opacity-50"
            >
              {saving ? t("settings.telegram.saving") : t("settings.telegram.save")}
            </button>
            <button
              type="button"
              disabled={testing}
              onClick={sendTest}
              title={t("settings.telegram.testTitle")}
              className="cursor-pointer rounded-[9px] border border-(--border) bg-(--card) px-3.5 py-2 text-[13px] font-semibold text-(--fg) disabled:opacity-50"
            >
              {testing ? t("settings.telegram.testing") : t("settings.telegram.test")}
            </button>
          </div>
          {saveMsg ? <div className="mb-2 text-xs text-(--muted)">{saveMsg}</div> : null}

          {status && (status.telegram.kvConfig || status.telegram.env) ? (
            <div className="mb-3">
              <div className="mb-2 flex items-center justify-between border-b border-(--border) py-1.5 text-[13px] last:border-b-0">
                <span className="text-(--muted)">{t("settings.telegram.digestLabel")}</span>
                <span className="inline-flex items-center gap-1">
                  {digestPaused ? (
                    <Pause size={13} className="inline shrink-0" />
                  ) : null}
                  {digestPaused
                    ? t("settings.telegram.digestPausedLabel")
                    : t("settings.telegram.digestActive")}
                </span>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={!kvOk || pauseToggling}
                  onClick={togglePause}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-[9px] border border-(--border) bg-(--card) px-3.5 py-2 text-[13px] font-semibold text-(--fg) disabled:opacity-50"
                >
                  {!pauseToggling ? (
                    digestPaused ? (
                      <Play size={14} className="inline shrink-0" />
                    ) : (
                      <Pause size={14} className="inline shrink-0" />
                    )
                  ) : null}
                  {pauseToggling
                    ? t("settings.telegram.pauseToggling")
                    : digestPaused
                      ? t("settings.telegram.resume")
                      : t("settings.telegram.pause")}
                </button>
                {status.telegram.kvConfig ? (
                  <button
                    type="button"
                    disabled={!kvOk || deletingBot}
                    onClick={handleDeleteBot}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[9px] border border-(--border) bg-(--card) px-3.5 py-2 text-[13px] font-semibold text-(--fg) disabled:opacity-50"
                  >
                    <Trash2 size={14} className="inline shrink-0" />
                    {deleteBotConfirming
                      ? t("settings.telegram.deleteBotConfirm")
                      : t("settings.telegram.deleteBot")}
                  </button>
                ) : null}
              </div>
              {botMsg ? <div className="mt-2 text-xs text-(--muted)">{botMsg}</div> : null}
            </div>
          ) : null}

          <div className="rounded-[9px] border border-(--border)">
            <button
              type="button"
              onClick={() => setHowToOpen((v) => !v)}
              className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-[13px] font-semibold"
            >
              {t("settings.telegram.howToTitle")}
              <span>{howToOpen ? "▲" : "▼"}</span>
            </button>
            {howToOpen ? (
              <div className="border-t border-(--border) px-3 py-2.5 text-[12.5px] leading-relaxed text-(--muted)">
                <ol className="mb-2 list-decimal space-y-1.5 pl-4">
                  <li>{t("settings.telegram.howTo.step1")}</li>
                  <li>{t("settings.telegram.howTo.step2")}</li>
                  <li>{t("settings.telegram.howTo.step3")}</li>
                </ol>
                <pre className="mb-2 overflow-x-auto rounded-[7px] border border-(--border) bg-(--bg) p-2.5 text-[11px] text-(--fg)">
                  {webhookCurl}
                </pre>
                <div>{t("settings.telegram.howTo.note")}</div>
              </div>
            ) : null}
          </div>

          <div className="mt-3">
            <label className="mb-1.5 block text-[13px] font-semibold">
              {t("settings.digest.keywordsLabel")}
            </label>
            <input
              type="text"
              value={digestKeywords}
              onChange={(e) => setDigestKeywords(e.target.value.slice(0, MAX_DIGEST_LEN))}
              placeholder={DEFAULT_CRON_KEYWORDS_PLACEHOLDER}
              disabled={!kvOk}
              className="mb-2 w-full rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2 text-sm text-(--fg) disabled:opacity-50"
            />
            <label className="mb-1.5 block text-[13px] font-semibold">
              {t("settings.digest.regionsLabel")}
            </label>
            <input
              type="text"
              value={digestRegions}
              onChange={(e) => setDigestRegions(e.target.value.slice(0, MAX_DIGEST_LEN))}
              placeholder={DEFAULT_CRON_REGIONS_PLACEHOLDER}
              disabled={!kvOk}
              className="mb-1.5 w-full rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2 text-sm text-(--fg) disabled:opacity-50"
            />
            <div className="mb-2 text-xs text-(--muted)">{t("settings.digest.hint")}</div>
            <label className="mb-1.5 block text-[13px] font-semibold">
              {t("settings.digest.companiesLabel")}
            </label>
            <textarea
              value={digestCompanies}
              onChange={(e) =>
                setDigestCompanies(e.target.value.slice(0, MAX_DIGEST_COMPANIES_LEN))
              }
              placeholder={t("settings.digest.companiesPlaceholder")}
              disabled={!kvOk}
              rows={3}
              className="mb-1.5 w-full resize-y rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2 text-sm text-(--fg) disabled:opacity-50"
            />
            <div className="mb-2 text-xs text-(--muted)">
              {t("settings.digest.companiesHint")}
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={!kvOk || digestSaving}
                onClick={saveDigestFilters}
                className="cursor-pointer rounded-[9px] border border-(--accent) bg-(--accent) px-3.5 py-2 text-[13px] font-semibold text-(--accent-fg) disabled:opacity-50"
              >
                {digestSaving ? t("settings.telegram.saving") : t("settings.telegram.save")}
              </button>
              {digestSaveMsg ? (
                <span className="text-xs text-(--muted)">{digestSaveMsg}</span>
              ) : null}
            </div>
          </div>
        </section>

        {/* Профіль кандидата */}
        <section className="mb-0">
          <h3 className="mb-2 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
            {t("settings.section.profile")}
          </h3>
          <div className="mb-3 rounded-[9px] border border-(--border) bg-(--bg) px-3 py-1">
            <StatusRow
              label={t("settings.profile.statusLabel")}
              ok={Boolean(status?.profileSaved) || profileSavedLocally}
            />
          </div>
          <textarea
            value={profile}
            onChange={(e) => setProfile(e.target.value.slice(0, MAX_PROFILE_LEN))}
            placeholder={t("settings.profile.placeholder")}
            rows={6}
            className="mb-1.5 w-full resize-y rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2.5 text-sm text-(--fg)"
          />
          <div className="mb-2 flex items-center justify-between text-xs text-(--muted)">
            <span>{t("settings.profile.hint")}</span>
            <span>
              {profile.length}/{MAX_PROFILE_LEN}
            </span>
          </div>
          <div className="mb-2 flex items-center gap-2.5">
            <button
              type="button"
              disabled={profileSaving}
              onClick={handleSaveProfile}
              className="cursor-pointer rounded-[9px] border border-(--accent) bg-(--accent) px-3.5 py-2 text-[13px] font-semibold text-(--accent-fg) disabled:opacity-50"
            >
              {profileSaving ? t("settings.telegram.saving") : t("settings.telegram.save")}
            </button>
            {profileSaveMsg ? (
              <span className="text-xs text-(--muted)">{profileSaveMsg}</span>
            ) : null}
          </div>
        </section>

        {/* Довідка */}
        <section className="md:col-span-2">
          <h3 className="mb-2 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
            {t("settings.section.help")}
          </h3>
          <div className="mb-3 text-[13px] text-(--muted)">
            {t("settings.help.version")}: v2 ·{" "}
            <a
              href="https://github.com/KhomenkoSerhii/Job-Search"
              target="_blank"
              rel="noopener noreferrer"
              className="text-(--accent) hover:underline"
            >
              {t("settings.help.repo")}
            </a>
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-3 text-[13px]">
            <a
              href={FEEDBACK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-(--accent) hover:underline"
            >
              <MessageSquare size={14} className="inline shrink-0" /> {t("settings.help.feedback")}
            </a>
            {TIP_URL ? (
              <a
                href={TIP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-(--accent) hover:underline"
              >
                <Coffee size={14} className="inline shrink-0" /> {t("settings.help.tipJar")}
              </a>
            ) : null}
          </div>

          {TIP_USDT_TRC20 ? (
            <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px]">
              <span className="inline-flex items-center gap-1.5 text-(--muted)">
                <Coffee size={13} className="inline shrink-0" /> {t("settings.help.tipUsdt")}
              </span>
              <code className="rounded-[7px] border border-(--border) bg-(--bg) px-2 py-0.5 text-[12px] break-all">
                {TIP_USDT_TRC20}
              </code>
              <button
                type="button"
                title={t("settings.help.tipCopy")}
                onClick={() => {
                  navigator.clipboard.writeText(TIP_USDT_TRC20);
                  setTipCopied(true);
                  setTimeout(() => setTipCopied(false), 1200);
                }}
                className="inline-flex cursor-pointer items-center rounded-[7px] border border-(--border) bg-(--card) px-2 py-0.5 text-[12px]"
              >
                {tipCopied ? (
                  <Check size={13} className="inline shrink-0" />
                ) : (
                  <Copy size={13} className="inline shrink-0" />
                )}
              </button>
            </div>
          ) : null}

          <div className="mb-3 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[9px] border border-(--border) bg-(--card) px-3.5 py-2 text-[13px] font-semibold text-(--fg)"
            >
              <Download size={14} className="inline shrink-0" /> {t("settings.help.export")}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[9px] border border-(--border) bg-(--card) px-3.5 py-2 text-[13px] font-semibold text-(--fg)"
            >
              <Upload size={14} className="inline shrink-0" /> {t("settings.help.import")}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleImportFile(file);
                e.target.value = "";
              }}
            />
            {importMsg ? <span className="text-xs text-(--muted)">{importMsg}</span> : null}
          </div>
        </section>
        </div>
      </div>
    </div>
  );
}
