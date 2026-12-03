import type { EkycStatusResponse } from '@/types/ekyc';

export type SettingsCopy = (vi: string, en: string) => string;

export function dateText(value: string | undefined, lang: string, time = false) {
  if (!value || !Number.isFinite(Date.parse(value))) return '—';
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'vi-VN', {
    dateStyle: 'medium', ...(time ? { timeStyle: 'short' } : {}), timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(value));
}

export function identityText(status: EkycStatusResponse['status'] | undefined, t: SettingsCopy) {
  switch (status) {
    case 'APPROVED': return t('Đã xác minh', 'Verified');
    case 'PENDING': return t('Đang xác minh', 'Verification pending');
    case 'REJECTED': return t('Xác minh thất bại', 'Verification failed');
    case 'EXPIRED': case 'REQUIRES_UPDATE': case 'REVOKED': return t('Cần xác minh lại', 'Reverification required');
    case 'NOT_STARTED': return t('Chưa xác minh', 'Not verified');
    default: return t('Chưa tải trạng thái', 'Status unavailable');
  }
}

export const secondary = 'blog-management-control blog-management-button';
export const primary = secondary + ' blog-management-create';
