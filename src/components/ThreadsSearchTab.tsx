"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import { Button } from "@/components/ui/button";
import { Panel, PanelFooter } from "@/components/layout/Panel";
import { Input } from "@/components/ui/input";
import { THREADS_PRESETS, threadsGoogleUrl, threadsSearchUrl } from "@/lib/threadsLinks";

export function ThreadsSearchTab() {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const q = query.trim();

  const links = [
    { key: "threads", href: threadsSearchUrl(q), label: t("threads.openThreads") },
    { key: "recent", href: threadsSearchUrl(q, true), label: t("threads.openRecent") },
    { key: "day", href: threadsGoogleUrl(q, "qdr:d"), label: t("threads.googleDay") },
    { key: "week", href: threadsGoogleUrl(q, "qdr:w"), label: t("threads.googleWeek") },
    { key: "month", href: threadsGoogleUrl(q, "qdr:m"), label: t("threads.googleMonth") },
  ];

  const renderLink = (link: (typeof links)[number], primary: boolean) =>
    q ? (
      <Button key={link.key} asChild variant={primary ? "default" : "outline"}>
        <a href={link.href} target="_blank" rel="noopener noreferrer">
          <ExternalLink size={14} className="inline shrink-0" />
          {link.label}
        </a>
      </Button>
    ) : (
      <Button key={link.key} variant={primary ? "default" : "outline"} disabled>
        <ExternalLink size={14} className="inline shrink-0" />
        {link.label}
      </Button>
    );

  return (
    <Panel
      title={t("tabs.threads")}
      footer={
        <PanelFooter
          start={links.slice(1).map((l) => renderLink(l, false))}
          end={renderLink(links[0], true)}
        />
      }
    >
      <p className="mb-3 max-w-[640px] text-[12.5px] text-(--muted)">{t("threads.note")}</p>

      <Input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t("threads.placeholder")}
        className="mb-2 max-w-[420px]"
      />

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11.5px] text-(--muted)">{t("threads.presets")}</span>
        {THREADS_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => setQuery(preset)}
            className="card-surface cursor-pointer rounded-full px-2.5 py-0.5 text-[11.5px] text-(--fg) hover:border-(--accent)"
          >
            {preset}
          </button>
        ))}
      </div>
    </Panel>
  );
}
