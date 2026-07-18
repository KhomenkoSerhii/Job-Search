"use client";

import { useState } from "react";
import { Search, MessageSquare, Settings, Zap, SquareKanban, Globe } from "lucide-react";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useI18n, type Lang } from "@/hooks/useI18n";
import { useTheme } from "@/hooks/useTheme";
import { Tabs } from "@/components/Tabs";
import { GoogleTab } from "@/components/GoogleTab";
import { JobsTab } from "@/components/JobsTab";
import { BoardTab } from "@/components/BoardTab";
import { ResourcesTab } from "@/components/ResourcesTab";
import { SettingsModal } from "@/components/SettingsModal";
import { OnboardingBanner } from "@/components/OnboardingBanner";

const KEY_ACTIVE_TAB = "jobSearchBuilder.activeTab.v1";

export default function Home() {
  const [activeTab, setActiveTab] = useLocalStorage<string>(KEY_ACTIVE_TAB, "google");
  const { t, lang, setLang } = useI18n();
  // Mounting useTheme here applies the persisted accent/mode as soon as the
  // page loads, even before the settings modal is ever opened.
  useTheme();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="min-h-full bg-(--bg) px-4 py-7 text-(--fg)">
      <div className="mx-auto max-w-[1440px]">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h1 className="inline-flex items-center gap-1.5 text-[22px] font-semibold tracking-[-0.3px]">
            <Search size={20} className="inline shrink-0" /> {t("app.title")}
          </h1>
          <div className="flex items-center gap-2">
            <div className="inline-flex overflow-hidden rounded-full border border-(--border)">
              {(["uk", "en"] as Lang[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={
                    "cursor-pointer px-3 py-1 text-[12px] font-semibold " +
                    (lang === l
                      ? "bg-(--accent) text-(--accent-fg)"
                      : "bg-(--card) text-(--fg)")
                  }
                >
                  {l === "uk" ? t("lang.ua") : t("lang.en")}
                </button>
              ))}
            </div>
            <a
              href={
                process.env.NEXT_PUBLIC_FEEDBACK_URL ||
                "https://github.com/KhomenkoSerhii/Job-Search/issues"
              }
              target="_blank"
              rel="noopener noreferrer"
              title={t("nav.feedback")}
              aria-label={t("nav.feedback")}
              className="inline-flex cursor-pointer items-center rounded-full border border-(--border) bg-(--card) px-2.5 py-1 text-[15px]"
            >
              <MessageSquare size={15} className="inline shrink-0" />
            </a>
            <button
              type="button"
              title={t("nav.settings")}
              aria-label={t("nav.settings")}
              onClick={() => setSettingsOpen(true)}
              className="inline-flex cursor-pointer items-center rounded-full border border-(--border) bg-(--card) px-2.5 py-1 text-[15px]"
            >
              <Settings size={15} className="inline shrink-0" />
            </button>
          </div>
        </div>
        <div className="mb-5.5 text-[13px] text-(--muted)">{t("app.subtitle")}</div>

        <OnboardingBanner
          onOpenSettings={() => setSettingsOpen(true)}
          onSwitchTab={setActiveTab}
        />

        <Tabs
          active={activeTab}
          onChange={setActiveTab}
          tabs={[
            {
              id: "google",
              label: (
                <>
                  <Search size={14} className="inline shrink-0" /> {t("tabs.google")}
                </>
              ),
              content: <GoogleTab />,
            },
            {
              id: "jobs",
              label: (
                <>
                  <Zap size={14} className="inline shrink-0" /> {t("tabs.jobs")}
                </>
              ),
              content: <JobsTab />,
            },
            {
              id: "board",
              label: (
                <>
                  <SquareKanban size={14} className="inline shrink-0" /> {t("tabs.board")}
                </>
              ),
              content: <BoardTab />,
            },
            {
              id: "resources",
              label: (
                <>
                  <Globe size={14} className="inline shrink-0" /> {t("tabs.resources")}
                </>
              ),
              content: <ResourcesTab />,
            },
          ]}
        />
      </div>
      {settingsOpen ? <SettingsModal onClose={() => setSettingsOpen(false)} /> : null}
    </div>
  );
}
