"use client";

import { useState } from "react";
import { Check, Plus, Search } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";

interface ProbeFound {
  platform: string;
  slug: string;
  count: number;
}

export function CompanyProbe({ onAdd }: { onAdd: (line: string) => void }) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [found, setFound] = useState<ProbeFound[]>([]);

  const probe = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const slug = trimmed.toLowerCase().replace(/[^a-z0-9-]/g, "");
    setBusy(true);
    setFound([]);
    setMessage(t("probe.checking", { slug }));
    try {
      const r = await fetch(`/api/probe?name=${encodeURIComponent(trimmed)}`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data: { found: ProbeFound[] } = await r.json();
      if (!data.found.length) {
        setMessage(t("probe.notFound", { slug }));
      } else {
        setMessage("");
        setFound(data.found);
      }
    } catch (e) {
      setMessage(t("probe.error", { msg: (e as Error).message }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") probe();
          }}
          placeholder={t("probe.placeholder")}
          className="min-w-[180px] flex-1 rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2.5 text-sm text-(--fg)"
        />
        <button
          type="button"
          disabled={busy}
          onClick={probe}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-[9px] border border-(--border) bg-(--card) px-3.5 py-2 text-[13px] font-semibold text-(--fg) disabled:opacity-50"
        >
          <Search size={14} className="inline shrink-0" /> {t("probe.findButton")}
        </button>
      </div>
      <div className="mt-2 text-[12.5px] leading-loose">
        {message}
        {found.map((f) => {
          const line = `${f.platform}:${f.slug}`;
          return (
            <div key={line} className="inline-flex flex-wrap items-center gap-1.5">
              <Check size={13} className="inline shrink-0" /> <b>{line}</b> —{" "}
              {t("probe.foundCount", { count: f.count })}{" "}
              <button
                type="button"
                onClick={() => onAdd(line)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-[7px] border border-(--border) bg-(--card) px-2.5 py-1 text-xs font-semibold"
              >
                <Plus size={12} className="inline shrink-0" /> {t("probe.addButton")}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
