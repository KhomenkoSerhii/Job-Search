"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
const InboxTab = dynamic(() => import("@/components/direct/InboxTab"));
const DirectTab = dynamic(() => import("@/components/direct/DirectTab"));
const StartupsTab = dynamic(() => import("@/components/direct/StartupsTab"));
const FeedTab = dynamic(() => import("@/components/direct/FeedTab"));
const ApplyTab = dynamic(() => import("@/components/direct/ApplyTab"));
const MonitorTab = dynamic(() => import("@/components/direct/MonitorTab"));
// Tabs without mount-time side effects load on first visit, so the initial
// bundle only carries the landing tab. JobsTab stays eager: it syncs job
// statuses from KV on mount, which the Board relies on.
const BoardTab = dynamic(() => import("@/components/BoardTab").then((mod) => mod.BoardTab));
const ThreadsSearchTab = dynamic(() =>
  import("@/components/ThreadsSearchTab").then((mod) => mod.ThreadsSearchTab),
);
const SettingsModal = dynamic(() => import("@/components/SettingsModal").then((mod) => mod.SettingsModal));
import { Search, MessageSquare, Settings, Zap, SquareKanban, Rocket, Send, Rss, AtSign, BookOpen, Inbox, Radio } from "lucide-react";
import { loadJSON, useLocalStorage } from "@/hooks/useLocalStorage";
import { useI18n, type Lang } from "@/hooks/useI18n";
import { useTheme } from "@/hooks/useTheme";
import { Tabs } from "@/components/Tabs";
import { Button } from "@/components/ui/button";
import { GoogleTab } from "@/components/GoogleTab";
import { JobsTab } from "@/components/JobsTab";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { ProductTour } from "@/components/ProductTour";
import { ResourcesDialog } from "@/components/ResourcesDialog";
import { navParams, resolveNav, type SectionId } from "@/lib/sections";

const KEY_NAV = "jobSearchBuilder.nav.v1";

interface Nav {
  section: SectionId;
  view: string | null;
}
const DEFAULT_NAV: Nav = { section: "inbox", view: "all" };
const KEY_LEGACY_TAB = "jobSearchBuilder.activeTab.v1";
const DEFAULT_VIEWS: Record<SectionId, string | null> = { inbox: "all", board: "kanban", search: "google", monitor: null };

function writeNavToUrl(nav: Nav) {
  const { tab, view } = navParams(nav.section, nav.view);
  const url = new URL(window.location.href);
  url.searchParams.set("tab", tab);
  if (view) url.searchParams.set("view", view);
  else url.searchParams.delete("view");
  window.history.replaceState(null, "", url);
}

const icon = (node: React.ReactNode, label: string) => (
  <>
    {node} {label}
  </>
);

