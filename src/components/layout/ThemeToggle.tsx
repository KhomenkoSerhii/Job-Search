"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { Moon, Sun } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import { useTheme } from "@/hooks/useTheme";
import { Button } from "@/components/ui/button";

export function ThemeToggle() {
  const { t } = useI18n();
  const [, , { resolved, toggleMode }] = useTheme();
  const label = resolved === "dark" ? t("theme.toggle.toLight") : t("theme.toggle.toDark");

  return (
    <Button
      data-tour="theme-toggle"
      variant="outline"
      size="icon"
      title={label}
      aria-label={label}
      onClick={toggleMode}
      className="rounded-full"
    >
      <AnimatePresence mode="wait" initial={false}>
        <m.span
          key={resolved}
          initial={{ rotate: -90, opacity: 0 }}
          animate={{ rotate: 0, opacity: 1 }}
          exit={{ rotate: 90, opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="inline-flex"
        >
          {resolved === "dark" ? <Sun size={15} /> : <Moon size={15} />}
        </m.span>
      </AnimatePresence>
    </Button>
  );
}
