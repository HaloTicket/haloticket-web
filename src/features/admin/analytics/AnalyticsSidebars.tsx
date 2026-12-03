import { useState } from 'react';
import { AlertCircle, BarChart3, Bookmark, ChevronDown, ChevronUp, PanelLeft, PanelRight, Plus, Search, Sparkles } from 'lucide-react';
import { BlogRowMenu } from '@/components/blog/management/BlogManagementTable';
import type { AnalyticsLanguage, AttentionWorkspace, PinSummary, QuerySummary } from '@/services/adminAnalyticsApi';
import type { AttentionItem } from '@/types/ai';
import { AttentionRow, Status } from './AnalyticsOperations';
import { secondary, timeLabel, type Translate } from './analyticsPresentation';

export type ListState<T> = { data?: T; error?: string; loading: boolean };
const rowAction = 'blog-management-action';

function State({ state, onRetry, t }: { state: ListState<unknown>; onRetry: () => void; t: Translate }) {
  if (state.loading && !state.data) return <p className="analytics-muted" role="status">{t('Đang tải…', 'Loading…')}</p>;
  if (!state.error) return null;
  return <div className="analytics-inline-error" role="alert"><p>{state.error}</p><button type="button" className={secondary} onClick={onRetry}>{t('Thử lại', 'Retry')}</button></div>;
}

function groupHistory(items: QuerySummary[]) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const week = new Date(today);
  week.setDate(today.getDate() - 7);
  const groups: QuerySummary[][] = [[], [], [], []];
  for (const item of items) {
    const time = new Date(item.created_at);
    groups[time >= today ? 0 : time >= yesterday ? 1 : time >= week ? 2 : 3].push(item);
  }
  return groups;
}

export function HistoryPanel({ state, collapsed, busy, selected, lang, t, onToggle, onNew, onOpen, onRun, onPin, onDelete, onRetry }: {
  state: ListState<QuerySummary[]>; collapsed: boolean; busy: boolean; selected?: string; lang: AnalyticsLanguage; t: Translate;
  onToggle: () => void; onNew: () => void; onOpen: (item: QuerySummary) => void; onRun: (item: QuerySummary) => void;
  onPin: (item: QuerySummary) => void; onDelete: (item: QuerySummary) => void; onRetry: () => void;
}) {
  const [search, setSearch] = useState('');
  const normalized = search.trim().toLocaleLowerCase(lang);
  const items = (state.data ?? []).filter(item => item.question.toLocaleLowerCase(lang).includes(normalized));
  const groups = groupHistory(items);
  const names = [t('Hôm nay', 'Today'), t('Hôm qua', 'Yesterday'), t('7 ngày trước', 'Past 7 days'), t('Cũ hơn', 'Older')];
  const heading = t('Lịch sử truy vấn', 'Query history');
  return <aside className="blog-management-panel analytics-card analytics-history" aria-label={heading}>
    <div className="analytics-heading">
      <h2 className={collapsed ? 'analytics-collapsed-title' : undefined}>{heading}</h2>
      <button type="button" onClick={onToggle} aria-expanded={!collapsed} aria-controls="analytics-history-content" className="blog-management-icon"
        aria-label={collapsed ? t('Mở lịch sử truy vấn', 'Expand history') : t('Thu gọn lịch sử truy vấn', 'Collapse history')}>
        {collapsed ? <PanelLeft size={17} /> : <ChevronUp size={17} />}
      </button>
    </div>
    <div className="analytics-side-content" id="analytics-history-content" hidden={collapsed}>
      <button type="button" className={secondary + ' analytics-new'} disabled={busy} onClick={onNew}><Plus size={16} />{t('Truy vấn mới', 'New query')}</button>
      <label className="analytics-search">
        <Search size={16} aria-hidden="true" />
        <input className="blog-management-control" type="search" value={search} onChange={event => setSearch(event.target.value)}
          aria-label={t('Tìm trong lịch sử', 'Search history')} placeholder={t('Tìm trong lịch sử…', 'Search history…')} />
      </label>
      <State state={state} onRetry={onRetry} t={t} />
      {state.data && !items.length && <p className="analytics-muted">{normalized ? t('Không có truy vấn phù hợp.', 'No matching queries.') : t('Chưa có truy vấn nào.', 'No queries yet.')}</p>}
      <div className="analytics-history-scroll">
        {groups.map((group, index) => group.length > 0 && <section key={index}>
          <h3>{names[index]} ({group.length})</h3>
          <ul>{group.map(item => <li className="analytics-list-row" data-selected={item.id === selected} key={item.id}>
            <button type="button" className="analytics-item" disabled={busy} onClick={() => onOpen(item)} aria-current={item.id === selected || undefined} title={item.question}>
              <BarChart3 size={17} aria-hidden="true" />
              <span><strong>{item.question}</strong><small>{timeLabel(item.created_at, lang, index < 2 ? 'time' : 'date')}</small></span>
            </button>
            <BlogRowMenu label={t('Thao tác truy vấn', 'Query actions') + ' · ' + item.question} triggerClassName="analytics-menu-button">
              <button type="button" className={rowAction} disabled={busy} onClick={() => onOpen(item)}>{t('Xem kết quả', 'View result')}</button>
              <button type="button" className={rowAction} disabled={busy} onClick={() => onRun(item)}>{t('Phân tích lại', 'Reanalyze')}</button>
              <button type="button" className={rowAction} disabled={busy} onClick={() => onPin(item)}>{t('Ghim báo cáo', 'Pin report')}</button>
              <button type="button" className={rowAction + ' text-rose-600 dark:text-rose-300'} disabled={busy} onClick={() => onDelete(item)}>{t('Xóa khỏi lịch sử', 'Delete from history')}</button>
            </BlogRowMenu>
          </li>)}</ul>
        </section>)}
      </div>
    </div>
  </aside>;
}

