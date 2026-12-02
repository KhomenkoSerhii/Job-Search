import type { ApplicationStatus, Salary } from '@/lib/direct/types';

export const applicationStatusLabels: Record<ApplicationStatus, string> = {
  queued: 'У черзі',
  processing: 'Перевіряємо форму',
  needs_input: 'Потрібна увага',
  ready: 'Готова до подачі',
  submitting: 'Відправляємо',
  submitted: 'Надіслано',
  uncertain: 'Перевірити отримання',
  cancelled: 'Скасовано',
};

export const formatTime = (value?: string) => (value ? new Date(value).toLocaleString('uk-UA') : 'Ще не перевірено');

const PERIOD = { year: 'рік', month: 'міс', hour: 'год' } as const;

export function salaryText(s: Salary): string {
  const n = (v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v));
  return `${s.currency} ${n(s.min ?? 0)}${s.max ? `–${n(s.max)}` : '+'} / ${PERIOD[s.period]}`;
}

/** OKLCH hue of a match score: red (25) at 25 points or less, through yellow, to green (145) at 85 or more. */
export function scoreHue(score: number): number {
  const share = Math.min(1, Math.max(0, (score - 25) / 60));
  return Math.round(25 + share * 120);
}
