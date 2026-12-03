import { useState, type CSSProperties } from 'react';
import { Check, Layers, List, Menu, Monitor, Moon, Palette, PanelLeft, PanelLeftClose, Plus, RotateCcw, Sun } from 'lucide-react';
import { toast } from 'sonner';
import { useTheme } from '@/hooks/useTheme';
import { defaultAdminAppearance, saveAdminAppearance, useAdminAppearance, type AdminDensity } from '@/utils/adminAppearancePreference';
import { setAdminSidebarCollapsed, useAdminSidebarCollapsed } from '@/utils/adminSidebarPreference';
import { SettingsCard } from './settingsShared';
import { primary, secondary, type SettingsCopy } from './settingsPresentation';
import { AdminAppearancePreview } from './AdminAppearancePreview';

type Appearance = { dark: boolean; accent: string; collapsed: boolean; density: AdminDensity };
const palette = [
  [defaultAdminAppearance.accent, 'Xanh dương', 'Blue'], ['#7319ef', 'Tím', 'Purple'],
  ['#be51d7', 'Tím hồng', 'Orchid'], ['#00b5cf', 'Xanh ngọc', 'Cyan'],
  ['#00a477', 'Xanh lá', 'Green'], ['#ff8a35', 'Cam', 'Orange'], ['#dc4859', 'Đỏ', 'Red'],
] as const;
const densities = [
  { id: 'spacious', Icon: Menu, vi: 'Rộng rãi', en: 'Spacious' },
  { id: 'standard', Icon: List, vi: 'Tiêu chuẩn', en: 'Standard' },
  { id: 'compact', Icon: Layers, vi: 'Gọn gàng', en: 'Compact' },
] as const;

