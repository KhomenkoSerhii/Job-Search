"use client";

import { useI18n } from "@/hooks/useI18n";
import { useTheme, effectiveAccent, ACCENT_PRESETS, type ThemeMode } from "@/hooks/useTheme";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { SectionHeading } from "@/components/settings/shared";

// Self-contained: theme lives in its own hook, so this panel needs no props.
export function ThemeSection() {
  const { t } = useI18n();
  const [theme, setTheme, { resolved }] = useTheme();
  const activeAccent = effectiveAccent(theme, resolved).toLowerCase();

  return (
    <section className="mb-0">
      <SectionHeading>{t("settings.section.theme")}</SectionHeading>

      <div className="mb-3">
        <Label className="mb-1.5">{t("settings.theme.mode")}</Label>
        <div className="inline-flex overflow-hidden rounded-[9px] border border-(--border)">
          {(
            [
              ["auto", t("settings.theme.auto")],
              ["light", t("settings.theme.light")],
              ["dark", t("settings.theme.dark")],
            ] as [ThemeMode, string][]
          ).map(([mode, label]) => (
            <Button
              key={mode}
              variant="ghost"
              size="sm"
              onClick={() => setTheme((prev) => ({ ...prev, mode }))}
              className={
                "rounded-none " +
                (theme.mode === mode
                  ? "bg-(--accent) text-(--accent-fg) hover:bg-(--accent)/90 hover:text-(--accent-fg)"
                  : "")
              }
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      <div>
        <Label className="mb-1.5">{t("settings.theme.accent")}</Label>
        <div className="flex flex-wrap items-center gap-2">
          {ACCENT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              title={preset.label}
              onClick={() => setTheme((prev) => ({ ...prev, accent: preset.value }))}
              style={{ background: preset.value }}
              className={
                "h-7 w-7 cursor-pointer rounded-full border-2 " +
                (activeAccent === preset.value.toLowerCase()
                  ? "border-(--fg)"
                  : "border-(--border)")
              }
            />
          ))}
          <input
            type="color"
            title={t("settings.theme.customColor")}
            value={effectiveAccent(theme, resolved)}
            onChange={(e) => setTheme((prev) => ({ ...prev, accent: e.target.value }))}
            className="h-7 w-9 cursor-pointer rounded-[7px] border border-(--border) bg-(--bg) p-0.5"
          />
        </div>
      </div>
    </section>
  );
}