export function UtilitiesPanel({ attention, pins, collapsed, selected, busy, lang, t, onToggle, onAlert, onAttentionRetry, onPinsRetry, onOpen, onRun, onRename, onUnpin }: {
  attention: ListState<AttentionWorkspace>; pins: ListState<PinSummary[]>; collapsed: boolean; selected?: string; busy: boolean;
  lang: AnalyticsLanguage; t: Translate; onToggle: () => void; onAlert: (items: AttentionItem[]) => void; onAttentionRetry: () => void;
  onPinsRetry: () => void; onOpen: (pin: PinSummary) => void; onRun: (pin: PinSummary) => void; onRename: (pin: PinSummary) => void; onUnpin: (pin: PinSummary) => void;
}) {
  const [alertsExpanded, setAlertsExpanded] = useState(false);
  const [pinsExpanded, setPinsExpanded] = useState(false);
  const items = attention.data?.items ?? [];
  const reports = pins.data ?? [];
  const actions = attention.data?.recent_actions ?? [];
  return <aside className="analytics-utilities" aria-label={t('Cần chú ý và báo cáo đã ghim', 'Attention and pinned reports')}>
    <section className="blog-management-panel analytics-card">
      <div className="analytics-heading analytics-utilities-heading">
        <h2 className={collapsed ? 'analytics-collapsed-title' : undefined}><AlertCircle size={17} className="analytics-critical" />
          {t('Cần chú ý', 'Needs attention')}{attention.data && ' (' + items.length + ')'}</h2>
        {!collapsed && <button type="button" className="analytics-quick" disabled={busy || items.length === 0}
          title={items.length > 8 ? t('Phân tích 8 cảnh báo ưu tiên', 'Analyze the 8 highest-priority alerts') : undefined}
          onClick={() => onAlert(items.slice(0, 8))}>
          <Sparkles size={14} />{t('AI xử lý nhanh', 'AI quick resolution')}
        </button>}
        <button type="button" className="blog-management-icon" onClick={onToggle} aria-expanded={!collapsed} aria-controls="analytics-utilities-content analytics-pins-content"
          aria-label={collapsed ? t('Mở cột tiện ích', 'Expand utilities') : t('Thu gọn cột tiện ích', 'Collapse utilities')}>
          {collapsed ? <PanelRight size={17} /> : <ChevronUp size={17} />}
        </button>
      </div>
      <div id="analytics-utilities-content" className="analytics-side-content" hidden={collapsed}>
        <State state={attention} onRetry={onAttentionRetry} t={t} />
        {attention.data && Object.values(attention.data.sources).includes('unavailable') && <p className="analytics-muted">
          {t('Một số nguồn cảnh báo chưa khả dụng.', 'Some alert sources are unavailable.')}
        </p>}
        {attention.data && !items.length && <p className="analytics-muted">{t('Không có cảnh báo từ các nguồn đã kiểm tra.', 'No alerts from the available sources.')}</p>}
        <ul className="analytics-alert-list">
          {(alertsExpanded ? items : items.slice(0, 4)).map(item => <AttentionRow key={item.id} item={item} lang={lang} t={t} disabled={busy} onAnalyze={() => onAlert([item])} />)}
        </ul>
        {items.length > 4 && <button type="button" className="analytics-text-button" aria-expanded={alertsExpanded} onClick={() => setAlertsExpanded(!alertsExpanded)}>
          {alertsExpanded ? t('Thu gọn', 'Show less') : t('Xem thêm', 'Show more')}<ChevronDown size={14} />
        </button>}
        {actions.length > 0 && <details className="analytics-action-history">
          <summary>{t('Lịch sử xử lý', 'Action history')}</summary>
          <ul>{actions.map((action, index) => <li key={action.alert_id + ':' + index}>
            <strong>{action.alert_id.startsWith('STOCK_DISCREPANCY:') ? t('Đồng bộ kho vé', 'Synchronize stock') : t('Phát hành lại vé', 'Reissue tickets')}</strong>
            <Status status={action.status} t={t} />
            <small title={action.alert_id}>{action.alert_id.split(':')[1]} · {timeLabel(action.updated_at, lang)}</small>
          </li>)}</ul>
        </details>}
      </div>
    </section>
    <section className="blog-management-panel analytics-card" hidden={collapsed}>
      <div className="analytics-heading">
        <h2><Bookmark size={16} />{t('Báo cáo đã ghim', 'Pinned reports')}{pins.data && ' (' + reports.length + ')'}</h2>
        {reports.length > 5 && <button type="button" className="analytics-text-button" aria-expanded={pinsExpanded} onClick={() => setPinsExpanded(!pinsExpanded)}>
          {pinsExpanded ? t('Thu gọn', 'Show less') : t('Xem tất cả', 'View all')}
        </button>}
      </div>
      <div id="analytics-pins-content" className="analytics-side-content">
        <State state={pins} onRetry={onPinsRetry} t={t} />
        {pins.data && !reports.length && <p className="analytics-muted">
          {t('Chưa có báo cáo đã ghim. Ghim kết quả phân tích để xem lại nhanh.', 'No pinned reports. Pin a result to open it quickly later.')}
        </p>}
        <ul>{(pinsExpanded ? reports : reports.slice(0, 5)).map(pin => <li className="analytics-list-row analytics-pin-row" data-selected={selected === pin.pin_id} key={pin.pin_id}>
          <button type="button" className="analytics-item" disabled={busy} onClick={() => onOpen(pin)} aria-current={selected === pin.pin_id || undefined} title={pin.title}>
            <BarChart3 size={17} aria-hidden="true" /><span><strong>{pin.title}</strong><small>{t('Cập nhật', 'Updated')} {timeLabel(pin.updated_at, lang)}</small></span>
          </button>
          <BlogRowMenu label={t('Thao tác báo cáo', 'Report actions') + ' · ' + pin.title} triggerClassName="analytics-menu-button">
            <button type="button" className={rowAction} disabled={busy} onClick={() => onOpen(pin)}>{t('Xem báo cáo', 'View report')}</button>
            <button type="button" className={rowAction} disabled={busy} onClick={() => onRun(pin)}>{t('Phân tích lại', 'Reanalyze')}</button>
            <button type="button" className={rowAction} disabled={busy} onClick={() => onRename(pin)}>{t('Đổi tên', 'Rename')}</button>
            <button type="button" className={rowAction + ' text-rose-600 dark:text-rose-300'} disabled={busy} onClick={() => onUnpin(pin)}>{t('Bỏ ghim', 'Unpin')}</button>
          </BlogRowMenu>
        </li>)}</ul>
      </div>
    </section>
  </aside>;
}
