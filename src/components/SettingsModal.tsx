"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/hooks/useI18n";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getSettings } from "@/components/settings/api";
import type { SettingsStatusWithDigest } from "@/components/settings/shared";
import { useProfile } from "@/components/settings/useProfile";
import { ThemeSection } from "@/components/settings/ThemeSection";
import { TelegramSection } from "@/components/settings/TelegramSection";
import { ProfileSection } from "@/components/settings/ProfileSection";
import { HelpSection } from "@/components/settings/HelpSection";

// Thin shell: it fetches the deployment status once and owns the two things more
// than one panel needs — that status, and the candidate profile (edited by the
// profile panel, overwritten by a backup import in the help panel). Everything
// else lives inside the panel that uses it.
//
// The interface language is deliberately not here: the header already has a
// UA/EN switch, so a second copy inside the modal was pure duplication.
export function SettingsModal({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const profile = useProfile();

  // null covers both "still loading" and "the request failed" — the Telegram
  // panel renders the same "unknown" state for either, so a separate error flag
  // (which could only ever be true while this stayed null) earned nothing.
  const [status, setStatus] = useState<SettingsStatusWithDigest | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getSettings<SettingsStatusWithDigest>();
        if (!cancelled) setStatus(data);
      } catch {
        // leaves `status` null, which renders as "unknown"
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="max-w-[860px]">
        <DialogHeader className="mb-4">
          <DialogTitle>{t("settings.title")}</DialogTitle>
        </DialogHeader>

        {/* Explicit columns rather than auto-flow: the Telegram panel is several
            times taller than the others, so letting the grid place items by row
            left a screen-high gap under the short ones. */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 md:items-start">
          <div className="flex flex-col gap-5">
            <ThemeSection />
            <ProfileSection profile={profile} status={status} onStatusChange={setStatus} />
          </div>
          <TelegramSection status={status} onStatusChange={setStatus} />
          <HelpSection onProfileImported={profile.persist} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
