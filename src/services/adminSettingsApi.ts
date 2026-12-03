import axiosClient from './axiosClient';
import type { EkycStatusResponse } from '@/types/ekyc';
import type { NotificationItem } from '@/types';

export const notificationTopics = ['MODERATION', 'FINANCE', 'TRANSFERS', 'COMPLAINTS', 'ACCOUNTS'] as const;
export type NotificationTopic = typeof notificationTopics[number];
export interface AdminNotificationPreferences { showToasts: boolean; mutedTopics: NotificationTopic[] }
export interface AdminLoginSession {
  id: string; address?: string; startedAt?: string; lastAccess?: string; current: boolean; clients: string[];
  device?: string; browser?: string; active?: boolean;
}
export interface AdminAccountSecurity { otpConfigured: boolean; currentSessionKnown: boolean; sessions: AdminLoginSession[]; otpActivatedAt?: string }
export type AdminAccessState = 'ACTIVE' | 'SETUP_REQUIRED' | 'VERIFICATION_REQUIRED' | 'SUSPENDED' | 'INACTIVE' | 'DENIED';

const endpoint = '/users/me/admin-settings';
export const adminSettingsApi = {
  access: () => axiosClient.get<unknown, { state: AdminAccessState }>(endpoint + '/access'),
  identity: () => axiosClient.get<unknown, EkycStatusResponse>(endpoint + '/identity'),
  notifications: () => axiosClient.get<unknown, AdminNotificationPreferences>(endpoint + '/notifications'),
  toastPolicy: ({ type, inboxCategory, priority }: NotificationItem) =>
    axiosClient.get<unknown, { visible: boolean }>(endpoint + '/notifications/toast-policy',
      { params: { type, category: inboxCategory, priority }, timeout: 2500 }),
  saveNotifications: (value: AdminNotificationPreferences) =>
    axiosClient.put<unknown, AdminNotificationPreferences>(endpoint + '/notifications', value),
  security: () => axiosClient.get<unknown, AdminAccountSecurity>(endpoint + '/security'),
  revokeSessions: (id?: string) => axiosClient.delete(endpoint + '/sessions', { params: { id } }),
};
