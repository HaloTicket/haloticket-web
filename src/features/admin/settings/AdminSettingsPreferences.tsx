import { useEffect, useState } from 'react';
import { AlertTriangle, Bell, ChevronDown, CreditCard, LockKeyhole, Repeat2, Scale, ShieldCheck, UsersRound, ClipboardCheck } from 'lucide-react';
import { toast } from 'sonner';
import { adminSettingsApi, notificationTopics, type AdminNotificationPreferences } from '@/services/adminSettingsApi';
import { SettingsCard } from './settingsShared';
import { primary, secondary, type SettingsCopy } from './settingsPresentation';

const topics = {
  MODERATION: ['Kiểm duyệt sự kiện và nội dung', 'Event and content moderation', 'Sự kiện và nội dung cần kiểm duyệt.', 'Events and content awaiting moderation.', ClipboardCheck,
    [['Sự kiện gửi duyệt', 'Events submitted for moderation'], ['Bài viết và bình luận cần kiểm duyệt', 'Posts and comments awaiting moderation']]],
  FINANCE: ['Tài chính & giao dịch', 'Finance & transactions', 'Thanh toán, rút tiền và đối soát.', 'Payments, payouts and reconciliation.', CreditCard,
    [['Trạng thái thanh toán và hoàn tiền', 'Payment and refund status'], ['Yêu cầu rút tiền và cảnh báo đối soát', 'Payout requests and reconciliation alerts']]],
  TRANSFERS: ['Tặng vé và bán lại vé', 'Ticket gifting and resale', 'Thông báo bán lại, chuyển nhượng và tặng vé.', 'Resale, transfer and gift notifications.', Repeat2,
    [['Trạng thái đăng bán vé', 'Resale listing status'], ['Trạng thái tặng và chuyển nhượng vé', 'Gift and transfer status']]],
  COMPLAINTS: ['Khiếu nại và tranh chấp', 'Reports and disputes', 'Báo cáo vi phạm cần xem xét.', 'Reported violations awaiting review.', Scale,
    [['Báo cáo nội dung tương tác', 'Reports about interaction content'], ['Kết quả xử lý báo cáo', 'Report outcomes']]],
  ACCOUNTS: ['Người dùng & tổ chức', 'Users & organizers', 'Thông báo nghiệp vụ về tài khoản và Ban tổ chức.', 'Operational notifications about user and organizer accounts.', UsersRound,
    [['Trạng thái hồ sơ định danh và tài khoản', 'Identity and account status'], ['Cập nhật về Ban tổ chức', 'Organizer updates']]],
} as const;

const requiredTopics = [
  ['system', 'Cảnh báo hệ thống', 'System alerts', 'Sự cố hệ thống và thông báo khẩn cấp.', 'System incidents and urgent notifications.', AlertTriangle,
    [['Cảnh báo hệ thống', 'System alerts'], ['Thông báo ưu tiên khẩn cấp', 'Urgent notifications']]],
  ['security', 'Bảo mật tài khoản', 'Account security', 'Cảnh báo đăng nhập và thay đổi bảo mật.', 'Sign-in and security change alerts.', ShieldCheck,
    [['Đăng nhập và xác thực', 'Sign-in and authentication'], ['Mật khẩu và xác thực hai bước', 'Password and two-factor authentication']]],
] as const;

