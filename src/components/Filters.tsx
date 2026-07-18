"use client";

import { Target, Waves } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import type { FilterState } from "@/lib/types";

// Дефолтні keywords/локації — дані, не UI-текст, тому не перекладаються.
export const DEFAULT_FILTERS: FilterState = {
  keywords:
    "frontend, front-end, react, typescript, software engineer, frontend engineer, web engineer, javascript",
  regions: "Ukraine, Poland, Europe, EMEA, Remote, Worldwide, Global",
  days: "7",
  remoteOnly: true,
  searchDesc: false,
};

const PRESETS: Record<string, FilterState> = {
  strict: {
    keywords:
      "frontend, front-end, react, typescript, fullstack, full stack, full-stack, web engineer",
    regions: "Ukraine, Poland, Europe",
    days: "7",
    remoteOnly: true,
    searchDesc: false,
  },
  wide: {
    keywords:
      "frontend, front-end, react, typescript, fullstack, full stack, full-stack, web engineer, javascript, software engineer",
    regions: "Ukraine, Poland, Europe, EMEA, Remote, Worldwide, Global",
    days: "",
    remoteOnly: true,
    searchDesc: true,
  },
};

export function Filters({
  value,
  onChange,
}: {
  value: FilterState;
  onChange: (next: FilterState) => void;
}) {
  const { t } = useI18n();

  const DAYS_OPTIONS: { value: string; label: string }[] = [
    { value: "", label: t("filters.days.any") },
    { value: "1", label: t("filters.days.24h") },
    { value: "3", label: t("filters.days.3d") },
    { value: "7", label: t("filters.days.7d") },
    { value: "14", label: t("filters.days.14d") },
    { value: "30", label: t("filters.days.30d") },
    { value: "90", label: t("filters.days.90d") },
  ];

  return (
    <div className="rounded-[14px] border border-(--border) bg-(--card) p-4.5 pb-5">
      <h2 className="mb-3.5 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
        {t("filters.title")}
      </h2>
      <div className="mb-3.5 flex flex-wrap items-center gap-2">
        <span className="text-xs text-(--muted)">{t("filters.presetsLabel")}</span>
        <button
          type="button"
          onClick={() => onChange(PRESETS.strict)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-[7px] border border-(--border) bg-(--card) px-2.5 py-1 text-xs font-semibold"
        >
          <Target size={13} className="inline shrink-0" /> {t("filters.presetStrict")}
        </button>
        <button
          type="button"
          onClick={() => onChange(PRESETS.wide)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-[7px] border border-(--border) bg-(--card) px-2.5 py-1 text-xs font-semibold"
        >
          <Waves size={13} className="inline shrink-0" /> {t("filters.presetWide")}
        </button>
      </div>
      <div className="mb-3.5">
        <label className="mb-1.5 block text-[13px] font-semibold">
          {t("filters.keywordsLabel")}
        </label>
        <input
          type="text"
          value={value.keywords}
          onChange={(e) => onChange({ ...value, keywords: e.target.value })}
          className="w-full rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2.5 text-sm text-(--fg)"
        />
      </div>
      <div className="mb-3.5 flex flex-wrap gap-3.5">
        <div className="min-w-[200px] flex-1">
          <label className="mb-1.5 block text-[13px] font-semibold">
            {t("filters.regionsLabel")}
          </label>
          <input
            type="text"
            value={value.regions}
            onChange={(e) => onChange({ ...value, regions: e.target.value })}
            className="w-full rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2.5 text-sm text-(--fg)"
          />
        </div>
        <div className="min-w-[200px] flex-1">
          <label className="mb-1.5 block text-[13px] font-semibold">
            {t("filters.daysLabel")}
          </label>
          <select
            value={value.days}
            onChange={(e) => onChange({ ...value, days: e.target.value })}
            className="w-full rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2.5 text-sm text-(--fg)"
          >
            {DAYS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <label className="mt-0.5 inline-flex items-center gap-2 text-[13px] font-semibold">
        <input
          type="checkbox"
          checked={value.remoteOnly}
          onChange={(e) => onChange({ ...value, remoteOnly: e.target.checked })}
        />
        {t("filters.remoteOnly")}
      </label>
      <label className="ml-4 inline-flex items-center gap-2 text-[13px] font-semibold">
        <input
          type="checkbox"
          checked={value.searchDesc}
          onChange={(e) => onChange({ ...value, searchDesc: e.target.checked })}
        />
        {t("filters.searchDesc")}
      </label>
      <label className="ml-4 inline-flex items-center gap-2 text-[13px] font-semibold">
        <input
          type="checkbox"
          checked={!!value.withSalary}
          onChange={(e) => onChange({ ...value, withSalary: e.target.checked })}
        />
        {t("filters.withSalary")}
      </label>
    </div>
  );
}
