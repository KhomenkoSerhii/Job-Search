"use client";

import { useI18n } from "@/hooks/useI18n";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { postSettings } from "@/components/settings/api";
import { useAsyncAction } from "@/components/settings/useAsyncAction";
import {
  SectionHeading,
  StatusRow,
  SuccessMsg,
  type SettingsStatusWithDigest,
} from "@/components/settings/shared";
import type { ProfileState } from "@/components/settings/useProfile";

const MAX_PROFILE_LEN = 2000;

export function ProfileSection({
  profile,
  status,
  onStatusChange,
}: {
  profile: ProfileState;
  status: SettingsStatusWithDigest | null;
  onStatusChange: (status: SettingsStatusWithDigest) => void;
}) {
  const { t } = useI18n();
  const kvOk = status?.kv ?? false;
  const action = useAsyncAction(t("settings.telegram.saveErrorGeneric"));

  const save = () =>
    action.run("save", async () => {
      // Written locally first: the profile is useful to AI scoring even on a
      // deployment with no KV, where the upload below is skipped entirely.
      profile.persist(profile.draft);
      if (kvOk) {
        onStatusChange(await postSettings<SettingsStatusWithDigest>({ profile: profile.draft }));
      }
      return <SuccessMsg>{t("settings.telegram.saveSuccess")}</SuccessMsg>;
    });

  return (
    <section className="mb-0">
      <SectionHeading>{t("settings.section.profile")}</SectionHeading>

      <div className="mb-3 rounded-[9px] border border-(--border) bg-(--bg) px-3 py-1">
        <StatusRow
          label={t("settings.profile.statusLabel")}
          ok={Boolean(status?.profileSaved) || profile.saved}
        />
      </div>

      <Textarea
        value={profile.draft}
        onChange={(e) => profile.setDraft(e.target.value.slice(0, MAX_PROFILE_LEN))}
        placeholder={t("settings.profile.placeholder")}
        rows={6}
        className="mb-1.5 resize-y"
      />
      <div className="mb-2 flex items-center justify-between text-xs text-(--muted)">
        <span>{t("settings.profile.hint")}</span>
        <span>
          {profile.draft.length}/{MAX_PROFILE_LEN}
        </span>
      </div>

      <div className="mb-2 flex items-center gap-2.5">
        <Button disabled={action.pending === "save"} onClick={save}>
          {action.pending === "save" ? t("settings.telegram.saving") : t("settings.telegram.save")}
        </Button>
        {action.message ? <span className="text-xs text-(--muted)">{action.message}</span> : null}
      </div>
    </section>
  );
}
