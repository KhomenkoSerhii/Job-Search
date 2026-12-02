"use client";

import { useRef, useState, type ReactNode } from "react";
import { Check, Coffee, Copy, Download, Upload } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import { loadJSON, saveJSON } from "@/hooks/useLocalStorage";
import type { AiScore, StatusMap } from "@/lib/types";
import { mergeFavourites, type FavouriteMap } from "@/lib/favourites";
import type { RemovedMap } from "@/lib/status-sync";
import { Panel, PanelFooter } from "@/components/layout/Panel";
import { Button } from "@/components/ui/button";
import { SuccessMsg } from "@/components/settings/shared";
import { loadProfile } from "@/components/settings/useProfile";

const KEY_STATUS = "jobSearchBuilder.status.v1";
const KEY_REMOVED = "jobSearchBuilder.statusRemoved.v1";
const KEY_AI = "jobSearchBuilder.ai.v1";
const KEY_FAVOURITES = "jobSearchBuilder.favourites.v1";

// Inlined at build time; empty/undefined hides the tip jar link entirely.
const TIP_URL = process.env.NEXT_PUBLIC_TIP_URL;
// Crypto tip: a USDT TRC-20 address, shown with a copy button. Set later with a
// single env line on Vercel, no code change.
const TIP_USDT_TRC20 = process.env.NEXT_PUBLIC_TIP_USDT_TRC20;

interface BackupFile {
  statuses: StatusMap;
  profile: string;
  aiScores: Record<string, AiScore>;
  favourites: FavouriteMap;
  exportedAt: number;
}

export function HelpSection({ onProfileImported }: { onProfileImported: (value: string) => void }) {
  const { t } = useI18n();
  const [importMsg, setImportMsg] = useState<ReactNode>("");
  const [tipCopied, setTipCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExport = () => {
    const backup: BackupFile = {
      statuses: loadJSON<StatusMap>(KEY_STATUS, {}),
      profile: loadProfile(),
      aiScores: loadJSON<Record<string, AiScore>>(KEY_AI, {}),
      favourites: loadJSON<FavouriteMap>(KEY_FAVOURITES, {}),
      exportedAt: Date.now(),
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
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

        // Merge statuses by ts (newer wins) — same rule as KV sync — never drop
        // a note the incoming record doesn't carry.
        if (parsed.statuses && typeof parsed.statuses === "object") {
          const current = loadJSON<StatusMap>(KEY_STATUS, {});
          const merged: StatusMap = { ...current };
          const removed = loadJSON<RemovedMap>(KEY_REMOVED, {});
          for (const [url, incoming] of Object.entries(parsed.statuses)) {
            const cur = merged[url];
            // Restoring a deleted entry counts as a new change, or the next sync would delete it again.
            const restored = !cur && (removed[url] ?? 0) >= incoming.ts;
            if (!cur || incoming.ts >= cur.ts) merged[url] = { ...cur, ...incoming, ...(restored ? { ts: Date.now() } : {}) };
            count += 1;
          }
          saveJSON(KEY_STATUS, merged);
        }

        // Overwrite the profile only if the import actually has one. Handed up so
        // the profile editor reflects it immediately.
        if (parsed.profile && parsed.profile.trim()) {
          onProfileImported(parsed.profile);
        }

        if (parsed.aiScores && typeof parsed.aiScores === "object") {
          const current = loadJSON<Record<string, AiScore>>(KEY_AI, {});
          saveJSON(KEY_AI, { ...current, ...parsed.aiScores });
        }

        // Merged per id by ts — the same rule as statuses and KV sync — so
        // importing an older backup cannot silently undo a newer change.
        if (parsed.favourites && typeof parsed.favourites === "object") {
          const current = loadJSON<FavouriteMap>(KEY_FAVOURITES, {});
          saveJSON(KEY_FAVOURITES, mergeFavourites(current, parsed.favourites));
        }

        setImportMsg(<SuccessMsg>{t("settings.help.importSuccess", { n: count })}</SuccessMsg>);
      } catch {
        setImportMsg(t("settings.help.importError"));
      }
    };
    reader.readAsText(file);
  };

  return (
    <Panel
      headingLevel={3}
      className="md:col-span-2"
      title={t("settings.section.help")}
      footer={
        <PanelFooter
          start={
            <>
              <Button variant="outline" onClick={handleExport}>
                <Download size={14} className="inline shrink-0" /> {t("settings.help.export")}
              </Button>
              <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
                <Upload size={14} className="inline shrink-0" /> {t("settings.help.import")}
              </Button>
              {importMsg ? <span className="text-xs text-(--muted)">{importMsg}</span> : null}
            </>
          }
        />
      }
    >

      {TIP_URL ? (
        <div className="mb-3 flex flex-wrap items-center gap-3 text-[13px]">
          <a
            href={TIP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-(--accent-text) hover:underline"
          >
            <Coffee size={14} className="inline shrink-0" /> {t("settings.help.tipJar")}
          </a>
        </div>
      ) : null}

      {TIP_USDT_TRC20 ? (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px]">
          <span className="inline-flex items-center gap-1.5 text-(--muted)">
            <Coffee size={13} className="inline shrink-0" /> {t("settings.help.tipUsdt")}
          </span>
          <code className="rounded-[7px] border border-(--border) bg-(--bg) px-2 py-0.5 text-[12px] break-all">
            {TIP_USDT_TRC20}
          </code>
          <Button
            variant="outline"
            size="icon"
            title={t("settings.help.tipCopy")}
            onClick={() => {
              navigator.clipboard.writeText(TIP_USDT_TRC20);
              setTipCopied(true);
              setTimeout(() => setTipCopied(false), 1200);
            }}
            className="size-7"
          >
            {tipCopied ? (
              <Check size={13} className="inline shrink-0" />
            ) : (
              <Copy size={13} className="inline shrink-0" />
            )}
          </Button>
        </div>
      ) : null}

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
    </Panel>
  );
}