export function NotificationSettings({ t }: { t: SettingsCopy }) {
  const [saved, setSaved] = useState<AdminNotificationPreferences>();
  const [draft, setDraft] = useState<AdminNotificationPreferences>();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [attempt, retry] = useState(0);
  const [expanded, setExpanded] = useState<string>();
  useEffect(() => {
    let active = true;
    adminSettingsApi.notifications().then(value => {
      if (active) { setSaved(value); setDraft(value); setError(''); }
    }).catch(() => { if (active) setError('load'); });
    return () => { active = false; };
  }, [attempt]);
  const dirty = draft && saved && (draft.showToasts !== saved.showToasts ||
    notificationTopics.some(topic => draft.mutedTopics.includes(topic) !== saved.mutedTopics.includes(topic)));
  async function save() {
    if (!draft || !dirty || saving) return;
    setSaving(true); setError('');
    try {
      const value = await adminSettingsApi.saveNotifications(draft);
      setSaved(value); setDraft(value);
      window.dispatchEvent(new Event('admin-notifications-changed'));
      toast.success(t('Đã lưu tùy chọn thông báo.','Notification preferences saved.'));
    } catch { setError('save'); }
    finally { setSaving(false); }
  }

  function toggle(title: string, enabled: boolean, action: () => void, disabled = false) {
    return <button type="button" className="settings-switch" role="switch" aria-label={title} aria-checked={enabled} disabled={disabled || saving} onClick={action}><span /></button>;
  }
  function details(id: string, title: string, items: ReadonlyArray<readonly [string, string]>) {
    return <>
      <button type="button" className="blog-management-icon settings-notification-chevron"
        aria-label={t('Chi tiết nhóm ', 'Group details for ') + title} aria-expanded={expanded === id} aria-controls={'notification-group-' + id}
        onClick={() => setExpanded(expanded === id ? undefined : id)}><ChevronDown size={16} aria-hidden="true" /></button>
      <ul className="settings-notification-details" id={'notification-group-' + id} hidden={expanded !== id}>
        {items.map(([vi, en]) => <li key={en}>{t(vi,en)}</li>)}
      </ul>
    </>;
  }
  return <SettingsCard title={t('Tùy chọn thông báo','Notification preferences')} icon={<Bell />}
    description={t('Tùy chỉnh thông báo nổi. Chuông và hộp thư hệ thống vẫn lưu những thông báo được gửi đến bạn.','Choose which pop-up notifications to see. The bell and inbox retain notifications delivered to you.')}>
    {error && <p className="settings-error" role="alert">{error === 'load' ? t('Không thể tải tùy chọn thông báo.','Could not load notification preferences.') : t('Không thể lưu tùy chọn.','Could not save preferences.')}</p>}
    {!draft && (error ? <button type="button" className={secondary} onClick={() => retry(attempt + 1)}>{t('Thử lại','Retry')}</button> : <p role="status">{t('Đang tải…','Loading…')}</p>)}
    {draft && <>
      <div className="settings-notification-list">
        {notificationTopics.map(topic => {
          const [vi, en, viDetail, enDetail, Icon, items] = topics[topic];
          const title = t(vi,en);
          const enabled = !draft.mutedTopics.includes(topic);
          return <div className="settings-notification-row" key={topic}><Icon /><div><h3>{title}</h3><p>{t(viDetail,enDetail)}</p></div>
            {toggle(title, enabled, () => setDraft({ ...draft, mutedTopics: enabled ? [...draft.mutedTopics, topic] : draft.mutedTopics.filter(value => value !== topic) }), !draft.showToasts)}
            {details(topic, title, items)}
          </div>;
        })}
        {requiredTopics.map(([id, vi, en, viDetail, enDetail, Icon, items]) => {
          const title = t(vi, en);
          return <div className="settings-notification-row" key={id}><Icon /><div><h3>{title}</h3>
            <p>{t(viDetail,enDetail)}</p></div><span className="settings-badge"><LockKeyhole size={12} />{t('Bắt buộc','Required')}</span>
            {details(id, title, items)}
          </div>;
        })}
        <div className="settings-notification-row"><Bell /><div><h3>{t('Thông báo nổi tức thời','Instant pop-up notifications')}</h3>
          <p>{t('Áp dụng cho các nhóm nghiệp vụ có thể tùy chỉnh.','Applies to configurable operational categories.')}</p></div>
          {toggle(t('Thông báo nổi tức thời','Instant pop-up notifications'), draft.showToasts, () => setDraft({ ...draft, showToasts: !draft.showToasts }))}
        </div>
      </div>
      <div className="settings-actions">
        <button type="button" className={secondary} disabled={!dirty || saving} onClick={() => { setDraft(saved); setError(''); }}>{t('Đặt lại','Reset')}</button>
        <button type="button" className={primary} disabled={!dirty || saving} onClick={() => void save()}>{saving ? t('Đang lưu…','Saving…') : t('Lưu thay đổi','Save changes')}</button>
      </div>
    </>}
  </SettingsCard>;
}