export function AdminAppearanceSettings({ t, lang }: { t: SettingsCopy; lang: 'vi' | 'en' }) {
  const { isDark, setTheme } = useTheme();
  const collapsed = useAdminSidebarCollapsed();
  const appearance = useAdminAppearance();
  const [draft, setDraft] = useState<Partial<Appearance>>({});
  const [error, setError] = useState(false);
  const saved: Appearance = { ...appearance, dark: isDark, collapsed };
  const value = { ...saved, ...draft };
  const dirty = value.dark !== saved.dark || value.accent !== saved.accent
    || value.collapsed !== saved.collapsed || value.density !== saved.density;
  const update = (change: Partial<Appearance>) => { setDraft(previous => ({ ...previous, ...change })); setError(false); };

  function save() {
    try {
      if (value.collapsed !== saved.collapsed && !setAdminSidebarCollapsed(value.collapsed)) throw new Error('Storage unavailable');
      if (value.accent !== saved.accent || value.density !== saved.density) {
        saveAdminAppearance({ accent: value.accent, density: value.density });
      }
      if (value.dark !== saved.dark) setTheme(value.dark ? 'dark' : 'light');
      setDraft({});
      setError(false);
      toast.success(t('Đã lưu giao diện quản trị.', 'Admin appearance saved.'));
    } catch { setError(true); }
  }

  const themeButtons = (preview: boolean) => <>
    {[false, true].map(dark => {
      const Icon = dark ? Moon : Sun;
      return <button key={String(dark)} type="button" aria-pressed={value.dark === dark}
        onClick={() => update({ dark })}>
        <Icon aria-hidden="true" />{dark ? t('Tối', 'Dark') : t('Sáng', 'Light')}
        {!preview && value.dark === dark && <Check className="settings-choice-check" size={18} aria-hidden="true" />}
      </button>;
    })}
  </>;

  return <div className="settings-appearance-grid">
    <div className="settings-stack">
      <SettingsCard title={t('Chế độ hiển thị', 'Display mode')} description={t('Chọn giao diện phù hợp với thói quen của bạn.', 'Choose the display mode that works for you.')} icon={<Sun />}>
        <div className="settings-appearance-choices vertical" role="group" aria-label={t('Chế độ hiển thị', 'Display mode')}>
          {themeButtons(false)}
        </div>
      </SettingsCard>
      <SettingsCard title={t('Màu chủ đạo', 'Accent color')} description={t('Áp dụng cho các thành phần chính trong giao diện quản trị.', 'Applies to the main elements of the admin interface.')} icon={<Palette />}>
        <div className="settings-color-palette" role="group" aria-label={t('Màu chủ đạo', 'Accent color')}>
          {palette.map(([accent, vi, en]) => <button key={accent} type="button" style={{ '--swatch': accent } as CSSProperties}
            aria-label={t(vi,en)} title={t(vi,en)} aria-pressed={value.accent === accent} onClick={() => update({ accent })}>
            {value.accent === accent && <Check size={18} aria-hidden="true" />}
          </button>)}
          <label className="settings-custom-swatch" title={t('Chọn màu tùy chỉnh', 'Choose a custom color')}
            style={{ '--swatch': !palette.some(([accent]) => accent === value.accent) ? value.accent : undefined } as CSSProperties}>
            <Plus size={17} aria-hidden="true" />
            <input type="color" aria-label={t('Chọn màu tùy chỉnh', 'Choose a custom color')} value={value.accent}
              onChange={event => update({ accent: event.currentTarget.value })} />
          </label>
        </div>
      </SettingsCard>
      <SettingsCard title={t('Bố cục sidebar', 'Sidebar layout')} description={t('Cách hiển thị thanh điều hướng bên trái.', 'Choose how the left navigation appears.')} icon={<PanelLeft />}>
        <div className="settings-appearance-choices horizontal" role="group" aria-label={t('Bố cục sidebar', 'Sidebar layout')}>
          {[false, true].map(compact => {
            const Icon = compact ? PanelLeftClose : PanelLeft;
            return <button key={String(compact)} type="button" aria-pressed={value.collapsed === compact} onClick={() => update({ collapsed: compact })}>
              <Icon aria-hidden="true" />{compact ? t('Thu gọn (chỉ icon)', 'Collapsed (icons only)') : t('Mở rộng', 'Expanded')}
              {value.collapsed === compact && <Check className="settings-choice-check" size={18} aria-hidden="true" />}
            </button>;
          })}
        </div>
      </SettingsCard>
      <SettingsCard title={t('Mật độ hiển thị', 'Display density')} description={t('Điều chỉnh khoảng cách và kích thước thành phần.', 'Adjust spacing and component size.')} icon={<Layers />}>
        <div className="settings-appearance-choices vertical density" role="group" aria-label={t('Mật độ hiển thị', 'Display density')}>
          {densities.map(({ id, Icon, vi, en }) => <button key={id} type="button" aria-pressed={value.density === id} onClick={() => update({ density: id })}>
            <Icon aria-hidden="true" />{t(vi,en)}
            {value.density === id && <Check className="settings-choice-check" size={18} aria-hidden="true" />}
          </button>)}
        </div>
      </SettingsCard>
    </div>
    <div className="settings-appearance-preview-panel">
      <SettingsCard title={t('Xem trước giao diện', 'Appearance preview')} description={t('Xem nhanh giao diện theo tùy chọn đã thiết lập.', 'Preview the selected appearance.')} icon={<Monitor />}
        action={<div className="settings-preview-controls" role="group" aria-label={t('Chế độ xem trước', 'Preview mode')}>{themeButtons(true)}</div>}>
        <AdminAppearancePreview {...value} t={t} lang={lang} />
      </SettingsCard>
      {error && <p className="settings-error" role="alert">{t('Không thể lưu giao diện. Vui lòng thử lại.', 'Could not save appearance. Please try again.')}</p>}
      <div className="settings-actions">
        <button type="button" className={secondary} onClick={() => update({ ...defaultAdminAppearance, dark: false, collapsed: false })}>
          <RotateCcw size={16} />{t('Khôi phục mặc định', 'Restore defaults')}
        </button>
        <button type="button" className={primary} disabled={!dirty} onClick={save}>
          <Check size={17} />{t('Lưu thay đổi', 'Save changes')}
        </button>
      </div>
    </div>
  </div>;
}
