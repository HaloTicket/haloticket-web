import { Bell, Home, Monitor, ShieldCheck, UserRound } from 'lucide-react';
import { NavLink, Navigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PATHS } from '@/routes/paths';
import ProfileSettingsSection from './ProfileSettingsSection';
import AccountSecuritySettingsSection from './AccountSecuritySettingsSection';
import { NotificationSettings } from './AdminSettingsPreferences';
import { AdminAppearanceSettings } from './AdminAppearanceSettings';
import '@/components/blog/management/blogManagement.css';
import './adminSettings.css';

const sections = [
  { id: 'profile', icon: UserRound, vi: 'Hồ sơ quản trị', en: 'Admin profile' },
  { id: 'account-security', icon: ShieldCheck, vi: 'Tài khoản & bảo mật', en: 'Account & security' },
  { id: 'appearance', icon: Monitor, vi: 'Giao diện', en: 'Appearance' },
  { id: 'notifications', icon: Bell, vi: 'Thông báo', en: 'Notifications' },
] as const;

export default function AdminSettings() {
  const { section } = useParams();
  const { i18n } = useTranslation();
  const lang = i18n.resolvedLanguage === 'en' ? 'en' : 'vi';
  const t = (vi: string, en: string) => lang === 'en' ? en : vi;
  const active = sections.find(item => item.id === section)?.id;
  if (!active) return <Navigate replace to={PATHS.ADMIN_SETTINGS_SECTION(section === 'privacy' ? 'account-security' : section === 'messages' ? 'notifications' : 'profile')} />;
  return <div className="settings-workspace">
    <header className="settings-page-heading">
      <p className="settings-breadcrumb"><Home size={16} aria-hidden="true" /><span>{t('Quản trị hệ thống', 'System administration')}</span>
        <span aria-hidden="true">/</span>{t('Cài đặt', 'Settings')}</p>
      <h1>{t('Cài đặt hệ thống', 'System settings')}</h1>
      <p>{t('Quản lý hồ sơ, bảo mật, giao diện và tùy chọn thông báo của tài khoản quản trị.', 'Manage your administrator profile, security, appearance and notifications.')}</p>
    </header>
    <nav className="flex min-w-0 max-w-full flex-wrap border-b app-border" aria-label={t('Mục cài đặt', 'Settings sections')}>
      {sections.map(({ id, icon: Icon, vi, en }) => <NavLink key={id} to={PATHS.ADMIN_SETTINGS_SECTION(id)} end data-blog-page-tab="">
        <Icon className="size-4 shrink-0" aria-hidden="true" /><span>{t(vi, en)}</span>
      </NavLink>)}
    </nav>
    <section key={active} className="settings-tab-content admin-tab-panel-transition" aria-label={t(
      sections.find(item => item.id === active)?.vi ?? 'Cài đặt',
      sections.find(item => item.id === active)?.en ?? 'Settings',
    )}>
      {active === 'profile' && <ProfileSettingsSection lang={lang} />}
      {active === 'account-security' && <AccountSecuritySettingsSection lang={lang} />}
      {active === 'appearance' && <AdminAppearanceSettings t={t} lang={lang} />}
      {active === 'notifications' && <NotificationSettings t={t} />}
    </section>
  </div>;
}
