"use client";

import { useId, useState } from "react";
import { useI18n } from "@/hooks/useI18n";
import type { JobStatus, JobStatusEntry, StatusMap } from "@/lib/types";
import { PanelFooter } from "@/components/layout/Panel";
import { BoardJobDetails } from "@/components/direct/BoardJobDetails";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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
  const fid = useId();
  const isEdit = urlKey !== null && entry !== null;

  const [company, setCompany] = useState(entry?.company ?? "");
  const [title, setTitle] = useState(entry?.title ?? "");
  const [description, setDescription] = useState(entry?.description ?? "");
  const [status, setStatus] = useState<JobStatus>(entry?.status ?? defaultStatus);
  const [note, setNote] = useState(entry?.note ?? "");
  const [followup, setFollowup] = useState(fmtDateInput(entry?.followupAt));
  const [error, setError] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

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
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader className="mb-4">
          <DialogTitle>
            {isEdit ? t("job.editTitle") : t("job.createTitle")}
          </DialogTitle>
        </DialogHeader>

        {href ? (
          <div className="mb-3">
            <a
              href={href}
              target="_blank"
              rel="noopener"
              className="text-[13px] font-semibold text-(--accent-text) hover:underline"
            >
              {t("job.open")} ↗
            </a>
          </div>
        ) : null}

        {href ? <BoardJobDetails jobId={entry?.jobId} url={href} /> : null}

        <div className="mb-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <Label className="mb-1.5" htmlFor={`${fid}-company`}>{t("job.company")} *</Label>
            <Input id={`${fid}-company`} type="text" value={company} onChange={(e) => setCompany(e.target.value)} />
          </div>
          <div>
            <Label className="mb-1.5" htmlFor={`${fid}-title`}>{t("job.title")} *</Label>
            <Input id={`${fid}-title`} type="text" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
        </div>

        <div className="mb-3">
          <Label className="mb-1.5" id={`${fid}-column-label`} htmlFor={`${fid}-column`}>{t("job.column")}</Label>
          <Select value={status} onValueChange={(v) => setStatus(v as JobStatus)}>
            <SelectTrigger id={`${fid}-column`} aria-labelledby={`${fid}-column-label ${fid}-column`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((c) => (
                <SelectItem key={c.status} value={c.status}>
                  {t(c.labelKey)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* A card from the Inbox shows the vacancy's own description above; the free text is for manual cards. */}
        {!href || description ? (
        <div className="mb-3">
          <Label className="mb-1.5" htmlFor={`${fid}-description`}>{t("job.description")}</Label>
          <Textarea
            id={`${fid}-description`}
            value={description}
            onChange={(e) => setDescription(e.target.value.slice(0, MAX_DESCRIPTION_LEN))}
            rows={6}
            className="resize-y"
          />
          <div className="mt-1 text-right text-xs text-(--muted)">
            {description.length}/{MAX_DESCRIPTION_LEN}
          </div>
        </div>
        ) : null}

        {isEdit ? (
          <div className="mb-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <Label className="mb-1.5" htmlFor={`${fid}-note`}>{t("job.note")}</Label>
              <Textarea
                id={`${fid}-note`}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                className="resize-y"
              />
            </div>
            <div>
              <Label className="mb-1.5" htmlFor={`${fid}-followup`}>{t("job.followup")}</Label>
              <Input id={`${fid}-followup`} type="date" value={followup} onChange={(e) => setFollowup(e.target.value)} />
            </div>
          </div>
        ) : null}

        {error ? <div className="mb-2 text-xs text-(--bad, #e05555)">{error}</div> : null}

        <PanelFooter
          className="mt-4"
          start={
            isEdit ? (
              <Button
                variant={confirmingDelete ? "destructive" : "outline"}
                onClick={handleDelete}
              >
                {confirmingDelete ? t("job.deleteConfirm") : t("job.delete")}
              </Button>
            ) : null
          }
          end={
            <>
              <Button variant="outline" onClick={onClose}>
                {t("job.discard")}
              </Button>
              <Button onClick={handleSave}>{t("job.save")}</Button>
            </>
          }
        />
      </DialogContent>
    </Dialog>
  );
}