export default function Home() {
  const [storedNav, setStoredNav] = useLocalStorage<Nav>(KEY_NAV, DEFAULT_NAV);
  const { t, lang, setLang } = useI18n();
  const [resourcesOpen, setResourcesOpen] = useState(false);
  // False until the first client-side resolution (URL or storage); the hydration
  // pass renders DEFAULT_NAV, which must not mount notifier tabs.
  const [navReady, setNavReady] = useState(false);
  // Sanitize whatever is stored (stale ids, hand-edited values).
  const nav = useMemo<Nav>(() => {
    const r = resolveNav(storedNav?.section ?? null, storedNav?.view ?? null);
    return { section: r.section, view: r.view };
  }, [storedNav]);

  // Last sub-view per section: each rail shows its own section's view, and
  // switching sections restores it. Seeded from the resolved nav on first load.
  const [views, setViews] = useState<Record<SectionId, string | null>>(DEFAULT_VIEWS);
  const recordView = useCallback((n: Nav) => setViews((v) => ({ ...v, [n.section]: n.view })), []);

  const applyNav = useCallback(
    (next: Nav) => {
      recordView(next);
      setStoredNav(next);
      writeNavToUrl(next);
    },
    [setStoredNav, recordView],
  );

  // URL wins over localStorage on first load (e.g. a shared /?tab=board link
  // or a legacy ?tab=apply), then keeps ?tab=&view= in sync via replaceState.
  useEffect(() => {
    const params = new URL(window.location.href).searchParams;
    const tab = params.get("tab");
    if (tab) {
      const r = resolveNav(tab, params.get("view"));
      // One-time init from the URL on mount; the URL isn't readable during SSR.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (r.resources) setResourcesOpen(true);
      applyNav({ section: r.section, view: r.view });
    } else {
      const stored = loadJSON<Nav | null>(KEY_NAV, null);
      // Migrate the pre-redesign single-tab key when no nav has been stored yet.
      const legacy = stored ? null : loadJSON<string | null>(KEY_LEGACY_TAB, null);
      const r = stored
        ? resolveNav(stored.section ?? null, stored.view ?? null)
        : resolveNav(typeof legacy === "string" ? legacy : null, null);
      const resolved = { section: r.section, view: r.view };
      if (!stored && typeof legacy === "string") applyNav(resolved);
      else {
        recordView(resolved);
        writeNavToUrl(resolved);
      }
    }
    setNavReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    function onPopState() {
      const params = new URL(window.location.href).searchParams;
      const r = resolveNav(params.get("tab"), params.get("view"));
      if (r.resources) setResourcesOpen(true);
      const next = { section: r.section, view: r.view };
      recordView(next);
      setStoredNav(next);
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [setStoredNav, recordView]);


  const setSection = useCallback(
    (id: string) => {
      const r = resolveNav(id, views[id as SectionId] ?? null);
      applyNav({ section: r.section, view: r.view });
    },
    [applyNav, views],
  );
  const setView = useCallback(
    (view: string) => {
      const r = resolveNav(nav.section, view);
      applyNav({ section: r.section, view: r.view });
    },
    [applyNav, nav.section],
  );
  const openApplications = useCallback(() => applyNav({ section: "board", view: "applications" }), [applyNav]);

  const { section, view } = nav;
  // Lazy tabs mount on first visit and then stay mounted, so their state
  // survives switching away. Keys: "<section>" and "<section>/<view>".
  const [visited, setVisited] = useState<ReadonlySet<string>>(() => new Set());
  const navKeys = [section, `${section}/${view}`];
  if (navKeys.some((k) => !visited.has(k))) setVisited(new Set([...visited, ...navKeys]));
  const seen = (k: string) => visited.has(k) || navKeys.includes(k);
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
            <Button
              data-tour="resources"
              variant="ghost"
              size="icon"
              title={t("nav.resources")}
              aria-label={t("nav.resources")}
              onClick={() => setResourcesOpen(true)}
              className="rounded-full"
            >
              <BookOpen size={15} className="inline shrink-0" />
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
        <div className="mb-5.5" />

        <Tabs
          label={t("nav.sections")}
          active={section}
          onChange={setSection}
          tabs={[
            {
              id: "inbox",
              label: icon(<Inbox size={14} className="inline shrink-0" />, t("sections.inbox")),
              content: (
                <Tabs
                  label={t("sections.inbox")}
                  variant="underline"
                  active={views.inbox ?? "all"}
                  onChange={setView}
                  tabs={[
                    {
                      id: "all",
                      label: icon(<Inbox size={14} className="inline shrink-0" />, t("views.all")),
                      content: navReady && section === "inbox" && view === "all" ? <InboxTab onOpenApplications={openApplications} /> : null,
                    },
                    {
                      id: "direct",
                      label: icon(<Zap size={14} className="inline shrink-0" />, t("views.direct")),
                      content: navReady && section === "inbox" && view === "direct" ? <DirectTab onOpenApplications={openApplications} /> : null,
                    },
                    {
                      id: "startups",
                      label: icon(<Rocket size={14} className="inline shrink-0" />, t("views.startups")),
                      content: navReady && section === "inbox" && view === "startups" ? <StartupsTab onOpenApplications={openApplications} /> : null,
                    },
                    {
                      id: "feed",
                      label: icon(<Rss size={14} className="inline shrink-0" />, t("views.feed")),
                      content: navReady && section === "inbox" && view === "feed" ? <FeedTab /> : null,
                    },
                  ]}
                />
              ),
            },
            {
              id: "board",
              label: icon(<SquareKanban size={14} className="inline shrink-0" />, t("sections.board")),
              content: (
                <Tabs
                  label={t("sections.board")}
                  variant="underline"
                  active={views.board ?? "kanban"}
                  onChange={setView}
                  tabs={[
                    {
                      id: "kanban",
                      label: icon(<SquareKanban size={14} className="inline shrink-0" />, t("views.kanban")),
                      content: seen("board/kanban") ? <BoardTab /> : null,
                    },
                    {
                      id: "applications",
                      label: icon(<Send size={14} className="inline shrink-0" />, t("views.applications")),
                      content: navReady && section === "board" && view === "applications" ? <ApplyTab /> : null,
                    },
                  ]}
                />
              ),
            },
            {
              id: "search",
              label: icon(<Search size={14} className="inline shrink-0" />, t("sections.search")),
              content: (
                <Tabs
                  label={t("sections.search")}
                  variant="underline"
                  active={views.search ?? "google"}
                  onChange={setView}
                  tabs={[
                    {
                      id: "google",
                      label: icon(<Search size={14} className="inline shrink-0" />, t("views.google")),
                      content: <GoogleTab />,
                    },
                    {
                      id: "jobs",
                      label: icon(<Zap size={14} className="inline shrink-0" />, t("views.jobs")),
                      content: <JobsTab />,
                    },
                    {
                      id: "threads",
                      label: icon(<AtSign size={14} className="inline shrink-0" />, t("views.threads")),
                      content: seen("search/threads") ? <ThreadsSearchTab /> : null,
                    },
                  ]}
                />
              ),
            },
            {
              id: "monitor",
              label: icon(<Radio size={14} className="inline shrink-0" />, t("sections.monitor")),
              content: navReady && section === "monitor" ? <MonitorTab /> : null,
            },
          ]}
        />
      </div>
      <ResourcesDialog open={resourcesOpen} onOpenChange={setResourcesOpen} />
      {settingsOpen ? <SettingsModal onClose={() => setSettingsOpen(false)} /> : null}
    </div>
  );
}
