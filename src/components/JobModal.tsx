"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import type { JobStatus, JobStatusEntry, StatusMap } from "@/lib/types";

const MAX_DESCRIPTION_LEN = 5000;

const STATUSES: { status: JobStatus; labelKey: string }[] = [
  { status: "star", labelKey: "board.col.star" },
  { status: "applied", labelKey: "board.col.applied" },
  { status: "screening", labelKey: "board.col.screening" },
  { status: "interview", labelKey: "board.col.interview" },
  { status: "offer", labelKey: "board.col.offer" },
  { status: "rejected", labelKey: "board.col.rejected" },
];

function fmtDateInput(ts: number | null | undefined): string {
  if (!ts) return "";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

function parseDateInput(value: string): number | null {
  if (!value) return null;
  const ts = new Date(`${value}T00:00:00`).getTime();
  return Number.isNaN(ts) ? null : ts;
}

export function JobModal({
  urlKey,
  entry,
  defaultStatus,
  statusMap,
  onChange,
  onClose,
}: {
  // urlKey === null → create mode. Otherwise edit mode for statusMap[urlKey].
  urlKey: string | null;
  entry: JobStatusEntry | null;
  defaultStatus: JobStatus;
  statusMap: StatusMap;
  onChange: (next: StatusMap) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const isEdit = urlKey !== null && entry !== null;

  const [company, setCompany] = useState(entry?.company ?? "");
  const [title, setTitle] = useState(entry?.title ?? "");
  const [description, setDescription] = useState(entry?.description ?? "");
  const [status, setStatus] = useState<JobStatus>(entry?.status ?? defaultStatus);
  const [note, setNote] = useState(entry?.note ?? "");
  const [followup, setFollowup] = useState(fmtDateInput(entry?.followupAt));
  const [error, setError] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleSave = () => {
    if (!company.trim() || !title.trim()) {
      setError(t("job.required"));
      return;
    }

    if (isEdit && urlKey) {
      const prev = statusMap[urlKey];
      const nextEntry: JobStatusEntry = {
        ...prev,
        status,
        company: company.trim(),
        title: title.trim(),
        description: description.slice(0, MAX_DESCRIPTION_LEN),
        note: note.trim() ? note.trim() : undefined,
        followupAt: parseDateInput(followup),
        ts: Date.now(),
      };
      onChange({ ...statusMap, [urlKey]: nextEntry });
    } else {
      const key = `manual:${crypto.randomUUID()}`;
      const nextEntry: JobStatusEntry = {
        status,
        ts: Date.now(),
        title: title.trim(),
        company: company.trim(),
        description: description.slice(0, MAX_DESCRIPTION_LEN),
        manual: true,
      };
      onChange({ ...statusMap, [key]: nextEntry });
    }
    onClose();
  };

  const handleDelete = () => {
    if (!isEdit || !urlKey) return;
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      return;
    }
    const next = { ...statusMap };
    delete next[urlKey];
    onChange(next);
    onClose();
  };

  const href = isEdit && entry && !entry.manual ? (entry.url ?? urlKey ?? undefined) : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-2 sm:px-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-[640px] overflow-y-auto rounded-[14px] border border-(--border) bg-(--card) p-5 sm:max-h-[90vh]"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[16px] font-semibold">
            {isEdit ? t("job.editTitle") : t("job.createTitle")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("settings.close")}
            className="inline-flex cursor-pointer items-center rounded-[7px] border border-(--border) bg-(--bg) px-2.5 py-1 text-sm text-(--fg)"
          >
            <X size={14} className="inline shrink-0" />
          </button>
        </div>

        {href ? (
          <div className="mb-3">
            <a
              href={href}
              target="_blank"
              rel="noopener"
              className="text-[13px] font-semibold text-(--accent) hover:underline"
            >
              {t("job.open")} ↗
            </a>
          </div>
        ) : null}

        <div className="mb-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[13px] font-semibold">
              {t("job.company")} *
            </label>
            <input
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              className="w-full rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2 text-sm text-(--fg)"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[13px] font-semibold">
              {t("job.title")} *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2 text-sm text-(--fg)"
            />
          </div>
        </div>

        <div className="mb-3">
          <label className="mb-1.5 block text-[13px] font-semibold">
            {t("job.column")}
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as JobStatus)}
            className="w-full rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2 text-sm text-(--fg)"
          >
            {STATUSES.map((c) => (
              <option key={c.status} value={c.status}>
                {t(c.labelKey)}
              </option>
            ))}
          </select>
        </div>

        <div className="mb-3">
          <label className="mb-1.5 block text-[13px] font-semibold">
            {t("job.description")}
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value.slice(0, MAX_DESCRIPTION_LEN))}
            rows={6}
            className="w-full resize-y rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2.5 text-sm text-(--fg)"
          />
          <div className="mt-1 text-right text-xs text-(--muted)">
            {description.length}/{MAX_DESCRIPTION_LEN}
          </div>
        </div>

        {isEdit ? (
          <div className="mb-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold">
                {t("job.note")}
              </label>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                className="w-full resize-y rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2 text-sm text-(--fg)"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold">
                {t("job.followup")}
              </label>
              <input
                type="date"
                value={followup}
                onChange={(e) => setFollowup(e.target.value)}
                className="w-full rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2 text-sm text-(--fg)"
              />
            </div>
          </div>
        ) : null}

        {error ? <div className="mb-2 text-xs text-(--bad, #e05555)">{error}</div> : null}

        <div className="mt-4 flex items-center justify-between">
          <div>
            {isEdit ? (
              <button
                type="button"
                onClick={handleDelete}
                className="cursor-pointer rounded-[9px] border border-(--border) bg-(--bg) px-3.5 py-2 text-[13px] font-semibold text-(--fg)"
              >
                {confirmingDelete ? t("job.deleteConfirm") : t("job.delete")}
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-[9px] border border-(--border) bg-(--card) px-3.5 py-2 text-[13px] font-semibold text-(--fg)"
            >
              {t("job.discard")}
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="cursor-pointer rounded-[9px] border border-(--accent) bg-(--accent) px-3.5 py-2 text-[13px] font-semibold text-(--accent-fg)"
            >
              {t("job.save")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
