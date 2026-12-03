import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, Copy, Layers, Pencil, ShieldCheck, UserRound } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { PATHS } from '@/routes/paths';
import { parseJwt, userApi } from '@/services/userApi';
import { mediaApi } from '@/services/mediaApi';
import { adminSettingsApi } from '@/services/adminSettingsApi';
import { getKeycloakSession } from '@/services/keycloakSession';
import { sanitizeImageUrl } from '@/utils/blogRichText';
import type { UserProfile, UserProfileUpdateRequest } from '@/types';
import type { EkycStatusResponse } from '@/types/ekyc';
import { SettingsCard } from './settingsShared';
import { dateText, identityText, primary, secondary } from './settingsPresentation';

function toForm(profile: UserProfile) {
  const parts = profile.fullName?.trim().split(/\s+/) ?? [];
  const gender: NonNullable<UserProfileUpdateRequest['gender']> | '' = profile.gender ?? '';
  return { familyName: parts.slice(0, -1).join(' '), givenName: parts.at(-1) ?? '',
    phone: profile.phoneNumber ?? '', gender, avatarUrl: profile.avatarUrl ?? '' };
}

export default function ProfileSettingsSection({ lang }: { lang: 'vi' | 'en' }) {
  const t = (vi: string, en: string) => lang === 'en' ? en : vi;
  const [profile, setProfile] = useState<UserProfile>();
  const [form, setForm] = useState<ReturnType<typeof toForm>>();
  const [identity, setIdentity] = useState<EkycStatusResponse>();
  const [loadError, setLoadError] = useState(false);
  const [identityError, setIdentityError] = useState(false);
  const [attempt, retry] = useState(0);
  const [busy, setBusy] = useState<'save' | 'avatar'>();
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const { hash } = useLocation();
  const avatar = useRef<HTMLInputElement>(null);
  const givenName = useRef<HTMLInputElement>(null);
  const identityDetails = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (editing) givenName.current?.focus();
  }, [editing]);
  useEffect(() => {
    if (hash === '#dinh-danh') identityDetails.current?.scrollIntoView?.({ block: 'start' });
  }, [hash, profile]);
  useEffect(() => {
    let active = true;
    userApi.getProfile().then(value => { if (active) { setProfile(value); setForm(toForm(value)); setLoadError(false); } })
      .catch(() => { if (active) setLoadError(true); });
    adminSettingsApi.identity().then(value => { if (active) { setIdentity(value); setIdentityError(false); } })
      .catch(() => { if (active) setIdentityError(true); });
    return () => { active = false; };
  }, [attempt]);

  if (!profile || !form) return <SettingsCard title={t('Hồ sơ tài khoản', 'Account profile')} icon={<UserRound />}>
    <p role={loadError ? 'alert' : 'status'}>{loadError ? t('Không thể tải hồ sơ.', 'Could not load your profile.') : t('Đang tải hồ sơ…', 'Loading profile…')}</p>
    {loadError && <button type="button" className={secondary} onClick={() => retry(attempt + 1)}>{t('Thử lại', 'Retry')}</button>}
  </SettingsCard>;
  const current = toForm(profile);
  const fullName = [form.familyName.trim(), form.givenName.trim()].filter(Boolean).join(' ');
  const dirty = form.familyName.trim() !== current.familyName || form.givenName.trim() !== current.givenName
    || form.gender !== current.gender || form.avatarUrl !== current.avatarUrl;
  const valid = !!form.givenName.trim() && fullName.length <= 120;
  const verified = identity?.status === 'APPROVED';
  const token = getKeycloakSession().getCurrentToken();
  const username = token ? (parseJwt(token) as { preferred_username?: string } | null)?.preferred_username : undefined;
  const roles = (profile.roles ?? []).map(role => /^(ROLE_)?ADMIN$/i.test(role) ? t('Quản trị viên', 'Administrator') : role).join(', ');
  const states = { ACTIVE: t('Đang hoạt động', 'Active'), BANNED: t('Đình chỉ', 'Suspended'), INACTIVE: t('Ngừng hoạt động', 'Inactive') };
  const status = states[profile.status as keyof typeof states] ?? '—';

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!profile || !form || !editing || !valid || !dirty || busy) return;
    const payload: UserProfileUpdateRequest = { fullName, phoneNumber: profile.phoneNumber,
      gender: form.gender || undefined, avatarUrl: form.avatarUrl };
    setBusy('save'); setError('');
    try {
      const updated = await userApi.updateProfile(payload);
      setProfile(updated); setForm(toForm(updated)); setEditing(false);
      toast.success(t('Đã lưu hồ sơ.', 'Profile saved.'));
    } catch { setError(t('Không thể lưu hồ sơ. Vui lòng thử lại.', 'Could not save your profile. Please try again.')); }
    finally { setBusy(undefined); }
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || busy) return;
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError(t('Chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB.', 'Choose a JPG, PNG or WebP image up to 5 MB.')); return;
    }
    setBusy('avatar'); setError('');
    try {
      const value = await mediaApi.uploadImage(file, 'avatars');
      if (!value?.imageUrl) throw new Error('Invalid upload response');
      setForm(previous => previous && ({ ...previous, avatarUrl: value.imageUrl }));
      setEditing(true);
      toast.info(t('Ảnh đã tải lên. Chọn Lưu thay đổi để áp dụng.', 'Image uploaded. Use Save changes to apply it.'));
    } catch { setError(t('Không thể tải ảnh đại diện.', 'Could not upload your avatar.')); }
    finally { setBusy(undefined); }
  }
  const image = sanitizeImageUrl(form.avatarUrl);
  const accountDetails = [[t('Mã tài khoản','Account ID'), profile.id], ...(username ? [[t('Tên đăng nhập','Username'), username]] : []),
    [t('Vai trò','Roles'), roles], [t('Trạng thái','Status'), status], [t('Ngày tạo','Created'), dateText(profile.createdAt, lang)],
    ...(profile.lastLoginAt ? [[t('Đăng nhập gần nhất','Last sign-in'), dateText(profile.lastLoginAt, lang, true)]] : [])];
  return <div className="settings-stack">
    <section className="settings-card settings-account-summary app-bg-card" aria-label={t('Hồ sơ tài khoản', 'Account profile')}>
      <div className="settings-avatar">{image ? <img src={image} alt="" /> : (profile.fullName?.[0] ?? 'A').toUpperCase()}</div>
      <div>
        <h2>{profile.fullName || t('Tài khoản quản trị','Admin account')}</h2>
        <p>{profile.email}</p>
        <div className="settings-summary-badges"><span className="settings-badge">{roles}</span><span className="settings-badge">{status}</span>
          <span className="settings-badge" data-verified={verified}>{identityText(identity?.status, t)}</span></div>
      </div>
      <input ref={avatar} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={event => void upload(event)} />
      <div className="settings-actions">
        <button className={secondary} type="button" onClick={() => avatar.current?.click()} disabled={!!busy}>
          <Camera size={16} />{busy === 'avatar' ? t('Đang tải ảnh…','Uploading…') : t('Đổi ảnh đại diện','Change avatar')}
        </button>
        <button className={secondary} type="button" onClick={() => { setEditing(true); givenName.current?.focus(); }} disabled={!!busy}>
          <Pencil size={16} />{t('Chỉnh sửa hồ sơ','Edit profile')}
        </button>
      </div>
    </section>
    <div className="settings-two-columns">
      <SettingsCard title={t('Thông tin cá nhân','Personal information')} icon={<UserRound />}>
        <form onSubmit={save} className="settings-stack">
          <div className="settings-fields">
            <label>{t('Họ và tên đệm','Family and middle name')}<input maxLength={120} value={form.familyName} readOnly={!editing || !!busy} onChange={event => setForm({ ...form, familyName: event.target.value })} /></label>
            <label>{t('Tên','Given name')}<input ref={givenName} maxLength={120} value={form.givenName} readOnly={!editing || !!busy} required onChange={event => setForm({ ...form, givenName: event.target.value })} /></label>
            <label>Email<input type="email" value={profile.email} readOnly /></label>
            <label>{t('Số điện thoại','Phone number')}<input type="tel" value={form.phone} readOnly /></label>
            <label>{t('Giới tính','Gender')}<select value={form.gender} disabled={!editing || !!busy} onChange={event => setForm({ ...form, gender: event.target.value as typeof form.gender })}>
              <option value="">{t('Chưa cung cấp','Unspecified')}</option><option value="OTHER">{t('Khác','Other')}</option><option value="MALE">{t('Nam','Male')}</option><option value="FEMALE">{t('Nữ','Female')}</option>
            </select></label>
          </div>
          {error && <p className="settings-error" role="alert">{error}</p>}
          <div className="settings-actions"><button type="button" className={secondary} disabled={!editing || !!busy} onClick={() => { setForm(current); setError(''); setEditing(false); }}>{t('Hủy thay đổi','Discard changes')}</button>
            <button className={primary} disabled={!editing || !dirty || !valid || !!busy}>{busy === 'save' ? t('Đang lưu…','Saving…') : t('Lưu thay đổi','Save changes')}</button></div>
        </form>
      </SettingsCard>
      <div className="min-w-0" ref={identityDetails} id="dinh-danh">
      <SettingsCard title={t('Thông tin định danh (eKYC)','Verified identity (eKYC)')} description={t('Thông tin đồng bộ từ xác minh và chỉ được đọc.','Information comes from verification and is read-only.')} icon={<ShieldCheck />}>
        <span className="settings-badge" data-verified={verified}>{identityText(identity?.status, t)}</span>
        {verified && <dl className="settings-details">
          <div><dt>{t('Họ và tên theo CCCD','Legal name')}</dt><dd>{identity.legalName || '—'}</dd></div>
          <div><dt>{t('Số CCCD','Document number')}</dt><dd>{identity.documentNumber || '—'}</dd></div>
          <div><dt>{t('Ngày sinh','Date of birth')}</dt><dd>{identity.birthDate || '—'}</dd></div>
          <div><dt>{t('Địa chỉ theo giấy tờ','Document address')}</dt><dd>{identity.address || '—'}</dd></div>
          <div><dt>{t('Thời gian xác minh','Verified at')}</dt><dd>{dateText(identity.verifiedAt, lang, true)}</dd></div>
        </dl>}
        {identityError && <p role="alert" className="settings-error">{t('Không thể tải trạng thái eKYC.','Could not load verification status.')}</p>}
        {identityError ? <button type="button" className={secondary} onClick={() => retry(attempt + 1)}>{t('Thử lại','Retry')}</button> : identity && !verified &&
          <Link className={secondary} to={PATHS.ADMIN_SETTINGS_SECTION('account-security')}>{t('Xác minh danh tính','Verify identity')}</Link>}
      </SettingsCard>
      </div>
    </div>
    <SettingsCard title={t('Thông tin hệ thống','System information')} icon={<Layers />}>
      <dl className="settings-account-details">{accountDetails.map(([label, value], index) => <div key={label}><dt>{label}</dt><dd>
        <span>{value || '—'}</span>{index === 0 && value && <button type="button" aria-label={t('Sao chép mã tài khoản','Copy account ID')}
          onClick={() => void navigator.clipboard.writeText(value).then(() => toast.success(t('Đã sao chép mã tài khoản','Account ID copied'))).catch(() => toast.error(t('Không thể sao chép','Could not copy')))}><Copy size={15} /></button>}
      </dd></div>)}</dl>
    </SettingsCard>
  </div>;
}
