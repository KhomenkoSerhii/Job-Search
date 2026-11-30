"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
const DirectTab = dynamic(() => import("@/components/direct/DirectTab"));
const StartupsTab = dynamic(() => import("@/components/direct/StartupsTab"));
const FeedTab = dynamic(() => import("@/components/direct/FeedTab"));
const ApplyTab = dynamic(() => import("@/components/direct/ApplyTab"));
// Tabs without mount-time side effects load on first visit, so the initial
// bundle only carries the landing tab. JobsTab stays eager: it syncs job
// statuses from KV on mount, which the Board relies on.
const BoardTab = dynamic(() => import("@/components/BoardTab").then((mod) => mod.BoardTab));
const ResourcesTab = dynamic(() => import("@/components/ResourcesTab").then((mod) => mod.ResourcesTab));
const ThreadsSearchTab = dynamic(() =>
  import("@/components/ThreadsSearchTab").then((mod) => mod.ThreadsSearchTab),
);
const SettingsModal = dynamic(() => import("@/components/SettingsModal").then((mod) => mod.SettingsModal));
import { Search, MessageSquare, Settings, Zap, SquareKanban, Globe, AtSign, Rocket, Send, Rss } from "lucide-react";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useI18n, type Lang } from "@/hooks/useI18n";
import { useTheme } from "@/hooks/useTheme";
import { Tabs } from "@/components/Tabs";
import { Button } from "@/components/ui/button";
import { GoogleTab } from "@/components/GoogleTab";
import { JobsTab } from "@/components/JobsTab";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { ProductTour } from "@/components/ProductTour";

const KEY_ACTIVE_TAB = "jobSearchBuilder.activeTab.v1";

// Stable, language-independent slugs — tab *labels* are localized via t(),
// but the URL/localStorage value must stay the same regardless of `lang`.
const TAB_IDS = ["google", "jobs", "direct", "startups", "feed", "apply", "board", "resources", "threads"] as const;

function isTabId(value: string | null): value is (typeof TAB_IDS)[number] {
  return !!value && (TAB_IDS as readonly string[]).includes(value);
}

function readTabFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  return new URL(window.location.href).searchParams.get("tab");
}

function writeTabToUrl(id: string) {
  const url = new URL(window.location.href);
  url.searchParams.set("tab", id);
  window.history.replaceState(null, "", url);
}

export default function Home() {
  const [activeTab, setActiveTabStorage] = useLocalStorage<string>(KEY_ACTIVE_TAB, "google");
  const { t, lang, setLang } = useI18n();

  // URL wins over localStorage on first load (e.g. a shared /?tab=board link),
  // then keeps ?tab= in sync with the active tab without adding history entries.
  useEffect(() => {
    const fromUrl = readTabFromUrl();
    if (isTabId(fromUrl)) {
      if (fromUrl !== activeTab) setActiveTabStorage(fromUrl);
    } else {
      writeTabToUrl(activeTab);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    function onPopState() {
      const fromUrl = readTabFromUrl();
      if (isTabId(fromUrl)) setActiveTabStorage(fromUrl);
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [setActiveTabStorage]);

  const setActiveTab = useCallback(
    (id: string) => {
      setActiveTabStorage(id);
      writeTabToUrl(id);
    },
    [setActiveTabStorage],
  );
  const openApplications = useCallback(() => setActiveTab("apply"), [setActiveTab]);
  // Lazy tabs mount on first visit and then stay mounted, so their state
  // survives switching away (same as the eager tabs).
  const [visited, setVisited] = useState<ReadonlySet<string>>(() => new Set([activeTab]));
  if (!visited.has(activeTab)) setVisited(new Set(visited).add(activeTab));
  // Mounting useTheme here applies the persisted accent/mode as soon as the
  // page loads, even before the settings modal is ever opened.
  useTheme();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="px-4 py-7 text-(--fg)">
      <div className="mx-auto max-w-[1440px]">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h1 className="inline-flex items-center gap-1.5 text-[22px] font-semibold tracking-[-0.3px]">
            <Search size={20} className="inline shrink-0" /> {t("app.title")}
          </h1>
          <div className="panel flex items-center gap-1 rounded-full p-1">
            <div
              data-tour="lang"
              className="inline-flex overflow-hidden rounded-full border border-(--border)"
            >
              {(["uk", "en"] as Lang[]).map((l) => (
                <Button
                  key={l}
                  variant="ghost"
                  size="sm"
                  onClick={() => setLang(l)}
                  className={
                    "h-7 rounded-none px-3 text-[12px] " +
                    (lang === l ? "bg-(--accent) text-(--accent-fg) hover:bg-(--accent)/90 hover:text-(--accent-fg)" : "")
                  }
                >
                  {l === "uk" ? t("lang.ua") : t("lang.en")}
                </Button>
              ))}
            </div>
            <Button variant="ghost" size="icon" asChild className="rounded-full">
              <a
                data-tour="feedback"
                href={
                  process.env.NEXT_PUBLIC_FEEDBACK_URL ||
                  "https://github.com/KhomenkoSerhii/Job-Search/issues"
                }
                target="_blank"
                rel="noopener noreferrer"
                title={t("nav.feedback")}
                aria-label={t("nav.feedback")}
              >
                <MessageSquare size={15} className="inline shrink-0" />
              </a>
            </Button>
            <ThemeToggle />
            <Button
              data-tour="settings"
              variant="outline"
              size="icon"
              title={t("nav.settings")}
              aria-label={t("nav.settings")}
              onClick={() => setSettingsOpen(true)}
              className="rounded-full"
            >
              <Settings size={15} className="inline shrink-0" />
            </Button>
            <ProductTour />
          </div>
        </div>
        <div className="mb-5.5 text-[13px] text-(--muted)">{t("app.subtitle")}</div>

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
              id: "direct",
              label: <><Zap size={14} /> Прямі вакансії</>,
              content: activeTab === "direct" ? <DirectTab onOpenApplications={openApplications} /> : null,
            },
            {
              id: "startups",
              label: <><Rocket size={14} /> Стартапи</>,
              content: activeTab === "startups" ? <StartupsTab onOpenApplications={openApplications} /> : null,
            },
            {
              id: "feed",
              label: <><Rss size={14} /> Стрічка</>,
              content: activeTab === "feed" ? <FeedTab /> : null,
            },
            {
              id: "apply",
              label: <><Send size={14} /> Заявки</>,
              content: activeTab === "apply" ? <ApplyTab /> : null,
            },
            {
              id: "board",
              label: (
                <>
                  <SquareKanban size={14} className="inline shrink-0" /> {t("tabs.board")}
                </>
              ),
              content: visited.has("board") ? <BoardTab /> : null,
            },
            {
              id: "resources",
              label: (
                <>
                  <Globe size={14} className="inline shrink-0" /> {t("tabs.resources")}
                </>
              ),
              content: visited.has("resources") ? <ResourcesTab /> : null,
            },
            {
              id: "threads",
              label: (
                <>
                  <AtSign size={14} className="inline shrink-0" /> {t("tabs.threads")}
                </>
              ),
              content: visited.has("threads") ? <ThreadsSearchTab /> : null,
            },
          ]}
        />
      </div>
      {settingsOpen ? <SettingsModal onClose={() => setSettingsOpen(false)} /> : null}
    </div>
  );
}
