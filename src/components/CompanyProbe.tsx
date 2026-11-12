"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Check, Plus, Search } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ProbeFound {
  platform: string;
  slug: string;
  count: number;
}

export function CompanyProbe({
  onAdd,
  actionTarget,
}: {
  onAdd: (line: string) => void;
  /** When set, the "Find ATS" button is portaled there (e.g. a panel footer). */
  actionTarget?: HTMLElement | null;
}) {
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

  const findButton = (
    <Button variant="outline" size={actionTarget ? "sm" : undefined} disabled={busy} onClick={probe}>
      <Search /> {t("probe.findButton")}
    </Button>
  );

  return (
    <div>
      {actionTarget ? createPortal(findButton, actionTarget) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <Input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") probe();
          }}
          placeholder={t("probe.placeholder")}
          className="min-w-[180px] flex-1"
        />
        {actionTarget === undefined ? findButton : null}
      </div>
      <div className="mt-2 text-[12.5px] leading-loose">
        {message}
        {found.map((f) => {
          const line = `${f.platform}:${f.slug}`;
          return (
            <div key={line} className="inline-flex flex-wrap items-center gap-1.5">
              <Check size={13} className="inline shrink-0" /> <b>{line}</b> —{" "}
              {t("probe.foundCount", { count: f.count })}{" "}
              <Button
                variant="outline"
                size="sm"
                onClick={() => onAdd(line)}
                className="text-xs"
              >
                <Plus /> {t("probe.addButton")}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
