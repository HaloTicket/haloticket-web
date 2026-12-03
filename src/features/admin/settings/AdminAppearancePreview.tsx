import { useEffect, useState } from 'react';
import { Activity, BarChart3, Bell, CalendarCheck, ChevronLeft, Clock, Moon, Search, Ticket } from 'lucide-react';
import { adminNavGroups } from '@/features/admin/components/adminNavigation';
import { getCheckinReport, type CheckinReportResponse } from '@/services/adminReportsApi';
import { adminAccentStyle, type AdminDensity } from '@/utils/adminAppearancePreference';
import type { SettingsCopy } from './settingsPresentation';

const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
function lastThirtyDays() {
  const now = Date.now();
  return { from: calendar.format(now - 29 * 86400000), to: calendar.format(now) };
}

export function AdminAppearancePreview({ dark, accent, collapsed, density, t, lang }: {
  dark: boolean; accent: string; collapsed: boolean; density: AdminDensity;
  t: SettingsCopy; lang: 'vi' | 'en';
}) {
  const [report, setReport] = useState<CheckinReportResponse>();
  const [unavailable, setUnavailable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    getCheckinReport({ ...lastThirtyDays(), page: 1, size: 5 }, controller.signal)
      .then(value => { if (!controller.signal.aborted) setReport(value); })
      .catch(() => { if (!controller.signal.aborted) setUnavailable(true); });
    return () => controller.abort();
  }, [attempt]);

  const number = new Intl.NumberFormat(lang === 'en' ? 'en-GB' : 'vi-VN', { maximumFractionDigits: 1 });
  const percent = (value: number | null | undefined) => value == null ? '—' : number.format(value) + '%';
  const summary = report?.summary;
  const events = report?.byEvent?.filter(row => row.checkinRate != null).slice(0, 5) ?? [];
  const timeline = report?.timeline ?? [];
  const max = Math.max(1, ...timeline.map(row => row.checkedIn));
  const scale = [max, Math.round(max * .75), Math.round(max * .5), Math.round(max * .25), 0];
  const metrics = [
    [t('Vé hợp lệ để check-in', 'Eligible tickets'), summary?.eligibleTickets, 'primary'],
    [t('Vé đã check-in', 'Checked in'), summary?.checkedInTickets, 'success'],
    [t('Vé chưa check-in', 'Not checked in'), summary?.notCheckedInTickets, 'warning'],
  ] as const;
  return <div className="settings-live-preview" data-preview-dark={dark} data-preview-collapsed={collapsed}
    data-preview-density={density} style={adminAccentStyle(accent, dark, true)}
    aria-label={t('Xem trước báo cáo check-in', 'Check-in report preview')}>
    <aside className="settings-mini-sidebar">
      <img className="settings-mini-logo" src={collapsed ? '/favicon.png' : `/assets/brand/logo-${dark ? 'dark' : 'light'}.png`}
        alt="HaloTicket" />
      {!collapsed && <div className="settings-mini-admin"><b>ADMIN</b>{t('Quản trị hệ thống', 'System administration')}</div>}
      <ul>{adminNavGroups.map(({ id, label, english, icon: Icon }) => <li key={id} data-active={id === 'system'} title={t(label, english)}>
        <Icon aria-hidden="true" />{!collapsed && <span>{t(label, english)}</span>}
      </li>)}</ul>
    </aside>
    <div className="settings-mini-main">
      <div className="settings-mini-header" aria-hidden="true">
        <ChevronLeft /><div><Search />{t('Tìm kiếm sự kiện, người dùng…', 'Search events, users…')}</div>
        <Clock /><Moon /><Bell /><b>Admin</b>
      </div>
      <div className="settings-mini-content">
        <div className="settings-mini-crumbs">{t('Quản lý sự kiện', 'Event management')} / {t('Báo cáo & thống kê', 'Reports & statistics')}</div>
        <h3>{t('Báo cáo & thống kê', 'Reports & statistics')}</h3>
        {unavailable && <button type="button" className="settings-mini-retry" onClick={() => { setUnavailable(false); setAttempt(value => value + 1); }}>
          {t('Thử tải lại báo cáo', 'Retry loading report')}
        </button>}
        <ul className="settings-mini-tabs">
          {[t('Tổng quan', 'Overview'), t('Doanh thu', 'Revenue'), t('Bán vé', 'Tickets'), t('Đơn hàng', 'Orders'), t('Sự kiện', 'Events'), 'Check-in'].map((title, index) => (
            <li key={title} data-active={index === 5}>{index === 5 ? <CalendarCheck /> : index === 2 ? <Ticket /> : <BarChart3 />}{title}</li>
          ))}
        </ul>
        <div className="settings-mini-metrics">
          {metrics.map(([label, value, tone]) => <div key={label} data-tone={tone}><span>{label}</span><strong>{value == null ? '—' : number.format(value)}</strong></div>)}
          <div className="settings-mini-rate"><span>{t('Tỷ lệ check-in', 'Check-in rate')}</span><strong>{percent(summary?.checkinRate)}</strong>
            {summary?.checkinRate != null && <i aria-hidden="true" style={{
              background: `conic-gradient(var(--color-brand-button) ${Math.max(0, Math.min(100, summary.checkinRate))}%, var(--preview-line) 0)`,
            }} />}
          </div>
        </div>
        <div className="settings-mini-charts">
          <section><h4><Activity />{t('Lượt check-in theo thời gian', 'Check-ins over time')}</h4>
            {timeline.length ? <div className="settings-mini-timeline">
              <ul>{scale.map((value, index) => <li key={index}>{value}</li>)}</ul>
              <div className="settings-mini-bars" role="img" aria-label={t('Biểu đồ lượt check-in', 'Check-in count chart')}>
                {timeline.map(row => <i key={row.bucket} title={row.label + ' · ' + number.format(row.checkedIn)}
                  style={{ height: (row.checkedIn / max) * 100 + '%' }} />)}
              </div>
            </div> : <p>{unavailable ? t('Không thể tải báo cáo.', 'Could not load report.') : report ? t('Chưa có dữ liệu.', 'No data yet.') : t('Đang tải…', 'Loading…')}</p>}
          </section>
          <section><h4>{t('Tỷ lệ check-in theo sự kiện', 'Check-in rate by event')}</h4>
            {events.length ? <ul className="settings-mini-event-bars">
              {events.map(row => <li key={row.eventId} title={row.title + ' · ' + percent(row.checkinRate)}><span>{row.title}</span>
                <div><i style={{ width: Math.max(0, Math.min(100, row.checkinRate ?? 0)) + '%' }} /></div>
              </li>)}
            </ul> : <p>{unavailable ? t('Không thể tải báo cáo.', 'Could not load report.') : report ? t('Chưa có dữ liệu.', 'No data yet.') : t('Đang tải…', 'Loading…')}</p>}
          </section>
        </div>
      </div>
    </div>
  </div>;
}
