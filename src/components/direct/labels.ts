import type { ApplicationStatus } from '@/lib/direct/types';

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
