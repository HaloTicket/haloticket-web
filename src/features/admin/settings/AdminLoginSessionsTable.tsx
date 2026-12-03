import { useMemo, useState, type ReactNode } from 'react';
import { CalendarDays, Globe2, Laptop, LogOut, MapPin, Smartphone } from 'lucide-react';
import {
  BlogColGroup, BlogPagination, BlogResizeHandle, BlogRowMenu, BlogSortHeader, BlogTableState,
} from '@/components/blog/management/BlogManagementTable';
import { useResizableColumns } from '@/components/blog/management/useResizableColumns';
import type { AdminLoginSession } from '@/services/adminSettingsApi';
import { dateText, type SettingsCopy } from './settingsPresentation';

type SortKey = 'device' | 'browser' | 'address' | 'startedAt' | 'active';
const minWidths = [200, 130, 132, 170, 132, 76];

function sortValue(session: AdminLoginSession, key: SortKey) {
  if (key === 'device') return session.device || session.clients.join(', ') || undefined;
  if (key === 'active') return Number(session.active !== false);
  if (key !== 'startedAt') return session[key];
  const value = Date.parse(session.startedAt || '');
  return Number.isFinite(value) ? value : undefined;
}

function BrowserCell({ value }: { value?: string }) {
  const browser = value?.match(/^(chrome|safari|edge|firefox|opera)\b/i)?.[1]?.toLowerCase();
  return <span className="settings-session-cell" title={value || undefined}>
    {browser ? <img src={`/assets/browsers/${browser}.svg`} alt="" width={17} height={17} />
      : value ? <Globe2 size={17} aria-hidden="true" /> : null}
    {value || '—'}
  </span>;
}

export function AdminLoginSessionsTable({ sessions, loading, error, lang, t, onRevoke }: {
  sessions: AdminLoginSession[];
  loading: boolean;
  error: string | null;
  lang: 'vi' | 'en';
  t: SettingsCopy;
  onRevoke?: (id: string) => void;
}) {
  const [sort, setSort] = useState<{ key: SortKey; direction: 'asc' | 'desc' }>();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(5);
  const { tableRef, widths, tableClassName, tableStyle, resizeHandleProps } = useResizableColumns(minWidths.length, minWidths);
  const label = t('Quản lý phiên đăng nhập', 'Sign-in sessions');
  const columns: { key: SortKey; label: string; render: (row: AdminLoginSession) => ReactNode }[] = [
    { key: 'device', label: t('Thiết bị', 'Device'), render: row => {
      const device = row.device || row.clients.join(', ');
      const Icon = /android|iphone|ipad/i.test(row.device || '') ? Smartphone : Laptop;
      return <span className="settings-session-cell" title={row.clients.join(', ') || device}>
        <Icon size={18} aria-hidden="true" /><span>{device || '—'}</span>
        {row.current && <span className="settings-badge">{t('Thiết bị hiện tại', 'Current device')}</span>}
      </span>;
    } },
    { key: 'browser', label: t('Trình duyệt', 'Browser'), render: row => <BrowserCell value={row.browser} /> },
    { key: 'address', label: t('Địa điểm (IP)', 'Location (IP)'), render: row => <span className="settings-session-cell">
      {row.address && <MapPin size={17} aria-hidden="true" />}{row.address || '—'}
    </span> },
    { key: 'startedAt', label: t('Thời gian đăng nhập', 'Sign-in time'), render: row => (
      <span className="settings-session-cell" title={row.lastAccess ? t('Hoạt động gần nhất', 'Last activity') + ' · ' + dateText(row.lastAccess, lang, true) : undefined}>
        <CalendarDays size={17} aria-hidden="true" />{dateText(row.startedAt, lang, true)}
      </span>
    ) },
    { key: 'active', label: t('Trạng thái', 'Status'), render: row => <span className="settings-session-status" data-active={row.active !== false}>
      <i aria-hidden="true" />{row.active === false ? t('Đã kết thúc', 'Ended') : t('Đang hoạt động', 'Active')}
    </span> },
  ];
  const ordered = useMemo(() => {
    const collator = new Intl.Collator(lang, { numeric: true, sensitivity: 'base' });
    const factor = sort?.direction === 'asc' ? 1 : -1;
    const key = sort?.key ?? 'startedAt';
    return [...sessions].sort((a, b) => {
      if (!sort && a.current !== b.current) return a.current ? -1 : 1;
      const av = sortValue(a, key);
      const bv = sortValue(b, key);
      if (av == null) return bv == null ? 0 : 1;
      if (bv == null) return -1;
      return factor * (typeof av === 'number' && typeof bv === 'number' ? av - bv : collator.compare(String(av), String(bv)));
    });
  }, [sessions, sort, lang]);
  const activePage = Math.min(page, Math.max(0, Math.ceil(ordered.length / size) - 1));
  const firstRow = activePage * size;
  const actionLabel = t('Thao tác', 'Actions');
  return <>
    <div role="region" aria-label={label} tabIndex={0} className="blog-management-table-scroll settings-session-scroll">
      <table ref={tableRef} className={`blog-management-table settings-session-table ${tableClassName}`} style={tableStyle}
        aria-label={label} aria-busy={loading}>
        <BlogColGroup widths={widths ?? minWidths} />
        <thead><tr>
          {columns.map(({ key, label: column }, index) => (
            <BlogSortHeader key={key} direction={sort?.key === key ? sort.direction : undefined}
              onSort={() => {
                setSort(previous => ({ key, direction: previous?.key === key && previous.direction === 'asc' ? 'desc' : 'asc' }));
                setPage(0);
              }}
              resizeHandle={<BlogResizeHandle {...resizeHandleProps(index, column)} />}>
              {column}
            </BlogSortHeader>
          ))}
          <th scope="col">{actionLabel}<BlogResizeHandle {...resizeHandleProps(columns.length, actionLabel)} /></th>
        </tr></thead>
        <tbody>{ordered.length ? ordered.slice(firstRow, firstRow + size).map(row => (
          <tr key={row.id}>
            {columns.map(({ key, render }) => <td key={key}>{render(row)}</td>)}
            <td>{row.active !== false && !row.current && onRevoke ? <BlogRowMenu label={t('Thao tác phiên', 'Session actions')} triggerClassName="blog-management-icon settings-session-menu">
              <button type="button" className="settings-session-menu-action" onClick={() => onRevoke(row.id)}>
                <LogOut size={15} />{t('Đăng xuất phiên', 'Sign out session')}
              </button>
            </BlogRowMenu> : '—'}</td>
          </tr>
        )) : <BlogTableState columns={minWidths.length} loading={loading} error={error}
          title={t('Chưa có phiên đang hoạt động.', 'No active sessions.')} />}</tbody>
      </table>
    </div>
    {ordered.length > 0 && <BlogPagination page={activePage} size={size} total={ordered.length} compact
      itemsLabel={t('phiên', 'sessions')} onPage={setPage} onSize={value => { setSize(value); setPage(0); }} />}
  </>;
}
