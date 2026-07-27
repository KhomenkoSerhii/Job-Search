"use client";

import Link from "next/link";
import { useI18n } from "@/hooks/useI18n";
import { SITE_NAME } from "@/lib/site";

// Fixed rather than read from the clock: reading the year during render is
// impure, and on a prerendered page it would also differ between the build and
// the visitor's machine across a New Year boundary.
const COPYRIGHT_YEAR = 2026;

export function Footer() {
  const { t } = useI18n();

  return (
    <footer className="mx-auto w-full max-w-[1440px] px-4 pt-4 pb-5 text-[12.5px] text-(--muted)">
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--border) pt-4">
        <span>
          © {COPYRIGHT_YEAR} {SITE_NAME}
        </span>
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/terms" className="no-underline hover:text-(--fg)">
            {t("nav.terms")}
          </Link>
          <Link href="/privacy" className="no-underline hover:text-(--fg)">
            {t("nav.privacy")}
          </Link>
        </div>
      </div>
    </footer>
  );
}
