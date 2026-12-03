import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PATHS } from '@/routes/paths';
import { adminSettingsApi, type AdminAccessState } from '@/services/adminSettingsApi';
import { getKeycloakSession } from '@/services/keycloakSession';
import EkycVerification from '@/features/ekyc/EkycVerification';

export function AdminAccessBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { i18n } = useTranslation();
  const en = i18n.resolvedLanguage === 'en';
  const t = (vi: string, english: string) => en ? english : vi;
  const [attempt, retry] = useState(0);
  const [response, setResponse] = useState<{ pathname: string; state: AdminAccessState | 'UNAVAILABLE' }>();
  const security = PATHS.ADMIN_SETTINGS_SECTION('account-security');
  useEffect(() => {
    let active = true;
    adminSettingsApi.access().then(({ state }) => { if (active) setResponse({ pathname, state }); })
      .catch(() => { if (active) setResponse({ pathname, state: 'UNAVAILABLE' }); });
    return () => { active = false; };
  }, [pathname, attempt]);
  const state = response?.state;
  if (state === 'ACTIVE') return children;
  if (state === 'VERIFICATION_REQUIRED' && (pathname === security || pathname === PATHS.ADMIN_IDENTITY_VERIFICATION)) {
    return <div className="min-h-screen app-bg-page p-4 sm:p-6">
      <div className="mx-auto mb-4 flex max-w-5xl flex-wrap items-center justify-between gap-3">
        <p className="font-semibold">{t('Hoàn tất xác minh danh tính để mở quyền quản trị.', 'Complete identity verification to use Admin features.')}</p>
        <button className="blog-management-control blog-management-button" onClick={() => void getKeycloakSession().logout()}>{t('Đăng xuất','Sign out')}</button>
      </div>
      {pathname === PATHS.ADMIN_IDENTITY_VERIFICATION ? <EkycVerification /> : <RestrictedSecurity />}
    </div>;
  }
  return <main className="app-bg-page min-h-screen p-6 grid place-items-center">
    <div className="app-bg-card border app-border rounded-xl max-w-lg p-6 space-y-4">
      <h1 className="text-lg font-bold">{t('Truy cập quản trị','Admin access')}</h1>
      <p role="status">{!response || response.pathname !== pathname ? t('Đang kiểm tra quyền…','Checking access…')
        : state === 'VERIFICATION_REQUIRED' ? t('Tài khoản cần xác minh danh tính.','Identity verification is required.')
          : state === 'SETUP_REQUIRED' ? t('Hãy hoàn tất thiết lập mật khẩu và đăng nhập lại.','Complete password setup and sign in again.')
            : state === 'UNAVAILABLE' ? t('Không thể kiểm tra quyền truy cập.','Could not check access.')
              : t('Tài khoản chưa được phép truy cập quản trị.','This account cannot access Admin.')}</p>
      <div className="flex flex-wrap gap-2">
        {state === 'VERIFICATION_REQUIRED' && <Link className="blog-management-control blog-management-button" to={security}>{t('Mở thiết lập bảo mật','Open security setup')}</Link>}
        {state === 'UNAVAILABLE' && <button className="blog-management-control blog-management-button" onClick={() => retry(value => value + 1)}>{t('Thử lại','Retry')}</button>}
        <button className="blog-management-control blog-management-button" onClick={() => void getKeycloakSession().logout()}>{t('Đăng xuất','Sign out')}</button>
      </div>
    </div>
  </main>;
}

function RestrictedSecurity() {
  const { i18n } = useTranslation();
  const en = i18n.resolvedLanguage === 'en';
  const returnUrl = PATHS.ADMIN_SETTINGS_SECTION('account-security');
  return <div className="mx-auto max-w-5xl">
    <Link className="blog-management-control blog-management-button blog-management-create"
      to={PATHS.ADMIN_IDENTITY_VERIFICATION + '?' + new URLSearchParams({ returnUrl })}>{en ? 'Verify identity' : 'Xác minh danh tính'}</Link>
  </div>;
}
