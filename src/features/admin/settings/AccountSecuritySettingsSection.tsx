import { useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, Check, CircleCheck, Eye, EyeOff, History, Info, KeyRound, Layers, LockKeyhole, RefreshCw, Settings, ShieldCheck, Smartphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { PATHS } from '@/routes/paths';
import { userApi } from '@/services/userApi';
import { adminSettingsApi, type AdminAccountSecurity } from '@/services/adminSettingsApi';
import { getKeycloakSession } from '@/services/keycloakSession';
import type { EkycStatusResponse } from '@/types/ekyc';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import { SettingsCard } from './settingsShared';
import { AdminLoginSessionsTable } from './AdminLoginSessionsTable';
import { dateText, identityText, primary, secondary, type SettingsCopy } from './settingsPresentation';

const empty = { current: '', next: '', confirm: '' };
const securityPath = PATHS.ADMIN_SETTINGS_SECTION('account-security');
const realmUrl = (import.meta.env.VITE_KEYCLOAK_URL ?? 'http://localhost:9080').replace(/\/$/, '') +
  '/realms/' + encodeURIComponent(import.meta.env.VITE_KEYCLOAK_REALM ?? 'haloticket-realm');

function PasswordSettings({ t, otp }: { t: SettingsCopy; otp?: boolean }) {
  const [passwords, setPasswords] = useState(empty);
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const p = passwords.next;
  const rules = [p.length >= 8 && p.length <= 32, /[a-z]/.test(p), /[A-Z]/.test(p), /[0-9]/.test(p), /[^A-Za-z0-9]/.test(p)];
  const strength = rules.filter(Boolean).length;
  const level = strength === rules.length ? 3 : strength >= 3 ? 2 : 1;
  const valid = !!passwords.current && strength === rules.length && p !== passwords.current && p === passwords.confirm;
  const fields = [
    ['current', t('Mật khẩu hiện tại', 'Current password')],
    ['next', t('Mật khẩu mới', 'New password')],
    ['confirm', t('Xác nhận mật khẩu mới', 'Confirm new password')],
  ] as const;

  function clear() {
    setPasswords(empty);
    setVisible({});
    setError('');
    setOtpCode('');
    setVerifying(false);
  }

  async function save(code?: string) {
    if (!valid || busy || (otp && !code)) return;
    setBusy(true);
    setError('');
    try {
      await userApi.changePassword({ currentPassword: passwords.current, newPassword: p, ...(code ? { otp: code } : {}) });
      clear();
      toast.success(t('Đã đổi mật khẩu.', 'Password updated.'));
    } catch {
      setError(t('Không thể đổi mật khẩu. Kiểm tra mật khẩu hiện tại, mã xác thực nếu có và quy tắc mật khẩu.',
        'Could not change your password. Check your current password, verification code and password rules.'));
    } finally { setBusy(false); }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || busy) return;
    if (otp) {
      setError('');
      setVerifying(true);
    } else void save();
  }

  return <SettingsCard className="settings-password-card" title={t('Đổi mật khẩu', 'Change password')} icon={<LockKeyhole />}
    description={t('Cập nhật mật khẩu để bảo vệ tài khoản quản trị.', 'Update the password for your administrator account.')}>
    <form className="settings-password-form" onSubmit={submit}>
      {fields.map(([key, label]) => <div key={key}>
        <label className="settings-field">
          <span>{label} <span className="settings-required" aria-hidden="true">*</span></span>
          <span className="settings-password-field"><input required type={visible[key] ? 'text' : 'password'}
            autoComplete={key === 'current' ? 'current-password' : 'new-password'} value={passwords[key]} disabled={busy}
            onChange={event => setPasswords({ ...passwords, [key]: event.target.value })} />
            <button type="button" aria-label={visible[key] ? t('Ẩn mật khẩu', 'Hide password') : t('Hiện mật khẩu', 'Show password')}
              onClick={() => setVisible({ ...visible, [key]: !visible[key] })}>
              {visible[key] ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </span>
        </label>
        {key === 'next' && (p ? <div className="settings-password-strength" role="meter" aria-valuemin={0} aria-valuemax={3}
          aria-valuenow={level} aria-label={t('Độ mạnh mật khẩu', 'Password strength')} data-strength={level}>
          <span aria-hidden="true">{[1, 2, 3].map(segment => <i key={segment} data-filled={segment <= level} />)}</span>
          {level === 3 ? t('Mạnh', 'Strong') : level === 2 ? t('Trung bình', 'Fair') : t('Yếu', 'Weak')}
        </div> : <p className="settings-muted settings-password-hint">
          {t('8–32 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt.', '8–32 characters with uppercase, lowercase, a number and a special character.')}
        </p>)}
      </div>)}
      {passwords.confirm && p !== passwords.confirm && <p className="settings-error">{t('Mật khẩu xác nhận chưa khớp.', 'Passwords do not match.')}</p>}
      {error && !verifying && <p className="settings-error" role="alert">{error}</p>}
      <div className="settings-actions">
        <button type="button" className={secondary} disabled={busy || (!passwords.current && !p && !passwords.confirm)}
          onClick={clear}>{t('Hủy', 'Cancel')}</button>
        <button className={primary} disabled={!valid || busy}><Check size={16} />
          {busy ? t('Đang cập nhật…', 'Updating…') : t('Cập nhật mật khẩu', 'Update password')}
        </button>
      </div>
    </form>
    {verifying && <AdminConfirmModal title={t('Xác thực đổi mật khẩu', 'Verify password change')}
      subtitle={t('Nhập mã từ ứng dụng xác thực để xác nhận yêu cầu.', 'Enter the code from your authenticator app.')}
      onClose={() => { if (!busy) { setVerifying(false); setOtpCode(''); setError(''); } }} pending={busy}
      confirmDisabled={!/^[0-9]{6,8}$/.test(otpCode)} onConfirm={() => void save(otpCode)}
      confirmText={t('Cập nhật mật khẩu', 'Update password')} cancelText={t('Hủy', 'Cancel')}>
      <label className="settings-field">{t('Mã xác thực', 'Verification code')}
        <input className="blog-management-control" autoComplete="one-time-code" inputMode="numeric"
          maxLength={8} value={otpCode} disabled={busy} onChange={event => setOtpCode(event.target.value.replace(/\D/g, ''))} />
      </label>
      {error && <p className="settings-error" role="alert">{error}</p>}
    </AdminConfirmModal>}
  </SettingsCard>;
}

export default function AccountSecuritySettingsSection({ lang }: { lang: 'vi' | 'en' }) {
  const t = (vi: string, en: string) => lang === 'en' ? en : vi;
  const [identity, setIdentity] = useState<EkycStatusResponse>();
  const [security, setSecurity] = useState<AdminAccountSecurity>();
  const [errors, setErrors] = useState({ identity: false, security: false, otp: false });
  const [refresh, setRefresh] = useState(0);
  const [confirm, setConfirm] = useState<{ id?: string }>();
  const [revoking, setRevoking] = useState(false);
  const [openingOtp, setOpeningOtp] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    adminSettingsApi.identity().then(value => { if (active) { setIdentity(value); setErrors(old => ({ ...old, identity: false })); } })
      .catch(() => { if (active) setErrors(old => ({ ...old, identity: true })); });
    adminSettingsApi.security().then(value => { if (active) { setSecurity(value); setErrors(old => ({ ...old, security: false })); } })
      .catch(() => { if (active) setErrors(old => ({ ...old, security: true })); });
    return () => { active = false; };
  }, [refresh]);
  const verified = identity?.status === 'APPROVED';
  const verificationUrl = PATHS.ADMIN_IDENTITY_VERIFICATION + '?' + new URLSearchParams({ returnUrl: securityPath });
  const canRevokeOthers = security?.currentSessionKnown && security.sessions.some(session => !session.current && session.active !== false);

  async function revoke() {
    if (!confirm || revoking) return;
    setRevoking(true);
    setError('');
    try {
      await adminSettingsApi.revokeSessions(confirm.id);
      setConfirm(undefined);
      toast.success(t('Đã thu hồi phiên đăng nhập.', 'Sign-in sessions revoked.'));
    } catch { setError(t('Chưa thể xác nhận đã thu hồi tất cả phiên được chọn.', 'Could not confirm revocation of all selected sessions.')); }
    finally { setRevoking(false); setRefresh(value => value + 1); }
  }

  function configureOtp() {
    setOpeningOtp(true);
    setErrors(old => ({ ...old, otp: false }));
    void getKeycloakSession().loginWithKeycloak(securityPath, 'CONFIGURE_TOTP')
      .catch(() => { setOpeningOtp(false); setErrors(old => ({ ...old, otp: true })); });
  }

  return <div className="settings-security-grid">
    <PasswordSettings t={t} otp={security?.otpConfigured} />
    <div className="settings-stack">
      <SettingsCard title={t('Xác thực hai bước (2FA)', 'Two-factor authentication (2FA)')} icon={<ShieldCheck />}
        description={t('Tăng cường bảo mật khi đăng nhập vào hệ thống quản trị.', 'Strengthen security when signing in to Admin.')}
        action={security && <span className="settings-badge settings-otp-badge" data-verified={security.otpConfigured}>
          {security.otpConfigured && <CircleCheck size={15} />}{security.otpConfigured ? t('Đang bật', 'Enabled') : t('Chưa thiết lập', 'Not configured')}
        </span>}>
        {security ? <div className="settings-otp-body">
          <span className="settings-otp-illustration" aria-hidden="true"><Smartphone /><ShieldCheck /></span>
          <div className="settings-otp-detail">
            <div><KeyRound size={19} /><div>
              <strong>{t('Phương thức xác thực', 'Authentication method')}</strong>
              <p>{t('Ứng dụng xác thực (Google Authenticator, Microsoft Authenticator, …)', 'Authenticator app (Google Authenticator, Microsoft Authenticator, …)')}</p>
            </div></div>
            {security.otpConfigured && <div><CalendarDays size={19} /><div>
              <strong>{t('Ngày kích hoạt', 'Activation date')}</strong>
              <p>{dateText(security.otpActivatedAt, lang)}</p>
            </div></div>}
            <div className="settings-actions">
              {security.otpConfigured ? <a className={secondary} href={realmUrl + '/account/#/account-security/signing-in'}>
                <Settings size={16} />{t('Quản lý 2FA', 'Manage 2FA')}
              </a> : <button type="button" className={secondary} disabled={openingOtp} onClick={configureOtp}>
                <Settings size={16} />{openingOtp ? t('Đang mở Keycloak…', 'Opening Keycloak…') : t('Thiết lập 2FA', 'Set up 2FA')}
              </button>}
            </div>
          </div>
        </div> : <p>{errors.security ? t('Không thể đọc trạng thái Keycloak.', 'Could not load Keycloak status.') : t('Đang kiểm tra Keycloak…', 'Checking Keycloak…')}</p>}
        {errors.otp && <p role="alert" className="settings-error">{t('Không thể mở Keycloak. Vui lòng thử lại.', 'Could not open Keycloak. Please try again.')}</p>}
      </SettingsCard>
      <SettingsCard title={t('Nhật ký quản trị', 'Admin audit log')} icon={<History />}
        description={t('Ghi nhận các thao tác quan trọng của tài khoản quản trị.', 'Records important administrative operations.')}
        action={<span className="settings-badge settings-otp-badge"><LockKeyhole size={14} />{t('Luôn bật', 'Always on')}</span>}>
        <Link className="settings-audit-note" to={PATHS.ADMIN_AUDIT_LOGS}>
          <Info size={18} /><span>{t('Xem nhật ký thao tác quản trị để kiểm tra và truy vết khi cần.', 'View the administrative audit log to review and trace activity.')}</span>
        </Link>
      </SettingsCard>
    </div>
    <SettingsCard className="settings-full" title={t('Quản lý phiên đăng nhập', 'Sign-in sessions')} icon={<Layers />}
      description={t('Các thiết bị đang đăng nhập vào tài khoản quản trị của bạn.', 'Devices signed into your administrator account.')}
      action={<div className="settings-actions">
        {errors.security && <button className={secondary} onClick={() => setRefresh(value => value + 1)} type="button">{t('Làm mới', 'Refresh')}</button>}
        <button type="button" disabled={!canRevokeOthers} className={secondary} onClick={() => { setError(''); setConfirm({}); }}>
          <RefreshCw size={16} />{t('Đăng xuất tất cả thiết bị khác', 'Sign out all other devices')}
        </button>
      </div>}>
      {errors.security && security && <p role="alert" className="settings-error">{t('Không thể làm mới phiên.', 'Could not refresh sessions.')}</p>}
      <AdminLoginSessionsTable sessions={security?.sessions ?? []} loading={!security && !errors.security} lang={lang} t={t}
        error={errors.security ? t('Không thể tải phiên từ Keycloak.', 'Could not load sessions from Keycloak.') : null}
        onRevoke={security?.currentSessionKnown ? id => { setError(''); setConfirm({ id }); } : undefined} />
    </SettingsCard>
    <details className="settings-card app-bg-card settings-full settings-security-extra">
      <summary><ShieldCheck size={18} />{t('Xác minh danh tính và quyền riêng tư', 'Identity verification and privacy')}
        <span className="settings-badge" data-verified={verified}>{identityText(identity?.status, t)}</span>
      </summary>
      {verified ? <dl className="settings-details">
        <div><dt>{t('Họ và tên theo CCCD', 'Legal name')}</dt><dd>{identity.legalName || '—'}</dd></div>
        <div><dt>{t('Số CCCD', 'Document number')}</dt><dd>{identity.documentNumber || '—'}</dd></div>
        <div><dt>{t('Thời gian xác minh', 'Verified at')}</dt><dd>{dateText(identity.verifiedAt, lang, true)}</dd></div>
        <div><dt>{t('Nhà cung cấp', 'Provider')}</dt><dd>VNPT eKYC</dd></div>
      </dl> : <p>{t('Thông tin định danh chỉ đọc. Số giấy tờ và địa chỉ IP phiên được che một phần.', 'Identity information is read-only. Document numbers and session IPs are masked.')}</p>}
      {errors.identity && <p className="settings-error" role="alert">{t('Không thể đọc trạng thái xác minh.', 'Could not load verification status.')}</p>}
      <div className="settings-actions">
        {verified && <Link className={secondary} to={PATHS.ADMIN_SETTINGS_SECTION('profile') + '#dinh-danh'}>{t('Xem chi tiết eKYC', 'View identity details')}</Link>}
        {identity && !verified && <Link className={primary} to={verificationUrl}>
          {identity.status === 'PENDING' ? t('Tiếp tục xác minh', 'Continue verification') :
            identity.status === 'NOT_STARTED' ? t('Xác minh ngay', 'Verify now') : t('Xác minh lại', 'Verify again')}
        </Link>}
        {errors.identity && <button type="button" className={secondary} onClick={() => setRefresh(value => value + 1)}>{t('Làm mới', 'Refresh')}</button>}
      </div>
    </details>
    {confirm && <AdminConfirmModal onClose={() => { if (!revoking) setConfirm(undefined); }}
      title={t('Thu hồi phiên đăng nhập?', 'Revoke sign-in sessions?')}
      subtitle={t('Phiên được chọn sẽ cần đăng nhập lại.', 'Selected sessions will need to sign in again.')}
      onConfirm={() => void revoke()} pending={revoking}
      confirmText={t('Đăng xuất', 'Sign out')} cancelText={t('Hủy bỏ', 'Cancel')}>
      {error && <p className="settings-error" role="alert">{error}</p>}
    </AdminConfirmModal>}
  </div>;
}
