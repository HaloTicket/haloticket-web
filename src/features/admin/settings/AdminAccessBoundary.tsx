import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Camera, Check, IdCard, LoaderCircle, LockKeyhole, LogOut, ScanFace, ShieldCheck } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BrandLogo } from '@/components/common/BrandLogo';
import { DuplicateIdentityNotice } from '@/features/ekyc/components/DuplicateIdentityNotice';
import EkycVerification from '@/features/ekyc/EkycVerification';
import { PATHS } from '@/routes/paths';
import { adminSettingsApi, type AdminAccessState } from '@/services/adminSettingsApi';
import { getKeycloakSession } from '@/services/keycloakSession';

const securityPath = PATHS.ADMIN_SETTINGS_SECTION('account-security');
const verificationPath = PATHS.ADMIN_IDENTITY_VERIFICATION + '?' + new URLSearchParams({ returnUrl: securityPath });
const focus = 'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600';
const primary = `inline-flex min-h-11 w-full items-center justify-center gap-2.5 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 sm:w-auto ${focus}`;

export function AdminAccessBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { i18n } = useTranslation();
  const en = i18n.resolvedLanguage === 'en';
  const t = (vi: string, english: string) => en ? english : vi;
  const [attempt, retry] = useState(0);
  const [response, setResponse] = useState<{ pathname: string; state: AdminAccessState | 'UNAVAILABLE' }>();

  useEffect(() => {
    let active = true;
    adminSettingsApi.access()
      .then(({ state }) => { if (active) setResponse({ pathname, state }); })
      .catch(() => { if (active) setResponse({ pathname, state: 'UNAVAILABLE' }); });
    return () => { active = false; };
  }, [pathname, attempt]);

  if (response?.state === 'ACTIVE') return children;
  const state = response?.pathname === pathname ? response.state : undefined;

  const needsVerification = state === 'VERIFICATION_REQUIRED';
  const onVerification = needsVerification && pathname === PATHS.ADMIN_IDENTITY_VERIFICATION;
  const onSecurity = needsVerification && pathname === securityPath;
  const accessMessage = state === 'SETUP_REQUIRED'
    ? t('Hãy hoàn tất thiết lập mật khẩu và đăng nhập lại.', 'Complete password setup and sign in again.')
    : state === 'UNAVAILABLE'
      ? t('Không thể kiểm tra quyền truy cập.', 'Could not check access.')
      : state
        ? t('Tài khoản chưa được phép truy cập quản trị.', 'This account cannot access Admin.')
        : t('Đang kiểm tra quyền truy cập…', 'Checking access…');

  return (
    <div className="app-bg-page flex min-h-dvh flex-col">
      <header className="app-bg-card border-b">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <BrandLogo className="w-25 shrink-0 sm:w-30" />
            <span className="app-border app-text-muted hidden border-l pl-4 text-xs font-semibold sm:inline">
              {t('Khu vực quản trị', 'Admin portal')}
            </span>
          </div>
          <button type="button" className={`app-border inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/10 ${focus}`}
            onClick={() => void getKeycloakSession().logout()}>
            <LogOut className="size-4" aria-hidden="true" />
            {t('Đăng xuất', 'Sign out')}
          </button>
        </div>
      </header>

      {onVerification ? (
        <main><EkycVerification /></main>
      ) : (
        <main className="mx-auto grid w-full max-w-6xl flex-1 content-center px-4 py-8 sm:px-8 sm:py-12">
          {onSecurity && (
            <Link to={PATHS.ADMIN_DASHBOARD} className={`app-text-muted mb-5 inline-flex w-fit items-center gap-2 rounded-sm text-sm font-semibold ${focus}`}>
              <ArrowLeft className="size-4" aria-hidden="true" /> {t('Quay lại truy cập quản trị', 'Back to admin access')}
            </Link>
          )}
          <section aria-labelledby="admin-access-heading" className={`app-bg-card mx-auto w-full overflow-hidden rounded-3xl border shadow-sm ${needsVerification ? 'grid md:grid-cols-[minmax(0,1fr)_21rem]' : 'max-w-lg'}`}>
            <div className="px-6 py-8 sm:p-10 lg:p-12">
              <div className="mb-6 grid size-13 place-items-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                {onSecurity ? <IdCard className="size-6" aria-hidden="true" /> : <ShieldCheck className="size-6" aria-hidden="true" />}
              </div>
              <h1 id="admin-access-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">
                {onSecurity ? t('Tài khoản & bảo mật', 'Account & security')
                  : needsVerification ? t('Xác minh để truy cập quản trị', 'Verify your identity for admin access')
                    : t('Truy cập quản trị', 'Admin access')}
              </h1>
              {needsVerification ? (
                <>
                  <p className="app-text-muted mt-3 max-w-md text-sm leading-6 sm:text-base">
                    {onSecurity
                      ? t('Dùng CCCD gắn chip còn hiệu lực của bạn và ảnh chụp khuôn mặt để hoàn tất xác minh.', 'Use your valid chip-based citizen ID and a photo of your face to verify your identity.')
                      : t('Hoàn tất xác minh danh tính cho tài khoản này để mở bảng điều khiển HaloTicket.', 'Verify the identity of this account to open the HaloTicket admin dashboard.')}
                  </p>
                  {onSecurity && <RestrictedIdentityStatus pendingLabel={t('Hồ sơ của bạn đang chờ xét duyệt.', 'Your verification is pending review.')} />}
                  <Link to={onSecurity ? verificationPath : securityPath} className={`mt-7 ${primary}`}>
                    {onSecurity ? t('Xác minh danh tính', 'Verify identity') : t('Mở thiết lập bảo mật', 'Open security setup')}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </>
              ) : (
                <>
                  <p role="status" className="app-text-muted mt-3 flex items-center gap-2 text-sm leading-6">
                    {!state && <LoaderCircle className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />}
                    {accessMessage}
                  </p>
                  {state === 'UNAVAILABLE' && (
                    <button type="button" className={`mt-6 cursor-pointer ${primary}`} onClick={() => {
                      setResponse(undefined);
                      retry(value => value + 1);
                    }}>
                      {t('Thử lại', 'Retry')}
                    </button>
                  )}
                </>
              )}
            </div>
            {needsVerification && (
              <aside className="bg-[#142947] p-6 text-white sm:p-9">
                <h2 className="text-base font-bold">{onSecurity ? t('Cần chuẩn bị', 'What you need') : t('Yêu cầu truy cập', 'Access requirements')}</h2>
                <ul className="mt-5 divide-y divide-white/15">
                  {(onSecurity ? [
                    { icon: IdCard, title: t('Hai mặt CCCD', 'Both sides of your ID'), detail: t('Chụp rõ thông tin và đủ bốn góc.', 'Keep all details and four corners visible.') },
                    { icon: Camera, title: t('Ảnh chụp khuôn mặt', 'Photo of your face'), detail: t('Nhìn thẳng, đủ sáng, một người trong khung.', 'Face the camera in good light with only one person in frame.') },
                  ] : [
                    { icon: Check, title: t('Tài khoản quản trị', 'Admin account'), detail: t('Đã đăng nhập', 'Signed in') },
                    { icon: ScanFace, title: t('Xác minh danh tính', 'Identity verification'), detail: t('Cần hoàn tất', 'Action required') },
                  ]).map(({ icon: Icon, title, detail }) => (
                    <li key={title} className="flex items-start gap-3 py-4 first:pt-0">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10 text-blue-200">
                        <Icon className="size-4.5" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold">{title}</p>
                        <p className="mt-1 text-sm leading-5 text-slate-300">{detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
                {onSecurity && (
                  <p className="mt-2 flex items-center gap-2 border-t border-white/15 pt-4 text-sm text-slate-300">
                    <LockKeyhole className="size-4 shrink-0" aria-hidden="true" />
                    {t('Ảnh được dùng để đối soát danh tính.', 'Photos are used to verify your identity.')}
                  </p>
                )}
              </aside>
            )}
          </section>
        </main>
      )}
    </div>
  );
}

function RestrictedIdentityStatus({ pendingLabel }: { pendingLabel: string }) {
  const [identity, setIdentity] = useState<Awaited<ReturnType<typeof adminSettingsApi.identity>>>();

  useEffect(() => {
    let active = true;
    adminSettingsApi.identity()
      .then(result => { if (active) setIdentity(result); })
      .catch(() => { /* The verification page independently checks the current status. */ });
    return () => { active = false; };
  }, []);

  if (identity?.status === 'REJECTED' && identity.reasonCode === 'DUPLICATE_IDENTITY') {
    return <div className="mt-5"><DuplicateIdentityNotice admin /></div>;
  }
  if (identity?.status === 'PENDING') {
    return <p role="status" className="mt-5 text-sm font-medium text-amber-800 dark:text-amber-300">{pendingLabel}</p>;
  }
  return null;
}
