"use client";

import { useEffect, useState } from "react";
import { useI18n, type Lang } from "@/hooks/useI18n";
import { useTheme, ACCENT_PRESETS, type ThemeMode } from "@/hooks/useTheme";
import { getUserId } from "@/hooks/useUserId";
import type { SettingsStatus } from "@/lib/types";

const KEY_PROFILE = "jobSearchBuilder.profile";
const MAX_PROFILE_LEN = 2000;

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
}

function StatusRow({ label, ok }: { label: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between border-b border-(--border) py-1.5 text-[13px] last:border-b-0">
      <span className="text-(--muted)">{label}</span>
      <span className={ok ? "text-(--ok)" : "text-(--muted)"}>{ok ? "✅" : "—"}</span>
    </div>
  );
}

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const { t, lang, setLang } = useI18n();
  const [theme, setTheme] = useTheme();
  const [status, setStatus] = useState<SettingsStatus | null>(null);
  const [statusFailed, setStatusFailed] = useState(false);
  const [token, setToken] = useState("");
  const [chatId, setChatId] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [howToOpen, setHowToOpen] = useState(false);
  const [origin, setOrigin] = useState("");
  const [profile, setProfile] = useState("");
  const [profileSavedLocally, setProfileSavedLocally] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSaveMsg, setProfileSaveMsg] = useState("");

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
        const data: SettingsStatus = await r.json();
        setStatus(data);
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
      setProfileSaveMsg(t("settings.telegram.saveSuccess"));
    } catch (e) {
      setProfileSaveMsg((e as Error).message || t("settings.telegram.saveErrorGeneric"));
    } finally {
      setProfileSaving(false);
    }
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
        webhook === "registered"
          ? t("settings.telegram.saveSuccessWebhook")
          : webhook === "failed"
            ? t("settings.telegram.saveSuccessWebhookFailed")
            : t("settings.telegram.saveSuccess"),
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
        r.ok
          ? t("settings.telegram.testSent")
          : data.error || t("settings.telegram.saveErrorGeneric"),
      );
    } catch (e) {
      setSaveMsg((e as Error).message || t("settings.telegram.saveErrorGeneric"));
    } finally {
      setTesting(false);
    }
  };

  const webhookCurl = `curl -X POST "https://api.telegram.org/bot<TOKEN>/setWebhook" \\
  -H "Content-Type: application/json" \\
  -d '{"url": "${origin || "https://<your-domain>"}/api/telegram", "secret_token": "<TELEGRAM_WEBHOOK_SECRET>"}'`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] w-full max-w-[560px] overflow-y-auto rounded-[14px] border border-(--border) bg-(--card) p-5"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[16px] font-semibold">{t("settings.title")}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("settings.close")}
            className="cursor-pointer rounded-[7px] border border-(--border) bg-(--bg) px-2.5 py-1 text-sm text-(--fg)"
          >
            ✕
          </button>
        </div>

        {/* Мова */}
        <section className="mb-5">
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
        <section className="mb-5">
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

        {/* Профіль кандидата */}
        <section className="mb-5">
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

        {/* Telegram-бот */}
        <section className="mb-5">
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
        </section>

        {/* Довідка */}
        <section>
          <h3 className="mb-2 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
            {t("settings.section.help")}
          </h3>
          <div className="text-[13px] text-(--muted)">
            {t("settings.help.version")}: v2 ·{" "}
            <a href="#" className="text-(--accent) hover:underline">
              {t("settings.help.repo")}
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
