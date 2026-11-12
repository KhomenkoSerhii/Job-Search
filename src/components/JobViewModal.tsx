"use client";

import { useState } from "react";
import { Building2, Check, Copy, FileText } from "lucide-react";
import { useI18n, type Lang } from "@/hooks/useI18n";
import { getUserId } from "@/hooks/useUserId";
import type { AiScore, Job, JobStatus } from "@/lib/types";
import { buildStatusOptions, CompanyReviewLinks } from "@/components/JobsTable";
import { PanelFooter } from "@/components/layout/Panel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const KEY_PROFILE = "jobSearchBuilder.profile";

function scoreColor(score: number): string {
  if (score >= 7) return "text-(--ok)";
  if (score >= 4) return "text-(--muted)";
  return "text-[#dc2626]";
}

export function JobViewModal({
  job,
  status,
  onStatusChange,
  aiScore,
  onClose,
}: {
  job: Job;
  status: JobStatus | "";
  onStatusChange: (
    url: string,
    status: JobStatus | "",
    snapshot?: { title?: string; company?: string; url?: string },
  ) => void;
  aiScore?: AiScore;
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const STATUS_OPTIONS = buildStatusOptions(t);

  const [clLang, setClLang] = useState<Lang>(lang);
  const [clLoading, setClLoading] = useState(false);
  const [clError, setClError] = useState("");
  const [clText, setClText] = useState("");
  const [copied, setCopied] = useState(false);

  const generateCoverLetter = async () => {
    setClLoading(true);
    setClError("");
    setClText("");
    setCopied(false);
    try {
      const profile =
        typeof window !== "undefined"
          ? (window.localStorage.getItem(KEY_PROFILE) ?? "")
          : "";
      const r = await fetch("/api/cover-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-user-id": getUserId() },
        body: JSON.stringify({
          title: job.title,
          company: job.company,
          description: job.description,
          url: job.url,
          lang: clLang,
          profile,
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (r.status === 503 || r.status === 400) {
        setClError(data.error || t("jobView.coverLetter.error"));
        return;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setClText(data.letter || "");
    } catch (e) {
      setClError((e as Error).message || t("jobView.coverLetter.error"));
    } finally {
      setClLoading(false);
    }
  };

  const copyLetter = async () => {
    try {
      await navigator.clipboard.writeText(clText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard permission denied — not critical
    }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-[760px]">
        <DialogHeader className="mb-4 pr-8">
          <DialogTitle>
            <a href={job.url} target="_blank" rel="noopener" className="hover:underline">
              {job.title}
            </a>
          </DialogTitle>
          <div className="text-[13px] font-semibold text-(--accent-text)">{job.company}</div>
        </DialogHeader>

        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-(--muted)">
          <Badge variant="muted">{job.source}</Badge>
          {job.locations.length ? (
            <span title={job.locations.join(" · ")}>{job.locations.join(" · ")}</span>
          ) : null}
          {job.salary ? <span>{job.salary}</span> : null}
          {job.published ? <span>{job.published.slice(0, 10)}</span> : null}
        </div>

        {aiScore ? (
          <div className="mb-3 rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2.5">
            <div className="mb-1 flex items-center gap-2">
              <Badge variant="secondary" className={scoreColor(aiScore.score)}>
                {aiScore.score}/10
              </Badge>
              <span className="text-[13px] font-semibold">{t("jobView.aiVerdict")}</span>
            </div>
            <div className="text-[13px] text-(--fg)">{aiScore.verdict}</div>
            {aiScore.companyNote ? (
              <div className="mt-1.5 inline-flex items-center gap-1 text-[12px] text-(--muted)">
                <Building2 size={12} className="inline shrink-0" /> {aiScore.companyNote}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="mb-3">
          <div className="mb-1.5 text-[13px] font-semibold">{t("jobs.col.reviews")}</div>
          <CompanyReviewLinks company={job.company} t={t} />
        </div>

        <div className="mb-3">
          <div className="mb-1.5 text-[13px] font-semibold">{t("job.description")}</div>
          {job.description ? (
            <div className="max-h-[280px] overflow-y-auto rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2.5 text-[13px] whitespace-pre-wrap text-(--fg)">
              {job.description}
            </div>
          ) : (
            <div className="rounded-[9px] border border-dashed border-(--border) bg-(--bg) px-3 py-2.5 text-[12.5px] text-(--muted)">
              {t("jobView.descriptionStripped")}
            </div>
          )}
        </div>

        <div className="mb-3">
          <Label className="mb-1.5">{t("table.colStatus")}</Label>
          <Select
            value={status || "none"}
            onValueChange={(v) =>
              onStatusChange(job.url, v === "none" ? "" : (v as JobStatus), {
                title: job.title,
                company: job.company,
                url: job.url,
              })
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((o) => (
                <SelectItem key={o.value || "none"} value={o.value || "none"}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="rounded-[9px] border border-(--border) bg-(--bg) px-3 py-3">
          <div className="mb-2 flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold">
              <FileText size={14} className="inline shrink-0" /> {t("jobView.coverLetter.title")}
            </span>
            <div className="inline-flex overflow-hidden rounded-[9px] border border-(--border)">
              {(["uk", "en"] as Lang[]).map((l) => (
                <Button
                  key={l}
                  variant="ghost"
                  size="sm"
                  onClick={() => setClLang(l)}
                  className={
                    "h-7 rounded-none px-2.5 text-[12px] " +
                    (clLang === l ? "bg-(--accent) text-(--accent-fg) hover:bg-(--accent)/90 hover:text-(--accent-fg)" : "")
                  }
                >
                  {l === "uk" ? t("lang.ua") : t("lang.en")}
                </Button>
              ))}
            </div>
          </div>
          {clError ? (
            <div className="mb-2 text-xs text-(--bad, #e05555)">{clError}</div>
          ) : null}
          {clText ? (
            <div>
              <Textarea
                value={clText}
                onChange={(e) => setClText(e.target.value)}
                rows={10}
                className="mb-2 resize-y bg-card"
              />
            </div>
          ) : null}
          <PanelFooter
            start={
              clText ? (
                <Button variant="outline" size="sm" onClick={copyLetter}>
                  {copied ? (
                    <Check size={14} className="inline shrink-0" />
                  ) : (
                    <Copy size={14} className="inline shrink-0" />
                  )}{" "}
                  {copied ? t("jobView.coverLetter.copied") : t("jobView.coverLetter.copy")}
                </Button>
              ) : null
            }
            end={
              <Button size="sm" disabled={clLoading} onClick={generateCoverLetter}>
                {!clLoading ? <FileText size={14} className="inline shrink-0" /> : null}{" "}
                {clLoading
                  ? t("jobView.coverLetter.loading")
                  : t("jobView.coverLetter.button")}
              </Button>
            }
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
