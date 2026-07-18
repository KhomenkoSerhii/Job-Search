"use client";

import { useEffect, useState } from "react";
import { Building2, Check, Copy, FileText, X } from "lucide-react";
import { useI18n, type Lang } from "@/hooks/useI18n";
import { getUserId } from "@/hooks/useUserId";
import type { AiScore, Job, JobStatus } from "@/lib/types";
import { buildStatusOptions, CompanyReviewLinks } from "@/components/JobsTable";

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-2 sm:px-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-[760px] overflow-y-auto rounded-[14px] border border-(--border) bg-(--card) p-5 sm:max-h-[90vh]"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold">
              <a
                href={job.url}
                target="_blank"
                rel="noopener"
                className="hover:underline"
              >
                {job.title}
              </a>
            </h2>
            <div className="mt-1 text-[13px] font-semibold text-(--accent)">
              {job.company}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("settings.close")}
            className="inline-flex cursor-pointer items-center rounded-[7px] border border-(--border) bg-(--bg) px-2.5 py-1 text-sm text-(--fg)"
          >
            <X size={14} className="inline shrink-0" />
          </button>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-(--muted)">
          <span className="rounded-full bg-(--chip) px-2 py-0.5 font-bold">
            {job.source}
          </span>
          {job.locations.length ? (
            <span title={job.locations.join(" · ")}>{job.locations.join(" · ")}</span>
          ) : null}
          {job.salary ? <span>{job.salary}</span> : null}
          {job.published ? <span>{job.published.slice(0, 10)}</span> : null}
        </div>

        {aiScore ? (
          <div className="mb-3 rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2.5">
            <div className="mb-1 flex items-center gap-2">
              <span
                className={
                  "rounded-full bg-(--chip) px-1.5 py-0.5 text-[11px] font-bold " +
                  scoreColor(aiScore.score)
                }
              >
                {aiScore.score}/10
              </span>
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
          <label className="mb-1.5 block text-[13px] font-semibold">
            {t("table.colStatus")}
          </label>
          <select
            value={status}
            onChange={(e) =>
              onStatusChange(job.url, e.target.value as JobStatus | "", {
                title: job.title,
                company: job.company,
                url: job.url,
              })
            }
            className="rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2 text-sm text-(--fg)"
          >
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value || "none"} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div className="rounded-[9px] border border-(--border) bg-(--bg) px-3 py-3">
          <div className="mb-2 flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold">
              <FileText size={14} className="inline shrink-0" /> {t("jobView.coverLetter.title")}
            </span>
            <div className="inline-flex overflow-hidden rounded-[9px] border border-(--border)">
              {(["uk", "en"] as Lang[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setClLang(l)}
                  className={
                    "cursor-pointer px-2.5 py-1 text-[12px] font-semibold " +
                    (clLang === l
                      ? "bg-(--accent) text-(--accent-fg)"
                      : "bg-(--card) text-(--fg)")
                  }
                >
                  {l === "uk" ? t("lang.ua") : t("lang.en")}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={clLoading}
              onClick={generateCoverLetter}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[9px] border border-(--accent) bg-(--accent) px-3.5 py-1.5 text-[13px] font-semibold text-(--accent-fg) disabled:opacity-50"
            >
              {!clLoading ? <FileText size={14} className="inline shrink-0" /> : null}{" "}
              {clLoading
                ? t("jobView.coverLetter.loading")
                : t("jobView.coverLetter.button")}
            </button>
          </div>
          {clError ? (
            <div className="mb-2 text-xs text-(--bad, #e05555)">{clError}</div>
          ) : null}
          {clText ? (
            <div>
              <textarea
                value={clText}
                onChange={(e) => setClText(e.target.value)}
                rows={10}
                className="mb-2 w-full resize-y rounded-[9px] border border-(--border) bg-(--card) px-3 py-2.5 text-sm text-(--fg)"
              />
              <button
                type="button"
                onClick={copyLetter}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[9px] border border-(--border) bg-(--card) px-3.5 py-1.5 text-[13px] font-semibold text-(--fg)"
              >
                {copied ? (
                  <Check size={14} className="inline shrink-0" />
                ) : (
                  <Copy size={14} className="inline shrink-0" />
                )}{" "}
                {copied ? t("jobView.coverLetter.copied") : t("jobView.coverLetter.copy")}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
