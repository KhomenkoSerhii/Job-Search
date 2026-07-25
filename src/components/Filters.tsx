"use client";

import { Target, Waves } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import type { FilterState } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

// Default keywords/locations are data, not UI text, so they are not translated.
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

  const DAYS_LABEL = DAYS_OPTIONS.find((o) => o.value === value.days)?.label;

  return (
    <Accordion
      type="single"
      collapsible
      defaultValue="filters"
      className="rounded-[14px] border border-(--border) bg-(--card) px-4.5"
    >
      <AccordionItem value="filters" className="border-b-0">
        <AccordionTrigger className="py-4 text-[13px] font-semibold tracking-wide text-(--muted) uppercase hover:no-underline">
          {t("filters.title")}
        </AccordionTrigger>
        <AccordionContent className="pb-5">
          <div className="mb-3.5 flex flex-wrap items-center gap-2">
            <span className="text-xs text-(--muted)">{t("filters.presetsLabel")}</span>
            <Button variant="outline" size="sm" onClick={() => onChange(PRESETS.strict)} className="text-xs">
              <Target /> {t("filters.presetStrict")}
            </Button>
            <Button variant="outline" size="sm" onClick={() => onChange(PRESETS.wide)} className="text-xs">
              <Waves /> {t("filters.presetWide")}
            </Button>
          </div>
          <div className="mb-3.5">
            <Label className="mb-1.5">{t("filters.keywordsLabel")}</Label>
            <Input
              type="text"
              value={value.keywords}
              onChange={(e) => onChange({ ...value, keywords: e.target.value })}
            />
          </div>
          <div className="mb-3.5 flex flex-wrap gap-3.5">
            <div className="min-w-[200px] flex-1">
              <Label className="mb-1.5">{t("filters.regionsLabel")}</Label>
              <Input
                type="text"
                value={value.regions}
                onChange={(e) => onChange({ ...value, regions: e.target.value })}
              />
            </div>
            <div className="min-w-[200px] flex-1">
              <Label className="mb-1.5">{t("filters.daysLabel")}</Label>
              <Select
                value={value.days || "any"}
                onValueChange={(v) => onChange({ ...value, days: v === "any" ? "" : v })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>{DAYS_LABEL}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {DAYS_OPTIONS.map((o) => (
                    <SelectItem key={o.value || "any"} value={o.value || "any"}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            <Label className="cursor-pointer font-semibold">
              <Checkbox
                checked={value.remoteOnly}
                onCheckedChange={(c) => onChange({ ...value, remoteOnly: c === true })}
              />
              {t("filters.remoteOnly")}
            </Label>
            <Label className="cursor-pointer font-semibold">
              <Checkbox
                checked={value.searchDesc}
                onCheckedChange={(c) => onChange({ ...value, searchDesc: c === true })}
              />
              {t("filters.searchDesc")}
            </Label>
            <Label className="cursor-pointer font-semibold">
              <Checkbox
                checked={!!value.withSalary}
                onCheckedChange={(c) => onChange({ ...value, withSalary: c === true })}
              />
              {t("filters.withSalary")}
            </Label>
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
