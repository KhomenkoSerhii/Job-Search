// Offline evaluation of job scoring against hand labels (scripts/direct/eval.mjs).
// The labelling sheet is a CSV so it can be edited in Numbers or Excel; a label is
// "fit", "maybe" or "no". Binary metrics use fit vs no and leave "maybe" out.
import type { DirectJob } from "./types";

export type Label = "fit" | "maybe" | "no";
export const LABELS: readonly Label[] = ["fit", "maybe", "no"];
export const SHEET_COLUMNS = ["id", "company", "title", "url", "matcher_kind", "matcher_score", "label", "notes"] as const;
export type SheetRow = Record<(typeof SHEET_COLUMNS)[number], string>;

// Excel in Ukrainian/European locales saves with ";", so take whichever separator the header uses.
export function parseCsv(text: string): Record<string, string>[] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.slice(0, src.search(/\r?\n|$/));
  const sep = firstLine.includes(";") && !firstLine.includes(",") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header = [], ...body] = rows.filter((r) => r.some((cell) => cell.trim()));
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}

export function toCsv(rows: SheetRow[]): string {
  const cell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [SHEET_COLUMNS.join(","), ...rows.map((r) => SHEET_COLUMNS.map((k) => cell(r[k])).join(","))].join("\n") + "\n";
}

// Deterministic shuffle (mulberry32), so the same seed gives the same sheet.
function shuffled<T>(items: T[], seed: number): T[] {
  let a = seed >>> 0;
  const rand = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

// Half "match" and half "review" jobs, so the sheet tests both sides of the matcher.
export function sampleForLabels(jobs: DirectJob[], size: number, seed = 1): SheetRow[] {
  const open = jobs.filter((j) => !j.closed && j.match.kind !== "skip");
  const matches = shuffled(open.filter((j) => j.match.kind === "match"), seed);
  const reviews = shuffled(open.filter((j) => j.match.kind === "review"), seed);
  const half = Math.ceil(size / 2);
  const picked = [...matches.slice(0, Math.max(half, size - reviews.length)), ...reviews.slice(0, Math.max(size - half, size - matches.length))].slice(0, size);
  return picked.map((j) => ({
    id: j.id, company: j.company, title: j.title, url: j.url,
    matcher_kind: j.match.kind, matcher_score: String(j.match.score), label: "", notes: "",
  }));
}

export interface Scored { id: string; label: Label; predictedFit: boolean; score: number }

export function agreement(rows: Scored[]) {
  const binary = rows.filter((r) => r.label !== "maybe");
  const tp = binary.filter((r) => r.label === "fit" && r.predictedFit).length;
  const fp = binary.filter((r) => r.label === "no" && r.predictedFit).length;
  const fn = binary.filter((r) => r.label === "fit" && !r.predictedFit).length;
  const tn = binary.filter((r) => r.label === "no" && !r.predictedFit).length;
  const ratio = (a: number, b: number) => (b ? a / b : null);
  const meanScore = (label: Label) => {
    const xs = rows.filter((r) => r.label === label).map((r) => r.score);
    return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null;
  };
  return {
    labelled: rows.length, maybe: rows.length - binary.length,
    confusion: { tp, fp, fn, tn },
    precision: ratio(tp, tp + fp), recall: ratio(tp, tp + fn), accuracy: ratio(tp + tn, binary.length),
    meanScore: { fit: meanScore("fit"), maybe: meanScore("maybe"), no: meanScore("no") },
    disagreements: binary.filter((r) => (r.label === "fit") !== r.predictedFit).map((r) => r.id),
  };
}
