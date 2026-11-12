"use client";

import { useState } from "react";
import { Pause, Play, Trash2 } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Panel, PanelFooter } from "@/components/layout/Panel";
import { postSettings, sendTelegramTest } from "@/components/settings/api";
import { useAsyncAction } from "@/components/settings/useAsyncAction";
import {
  StatusRow,
  SuccessMsg,
  type SettingsStatusWithDigest,
} from "@/components/settings/shared";

const MAX_DIGEST_LEN = 500;
const MAX_DIGEST_COMPANIES_LEN = 1500;

// Same literal defaults config.ts falls back to (env CRON_KEYWORDS / default
// keywords, and the hardcoded regions string) — used only as UI placeholders.
const DEFAULT_CRON_KEYWORDS_PLACEHOLDER =
  "frontend, front-end, react, typescript, fullstack, full stack";
const DEFAULT_CRON_REGIONS_PLACEHOLDER = "Ukraine, Poland, Europe, EMEA, Remote";

interface DigestFilters {
  keywords: string;
  regions: string;
  companies: string;
}

export function TelegramSection({
  status,
  onStatusChange,
}: {
  status: SettingsStatusWithDigest | null;
  onStatusChange: (status: SettingsStatusWithDigest) => void;
}) {
  const { t } = useI18n();
  const kvOk = status?.kv ?? false;

  const [token, setToken] = useState("");
  const [chatId, setChatId] = useState("");
  const [deleteBotConfirming, setDeleteBotConfirming] = useState(false);

  // The three digest fields are submitted together, so they are one value.
  const [digest, setDigest] = useState<DigestFilters>({ keywords: "", regions: "", companies: "" });
  const [digestPaused, setDigestPaused] = useState(false);

  // `status` is fetched by the parent and arrives after the first render, so the
  // form has to be filled once it lands. Done during render rather than in an
  // effect (React's documented pattern for state derived from changed input),
  // and only on the first arrival — a later status change, e.g. from pausing the
  // digest, must not wipe filters the user is midway through editing.
  const [filled, setFilled] = useState(false);
  if (status && !filled) {
    setFilled(true);
    setDigest({
      keywords: status.digest?.keywords ?? "",
      regions: status.digest?.regions ?? "",
      companies: status.digest?.companies ?? "",
    });
    setDigestPaused(Boolean(status.digestPaused));
  }

  // Only ever mounts on the client, so window is safe to read directly.
  const [origin] = useState(() => (typeof window === "undefined" ? "" : window.location.origin));

  const generic = t("settings.telegram.saveErrorGeneric");
  // Credentials save and the test message share one message area, so they share
  // one action; `pending` keeps their buttons independent.
  const credentials = useAsyncAction(generic);
  const digestAction = useAsyncAction(generic);
  const botAction = useAsyncAction(generic);

  const setDigestField = (field: keyof DigestFilters, value: string, max: number) =>
    setDigest((prev) => ({ ...prev, [field]: value.slice(0, max) }));

  const saveCredentials = () =>
    credentials.run("save", async () => {
      const data = await postSettings<SettingsStatusWithDigest & { webhook?: string }>({
        ...(token ? { telegramToken: token } : {}),
        ...(chatId ? { telegramChatId: chatId } : {}),
      });
      onStatusChange(data);
      setToken("");
      return (
        <SuccessMsg>
          {data.webhook === "registered"
            ? t("settings.telegram.saveSuccessWebhook")
            : data.webhook === "failed"
              ? t("settings.telegram.saveSuccessWebhookFailed")
              : t("settings.telegram.saveSuccess")}
        </SuccessMsg>
      );
    });

  const sendTest = () =>
    credentials.run("test", async () => {
      await sendTelegramTest();
      return <SuccessMsg>{t("settings.telegram.testSent")}</SuccessMsg>;
    });

  const saveDigest = () =>
    digestAction.run("save", async () => {
      const data = await postSettings<SettingsStatusWithDigest>({
        cronKeywords: digest.keywords,
        cronRegions: digest.regions,
        cronCompanies: digest.companies,
      });
      onStatusChange(data);
      return <SuccessMsg>{t("settings.telegram.saveSuccess")}</SuccessMsg>;
    });

  const togglePause = () =>
    botAction.run("pause", async () => {
      const data = await postSettings<SettingsStatusWithDigest>({ digestPaused: !digestPaused });
      onStatusChange(data);
      setDigestPaused(Boolean(data.digestPaused));
    });

  const deleteBot = () => {
    if (!deleteBotConfirming) {
      setDeleteBotConfirming(true);
      return;
    }
    return botAction
      .run("delete", async () => {
        const data = await postSettings<SettingsStatusWithDigest>({ deleteBot: true });
        onStatusChange(data);
        setDigestPaused(Boolean(data.digestPaused));
        return <SuccessMsg>{t("settings.telegram.deleteBotSuccess")}</SuccessMsg>;
      })
      .finally(() => setDeleteBotConfirming(false));
  };

  const webhookCurl = `curl -X POST "https://api.telegram.org/bot<TOKEN>/setWebhook" \\
  -H "Content-Type: application/json" \\
  -d '{"url": "${origin || "https://<your-domain>"}/api/telegram", "secret_token": "<TELEGRAM_WEBHOOK_SECRET>"}'`;

  const botConfigured = status && (status.telegram.kvConfig || status.telegram.env);

  return (
    <div className="flex flex-col gap-5">
    <Panel
      headingLevel={3}
      title={t("settings.section.telegram")}
      footer={
        <PanelFooter
          start={
            <>
              <Button
                variant="outline"
                disabled={credentials.pending === "test"}
                onClick={sendTest}
                title={t("settings.telegram.testTitle")}
              >
                {credentials.pending === "test"
                  ? t("settings.telegram.testing")
                  : t("settings.telegram.test")}
              </Button>
              {credentials.message ? (
                <span className="text-xs text-(--muted)">{credentials.message}</span>
              ) : null}
            </>
          }
          end={
            <Button disabled={!kvOk || credentials.pending === "save"} onClick={saveCredentials}>
              {credentials.pending === "save"
                ? t("settings.telegram.saving")
                : t("settings.telegram.save")}
            </Button>
          }
        />
      }
    >

      <div className="mb-3 rounded-[9px] border border-(--border) bg-(--bg) px-3 py-1">
        {!status ? (
          <div className="py-1.5 text-[13px] text-(--muted)">{t("settings.unknown")}</div>
        ) : (
          <>
            <StatusRow label={t("settings.telegram.statusEnv")} ok={status.telegram.env} />
            <StatusRow label={t("settings.telegram.statusKvConfig")} ok={status.telegram.kvConfig} />
            <StatusRow label={t("settings.telegram.statusKv")} ok={status.kv} />
            <StatusRow label={t("settings.telegram.statusAi")} ok={status.ai} />
            {status.telegram.chatIdMasked ? (
              <div className="flex items-center justify-between py-1.5 text-[13px]">
                <span className="text-(--muted)">{t("settings.telegram.chatIdMasked")}</span>
                <span>{status.telegram.chatIdMasked}</span>
              </div>
            ) : null}
          </>
        )}
      </div>

      {!kvOk ? (
        <div className="mb-3 text-xs text-(--muted)">
          {t("settings.telegram.needKv")}
          <br />
          {t("settings.telegram.noKvDeploy")}
        </div>
      ) : null}

      <div className="mb-2 flex flex-wrap gap-2.5">
        <Input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder={t("settings.telegram.tokenPlaceholder")}
          disabled={!kvOk}
          autoComplete="off"
          className="min-w-[200px] flex-1"
        />
        <Input
          type="text"
          value={chatId}
          onChange={(e) => setChatId(e.target.value)}
          placeholder={t("settings.telegram.chatIdPlaceholder")}
          disabled={!kvOk}
          className="min-w-[140px] flex-1"
        />
      </div>

      {botConfigured ? (
        <div className="mb-3">
          <div className="mb-2 flex items-center justify-between border-b border-(--border) py-1.5 text-[13px] last:border-b-0">
            <span className="text-(--muted)">{t("settings.telegram.digestLabel")}</span>
            <span className="inline-flex items-center gap-1">
              {digestPaused ? <Pause size={13} className="inline shrink-0" /> : null}
              {digestPaused
                ? t("settings.telegram.digestPausedLabel")
                : t("settings.telegram.digestActive")}
            </span>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="outline" disabled={!kvOk || botAction.pending === "pause"} onClick={togglePause}>
              {botAction.pending !== "pause" ? (
                digestPaused ? (
                  <Play size={14} className="inline shrink-0" />
                ) : (
                  <Pause size={14} className="inline shrink-0" />
                )
              ) : null}
              {botAction.pending === "pause"
                ? t("settings.telegram.pauseToggling")
                : digestPaused
                  ? t("settings.telegram.resume")
                  : t("settings.telegram.pause")}
            </Button>
            {status?.telegram.kvConfig ? (
              <Button
                variant={deleteBotConfirming ? "destructive" : "outline"}
                disabled={!kvOk || botAction.pending === "delete"}
                onClick={deleteBot}
              >
                <Trash2 size={14} className="inline shrink-0" />
                {deleteBotConfirming
                  ? t("settings.telegram.deleteBotConfirm")
                  : t("settings.telegram.deleteBot")}
              </Button>
            ) : null}
          </div>
          {botAction.message ? (
            <div className="mt-2 text-xs text-(--muted)">{botAction.message}</div>
          ) : null}
        </div>
      ) : null}

      <Accordion type="single" collapsible className="rounded-[9px] border border-(--border) px-3">
        <AccordionItem value="howto" className="border-b-0">
          <AccordionTrigger className="hover:no-underline">
            {t("settings.telegram.howToTitle")}
          </AccordionTrigger>
          <AccordionContent className="text-[12.5px] leading-relaxed text-(--muted)">
            <ol className="mb-2 list-decimal space-y-1.5 pl-4">
              <li>{t("settings.telegram.howTo.step1")}</li>
              <li>{t("settings.telegram.howTo.step2")}</li>
              <li>{t("settings.telegram.howTo.step3")}</li>
            </ol>
            <pre className="mb-2 overflow-x-auto rounded-[7px] border border-(--border) bg-(--bg) p-2.5 text-[11px] text-(--fg)">
              {webhookCurl}
            </pre>
            <div>{t("settings.telegram.howTo.note")}</div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>

    </Panel>

    <Panel
      headingLevel={3}
      title={t("settings.telegram.digestLabel")}
      footer={
        <PanelFooter
          start={
            digestAction.message ? (
              <span className="text-xs text-(--muted)">{digestAction.message}</span>
            ) : null
          }
          end={
            <Button disabled={!kvOk || digestAction.pending === "save"} onClick={saveDigest}>
              {digestAction.pending === "save"
                ? t("settings.telegram.saving")
                : t("settings.telegram.save")}
            </Button>
          }
        />
      }
    >
      <div>
        <Label className="mb-1.5">{t("settings.digest.keywordsLabel")}</Label>
        <Input
          type="text"
          value={digest.keywords}
          onChange={(e) => setDigestField("keywords", e.target.value, MAX_DIGEST_LEN)}
          placeholder={DEFAULT_CRON_KEYWORDS_PLACEHOLDER}
          disabled={!kvOk}
          className="mb-2"
        />
        <Label className="mb-1.5">{t("settings.digest.regionsLabel")}</Label>
        <Input
          type="text"
          value={digest.regions}
          onChange={(e) => setDigestField("regions", e.target.value, MAX_DIGEST_LEN)}
          placeholder={DEFAULT_CRON_REGIONS_PLACEHOLDER}
          disabled={!kvOk}
          className="mb-1.5"
        />
        <div className="mb-2 text-xs text-(--muted)">{t("settings.digest.hint")}</div>
        <Label className="mb-1.5">{t("settings.digest.companiesLabel")}</Label>
        <Textarea
          value={digest.companies}
          onChange={(e) => setDigestField("companies", e.target.value, MAX_DIGEST_COMPANIES_LEN)}
          placeholder={t("settings.digest.companiesPlaceholder")}
          disabled={!kvOk}
          rows={3}
          className="mb-1.5 resize-y"
        />
        <div className="text-xs text-(--muted)">{t("settings.digest.companiesHint")}</div>
      </div>
    </Panel>
    </div>
  );
}
