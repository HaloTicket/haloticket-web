import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertCircle, BarChart3, Database, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { AdminConfirmModal } from '@/components/admin/AdminConfirmModal';
import '@/components/blog/management/blogManagement.css';
import {
  adminAnalyticsApi as api, type ActionReceipt, type AnalyticsChart, type AnalyticsLanguage, type AttentionWorkspace,
  type OperationalIssue, type OperationsResult, type PinSummary, type QuerySummary, type SavedPin, type SavedQuery,
} from '@/services/adminAnalyticsApi';
import type { AttentionItem } from '@/types/ai';
import { aiErrorMessage, resolveAiError } from '@/utils/aiErrors';
import { AnalyticsResult, type ResultTab } from './analytics/AnalyticsResult';
import { HistoryPanel, UtilitiesPanel, type ListState } from './analytics/AnalyticsSidebars';
import { ActionPreviewDetails, OperationsPanel } from './analytics/AnalyticsOperations';
import { chartModel, primary, secondary } from './analytics/analyticsPresentation';
import './analytics/analytics.css';

const suggestions: [string, string][] = [
  ['Top 5 sự kiện có doanh thu cao nhất', 'Top 5 events by revenue'],
  ['Doanh thu theo tháng', 'Monthly revenue'],
  ['Vé bán theo thể loại', 'Tickets sold by category'],
  ['Hiệu quả bán vé của các sự kiện', 'Ticket sales by event'],
  ['Thống kê người dùng mới', 'New user statistics'],
  ['Tỷ lệ thanh toán thành công', 'Payment success rate'],
  ['Thống kê yêu cầu rút tiền', 'Payout request statistics'],
  ['Tình hình kiểm duyệt sự kiện', 'Event review status'],
];
const limit = 1000;
type Selection = { kind: 'query'; record: SavedQuery } | { kind: 'pin'; record: SavedPin };
type Dialog = { kind: 'delete'; item: QuerySummary } | { kind: 'unpin'; pinId: string } |
  { kind: 'rename'; pin: PinSummary } | { kind: 'action'; issue: OperationalIssue; id: string };
type Pending = 'analyze' | 'open' | 'operations' | 'action' | 'save';
type Ops = { items: AttentionItem[]; result?: OperationsResult; error?: string };

function message(error: unknown) { return aiErrorMessage(resolveAiError(error)); }

export function AdminAiAnalytics() {
  const { i18n } = useTranslation();
  const lang: AnalyticsLanguage = i18n.language?.startsWith('en') ? 'en' : 'vi';
  const t = useCallback((vi: string, en: string) => lang === 'en' ? en : vi, [lang]);
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedPin = searchParams.get('pin');
  const linkOpened = useRef('');
  const input = useRef<HTMLTextAreaElement>(null);
  const center = useRef<HTMLElement>(null);
  const request = useRef<Pending | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<ListState<QuerySummary[]>>({ loading: true });
  const [pins, setPins] = useState<ListState<PinSummary[]>>({ loading: true });
  const [attention, setAttention] = useState<ListState<AttentionWorkspace>>({ loading: true });
  const [selection, setSelection] = useState<Selection>();
  const [activeTab, setActiveTab] = useState<ResultTab>('analysis');
  const [chart, setChart] = useState<AnalyticsChart>();
  const [error, setError] = useState('');
  const [failedQuestion, setFailedQuestion] = useState<{ question: string; pin?: PinSummary }>();
  const [operations, setOperations] = useState<Ops>();
  const [receipts, setReceipts] = useState<Record<string, ActionReceipt>>({});
  const [dialog, setDialog] = useState<Dialog>();
  const [dialogError, setDialogError] = useState('');
  const [name, setName] = useState('');
  const [collapseHistory, setCollapseHistory] = useState(false);
  const [collapseUtilities, setCollapseUtilities] = useState(false);
  const [schemaOpen, setSchemaOpen] = useState(false);
  const [schema, setSchema] = useState<ListState<string>>({ loading: false });

  const loadHistory = useCallback(async () => {
    setHistory(previous => ({ ...previous, loading: true, error: undefined }));
    try {
      const { queries } = await api.queries();
      setHistory({ data: queries, loading: false });
    } catch (failure) {
      setHistory(previous => ({ ...previous, loading: false, error: message(failure) }));
    }
  }, []);
  const loadPins = useCallback(async () => {
    setPins(previous => ({ ...previous, loading: true, error: undefined }));
    try { setPins({ data: (await api.pins()).pins, loading: false }); }
    catch (failure) { setPins(previous => ({ ...previous, loading: false, error: message(failure) })); }
  }, []);
  const loadAttention = useCallback(async () => {
    setAttention(previous => ({ ...previous, loading: true, error: undefined }));
    try {
      const data = await api.attention();
      setAttention({ data, loading: false });
      const actions = data.recent_actions?.filter(action => action.status === 'processing');
      if (actions?.length) {
        setReceipts(previous => ({ ...previous, ...Object.fromEntries(actions.map(action => [action.alert_id, action])) }));
      }
      return data;
    } catch (failure) {
      setAttention(previous => ({ ...previous, loading: false, error: message(failure) }));
      return undefined;
    }
  }, []);

  useEffect(() => {
    void loadHistory(); void loadPins(); void loadAttention();
  }, [loadHistory, loadPins, loadAttention]);

  useEffect(() => {
    const processing = Object.keys(receipts).filter(id => receipts[id].status === 'processing');
    if (!processing.length) return;
    let active = true;
    let checking = false;
    const timer = window.setInterval(async () => {
      if (checking) return;
      checking = true;
      const status = await Promise.allSettled(processing.map(id => api.actionStatus(id)));
      if (!active) return;
      checking = false;
      const changed: Record<string, ActionReceipt> = {};
      status.forEach((entry, index) => {
        if (entry.status === 'fulfilled' && entry.value.receipt && entry.value.receipt.status !== 'processing') {
          changed[processing[index]] = entry.value.receipt;
        }
      });
      if (Object.keys(changed).length) {
        setReceipts(previous => ({ ...previous, ...changed }));
        void loadAttention();
      }
    }, 4000);
    return () => { active = false; window.clearInterval(timer); };
  }, [receipts, loadAttention]);

  useLayoutEffect(() => {
    if (!input.current) return;
    input.current.style.height = 'auto';
    input.current.style.height = Math.max(68, Math.min(input.current.scrollHeight + 2, 172)) + 'px';
  }, [question]);

  const start = useCallback((kind: Pending) => {
    if (request.current) return false;
    request.current = kind;
    setPending(kind);
    return true;
  }, []);
  const finish = useCallback(() => { request.current = null; setPending(null); }, []);

  const show = useCallback((next: Selection) => {
    setSelection(next);
    setQuestion(next.record.question);
    setActiveTab('analysis');
    setOperations(undefined);
    setError('');
    setFailedQuestion(undefined);
    const preferred = next.kind === 'pin' ? next.record.chart_type : '';
    setChart(['bar', 'horizontal', 'line', 'pie'].includes(preferred) ? preferred as AnalyticsChart : undefined);
  }, []);

  const openPin = useCallback(async (pinId: string) => {
    if (!start('open')) return;
    setError(''); setFailedQuestion(undefined); setOperations(undefined);
    try { show({ kind: 'pin', record: await api.pin(pinId) }); }
    catch (failure) { setError(message(failure)); }
    finally { finish(); }
  }, [start, show, finish]);

  useEffect(() => {
    if (!linkedPin) { linkOpened.current = ''; return; }
    if (linkOpened.current === linkedPin || request.current) return;
    linkOpened.current = linkedPin;
    void openPin(linkedPin);
  }, [linkedPin, openPin, pending]);

  function clearLink() {
    if (!linkedPin) return;
    setSearchParams(previous => {
      const next = new URLSearchParams(previous);
      next.delete('pin');
      return next;
    }, { replace: true });
  }

  async function openQuery(item: QuerySummary) {
    if (!start('open')) return;
    clearLink(); setError(''); setFailedQuestion(undefined); setOperations(undefined);
    try { show({ kind: 'query', record: await api.query(item.id) }); }
    catch (failure) { setError(message(failure)); }
    finally { finish(); }
  }

  async function analyze(value: string, pinned?: PinSummary) {
    const text = value.trim();
    if (!text || text.length > limit || !start('analyze')) return;
    setQuestion(text);
    setError(''); setFailedQuestion(undefined); setOperations(undefined);
    if (!pinned) clearLink();
    try {
      const record = await api.analyze(text, lang);
      setHistory(previous => ({ data: [record, ...(previous.data ?? []).filter(item => item.id !== record.id)].slice(0, 50), loading: false }));
      show({ kind: 'query', record });
      if (pinned) {
        try {
          const model = chartModel(record.result.data ?? [], record.result.columns);
          const preferred = model?.compatible.includes(pinned.chart_type as AnalyticsChart) ? pinned.chart_type : model?.preferred;
          await api.updatePin(pinned.pin_id, record.id, preferred ?? 'table');
          show({ kind: 'pin', record: { ...record, pin_id: pinned.pin_id, title: pinned.title, chart_type: preferred ?? 'table', updated_at: record.created_at, legacy: false } });
          void loadPins();
        } catch (failure) {
          setError(t('Truy vấn mới đã lưu. Chưa cập nhật được báo cáo đã ghim.', 'The new query was saved. The pinned report could not be updated.') + ' ' + message(failure));
        }
      }
    } catch (failure) {
      setError(message(failure));
      setFailedQuestion(resolveAiError(failure).retryable ? { question: text, pin: pinned } : undefined);
    } finally { finish(); }
  }

  async function pinQuery(id: string, selectedChart?: AnalyticsChart) {
    if (!start('save')) return;
    try {
      const record = selection?.kind === 'query' && selection.record.id === id ? selection.record : await api.query(id);
      const model = chartModel(record.result.data ?? [], record.result.columns);
      await api.createPin(id, selectedChart ?? model?.preferred ?? 'table');
      await loadPins();
      toast.success(t('Đã ghim báo cáo', 'Report pinned'));
    } catch (failure) {
      toast.error(resolveAiError(failure).code === 'PIN_LIMIT' ? t('Đã đạt giới hạn báo cáo đã ghim.', 'Pinned report limit reached.') : message(failure));
    } finally { finish(); }
  }

  async function analyzeAlerts(items: AttentionItem[]) {
    if (!items.length || !start('operations')) return;
    setOperations({ items });
    try {
      const result = await api.analyzeAlerts(items.map(item => item.id), lang);
      const ids = result.issues.filter(issue => issue.preview).map(issue => issue.alerts[0].id);
      const latestReceipts = await Promise.allSettled(ids.map(id => api.actionStatus(id)));
      setReceipts(previous => {
        const next = { ...previous };
        latestReceipts.forEach((entry, index) => {
          if (entry.status === 'fulfilled') {
            if (entry.value.receipt && entry.value.receipt.status !== 'resolved') next[ids[index]] = entry.value.receipt;
            else delete next[ids[index]];
          }
        });
        return next;
      });
      setOperations({ items, result });
    } catch (failure) { setOperations({ items, error: message(failure) }); }
    finally { finish(); }
  }

  async function checkAlert(alertId: string) {
    if (!start('action')) return;
    try {
      const [status, live] = await Promise.all([api.actionStatus(alertId), loadAttention()]);
      const receipt = status.receipt;
      if (receipt) {
        const state = receipt.status === 'resolved' && live?.items.some(item => item.id === alertId) ? 'manual' : receipt.status;
        setReceipts(previous => ({ ...previous, [alertId]: { ...receipt, status: state } }));
      } else if (live) {
        toast.info(live.items.some(item => item.id === alertId)
          ? t('Cảnh báo vẫn còn. Phân tích lại để cập nhật dữ liệu.', 'The alert remains open. Reanalyze to update the evidence.')
          : t('Cảnh báo không còn trong danh sách hiện tại. Kiểm tra nguồn nghiệp vụ để xác nhận.', 'The alert is absent from the current list. Check the business source to confirm.'));
      }
    } catch (failure) { toast.error(message(failure)); }
    finally { finish(); }
  }

  function openDialog(next: Dialog) {
    setDialogError('');
    setName(next.kind === 'rename' ? next.pin.title : '');
    setDialog(next);
  }

  async function confirm() {
    if (!dialog || !start(dialog.kind === 'action' ? 'action' : 'save')) return;
    setDialogError('');
    try {
      if (dialog.kind === 'delete') {
        await api.deleteQuery(dialog.item.id);
        const id = dialog.item.id;
        setHistory(previous => ({ ...previous, data: previous.data?.filter(item => item.id !== id) }));
        if (selection?.kind === 'query' && selection.record.id === id) { setSelection(undefined); setQuestion(''); }
      } else if (dialog.kind === 'rename') {
        await api.renamePin(dialog.pin.pin_id, name.trim());
        if (selection?.kind === 'pin' && selection.record.pin_id === dialog.pin.pin_id) {
          setSelection({ kind: 'pin', record: { ...selection.record, title: name.trim() } });
        }
        void loadPins();
      } else if (dialog.kind === 'unpin') {
        await api.deletePin(dialog.pinId);
        const id = dialog.pinId;
        setPins(previous => ({ ...previous, data: previous.data?.filter(pin => pin.pin_id !== id) }));
        if (selection?.kind === 'pin' && selection.record.pin_id === id) { clearLink(); setSelection(undefined); }
      } else if (dialog.issue.preview) {
        const id = dialog.issue.alerts[0].id;
        const receipt = await api.runAction(dialog.issue.preview.kind, id, dialog.issue.preview.token, dialog.id);
        setReceipts(previous => ({ ...previous, [id]: receipt }));
        void loadAttention();
      }
      setDialog(undefined);
    } catch (failure) {
      setDialogError(resolveAiError(failure).code === 'ANALYTICS_PREVIEW_CHANGED'
        ? t('Dữ liệu nghiệp vụ đã thay đổi. Hủy và phân tích lại để xem số liệu mới.', 'The business data has changed. Cancel and reanalyze to review the new values.')
        : message(failure));
    } finally { finish(); }
  }

  async function loadSchema() {
    if (schema.loading) return;
    setSchema({ loading: true });
    try { setSchema({ loading: false, data: (await api.schema()).schema }); }
    catch (failure) { setSchema({ loading: false, error: message(failure) }); }
  }

  function focusResult() {
    if (window.matchMedia?.('(max-width: 1000px)').matches) center.current?.scrollIntoView({ block: 'start' });
  }

  function newQuery() {
    clearLink(); setQuestion(''); setSelection(undefined); setOperations(undefined); setError(''); setFailedQuestion(undefined);
    input.current?.focus();
  }

  const selectedPinId = selection?.kind === 'pin' ? selection.record.pin_id : pins.data?.find(pin => selection &&
    pin.question === selection.record.question && pin.sql === selection.record.result.generated_sql)?.pin_id;
  const busy = pending !== null;
  const selected = selection?.record;
  const rerunPin = pins.data?.find(pin => pin.pin_id === selectedPinId);

  return <div className="analytics-workspace">
    <header className="analytics-page-title">
      <p><span>{t('AI hỗ trợ quản trị', 'Admin AI')}</span> / {t('Phân tích & đề xuất', 'Analysis & recommendations')}</p>
      <h1>{t('Phân tích & đề xuất', 'Analysis & recommendations')}</h1>
      <p>{t('Truy vấn dữ liệu hệ thống, phân tích thông minh và hỗ trợ ra quyết định bằng AI.', 'Query system data, analyze results, and inform administrative decisions with AI.')}</p>
    </header>
    <section className="blog-management-panel analytics-card analytics-composer">
      <div className="analytics-heading">
        <div className="analytics-composer-heading">
          <div className="analytics-sparkle"><Sparkles size={27} aria-hidden="true" /></div>
          <div><h2>{t('Phân tích dữ liệu AI', 'AI data analysis')}</h2>
            <p>{t('Đặt câu hỏi bằng ngôn ngữ tự nhiên để truy vấn và phân tích dữ liệu hệ thống.', 'Ask a question in natural language to query and analyze system data.')}</p></div>
        </div>
        <button type="button" className={secondary} aria-expanded={schemaOpen} aria-controls="analytics-schema" onClick={() => {
          setSchemaOpen(!schemaOpen);
          if (!schemaOpen && !schema.data && !schema.loading) void loadSchema();
        }}><Database size={17} />{t('Xem cấu trúc dữ liệu', 'View data schema')}</button>
      </div>
      <div id="analytics-schema" hidden={!schemaOpen}>
        {schema.loading && <p role="status" className="analytics-muted">{t('Đang tải cấu trúc…', 'Loading schema…')}</p>}
        {schema.error && <div className="analytics-inline-error" role="alert"><p>{schema.error}</p><button className={secondary} type="button" onClick={() => void loadSchema()}>{t('Thử lại', 'Retry')}</button></div>}
        {schema.data && <pre className="analytics-code" tabIndex={0}>{schema.data}</pre>}
      </div>
      <form onSubmit={event => { event.preventDefault(); void analyze(question); }}>
        <textarea ref={input} className="blog-management-control analytics-textarea" value={question} maxLength={limit}
          disabled={busy} aria-label={t('Câu hỏi phân tích', 'Analysis question')}
          placeholder={t('Bạn muốn phân tích dữ liệu gì hôm nay?', 'What would you like to analyze today?')}
          onChange={event => setQuestion(event.target.value)} onKeyDown={event => {
            if (event.key === 'Enter' && event.ctrlKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); }
          }} />
        <div className="analytics-form-footer">
          <p>{t('Hỗ trợ tiếng Việt và tiếng Anh', 'Vietnamese and English supported')} <span aria-hidden="true">·</span> {t('Nhấn Ctrl + Enter để gửi', 'Press Ctrl + Enter to submit')}</p>
          <div className="analytics-actions">
            <span className="analytics-counter">{question.length.toLocaleString(lang)}/{limit.toLocaleString(lang)}</span>
            <button className={primary} type="submit" disabled={busy || !question.trim()}>
              {pending === 'analyze' ? <Loader2 size={17} className="motion-safe:animate-spin" /> : <Sparkles size={17} />}
              {pending === 'analyze' ? t('Đang phân tích…', 'Analyzing…') : t('Phân tích ngay', 'Analyze now')}
            </button>
          </div>
        </div>
      </form>
      <div className="analytics-suggestion-section">
        <h3>{t('Gợi ý phân tích', 'Suggested queries')}</h3>
        <div className="analytics-suggestions">{suggestions.map(([vi, en]) => <button type="button" key={vi} disabled={busy}
          onClick={() => { setQuestion(t(vi, en)); input.current?.focus(); }}>{t(vi, en)}</button>)}</div>
      </div>
    </section>

    <div className="analytics-grid" data-history-collapsed={collapseHistory} data-utilities-collapsed={collapseUtilities}>
      <HistoryPanel state={history} collapsed={collapseHistory} selected={selection?.kind === 'query' ? selection.record.id : undefined}
        busy={busy} lang={lang} t={t} onToggle={() => setCollapseHistory(!collapseHistory)} onNew={newQuery}
        onOpen={item => { void openQuery(item); focusResult(); }} onRun={item => { void analyze(item.question); focusResult(); }}
        onPin={item => void pinQuery(item.id)} onDelete={item => openDialog({ kind: 'delete', item })} onRetry={() => void loadHistory()} />

      <section ref={center} className="blog-management-panel analytics-card analytics-results" aria-label={t('Kết quả phân tích', 'Analysis result')}>
        {!operations && error && <div className="analytics-error analytics-inline-error" role="alert"><AlertCircle size={17} /><p>{error}</p>
          {failedQuestion && <button type="button" className={secondary} disabled={busy} onClick={() => void analyze(failedQuestion.question, failedQuestion.pin)}>{t('Thử lại', 'Retry')}</button>}
        </div>}
        {operations ? <OperationsPanel selection={operations.items} result={operations.result} busy={pending === 'operations'} blocked={busy}
          processingId={pending === 'action' && dialog?.kind === 'action' ? dialog.issue.alerts[0].id : undefined} error={operations.error}
          receipts={receipts} lang={lang} t={t} onAnalyze={() => void analyzeAlerts(operations.items)} onCheck={id => void checkAlert(id)}
          onCancel={() => setOperations(undefined)} onConfirm={issue => openDialog({ kind: 'action', issue, id: crypto.randomUUID() })} />
          : pending === 'open' || pending === 'analyze' ? <>
            <h2>{t('Kết quả phân tích', 'Analysis result')}</h2>
            <div className="analytics-skeleton" role="status" aria-busy="true"><span className="sr-only">{t('Đang tải kết quả', 'Loading results')}</span><div /><div /><div /></div>
          </> : selected ? <AnalyticsResult key={selection.kind === 'query' ? selection.record.id : selection.record.pin_id + ':' + selected.created_at}
            question={selected.question} title={selection.kind === 'pin' ? selection.record.title : undefined} date={selected.created_at}
            result={selected.result} legacy={selection.kind === 'pin' && selection.record.legacy} pinId={selectedPinId} busy={busy}
            canPin={!!selectedPinId || (selection.kind === 'query' && !!selected.result.generated_sql)}
            tab={activeTab} setTab={setActiveTab} chart={chart} setChart={setChart} lang={lang} t={t}
            onRerun={() => void analyze(selected.question || (selection.kind === 'pin' ? selection.record.title : ''), rerunPin)}
            onPin={() => selectedPinId ? openDialog({ kind: 'unpin', pinId: selectedPinId }) : selection.kind === 'query' ? void pinQuery(selection.record.id, chart) : undefined} />
            : <>
              <h2>{t('Kết quả phân tích', 'Analysis result')}</h2>
              <div className="analytics-empty analytics-start"><BarChart3 size={26} aria-hidden="true" />
                <h3>{t('Chưa có kết quả', 'No results yet')}</h3>
                <p>{t('Nhập câu hỏi để phân tích hoặc mở một kết quả đã lưu.', 'Ask a question or open a saved result.')}</p>
              </div>
            </>}
      </section>

      <UtilitiesPanel attention={attention} pins={pins} collapsed={collapseUtilities} selected={selectedPinId} busy={busy}
        lang={lang} t={t} onToggle={() => setCollapseUtilities(!collapseUtilities)} onAlert={items => { void analyzeAlerts(items); focusResult(); }}
        onAttentionRetry={() => void loadAttention()} onPinsRetry={() => void loadPins()}
        onOpen={pin => { clearLink(); void openPin(pin.pin_id); focusResult(); }} onRun={pin => { void analyze(pin.question || pin.title, pin); focusResult(); }}
        onRename={pin => openDialog({ kind: 'rename', pin })} onUnpin={pin => openDialog({ kind: 'unpin', pinId: pin.pin_id })} />
    </div>

    {dialog && <AdminConfirmModal
      title={dialog.kind === 'delete' ? t('Xóa khỏi lịch sử', 'Delete query from history') : dialog.kind === 'unpin' ? t('Bỏ ghim báo cáo', 'Unpin report') :
        dialog.kind === 'rename' ? t('Đổi tên báo cáo', 'Rename report') : dialog.issue.preview?.kind === 'issuance' ?
          t('Xác nhận yêu cầu phát hành lại vé', 'Confirm ticket reissue request') : t('Xác nhận đồng bộ kho vé', 'Confirm ticket stock synchronization')}
      confirmText={dialog.kind === 'rename' ? t('Lưu', 'Save') : t('Xác nhận', 'Confirm')} cancelText={t('Hủy', 'Cancel')}
      isDanger={dialog.kind === 'delete' || dialog.kind === 'unpin'} pending={busy} confirmDisabled={dialog.kind === 'rename' && !name.trim()}
      onClose={() => setDialog(undefined)} onConfirm={() => void confirm()}>
      {dialog.kind === 'rename' && <label className="analytics-rename">{t('Tên báo cáo', 'Report title')}
        <input className="blog-management-control" autoComplete="off" maxLength={200} value={name} onChange={event => setName(event.target.value)} />
      </label>}
      {dialog.kind === 'delete' && <p className="text-sm app-text-main">{dialog.item.question}</p>}
      {dialog.kind === 'action' && dialog.issue.preview && <ActionPreviewDetails preview={dialog.issue.preview} t={t} />}
      {dialogError && <p role="alert" className="analytics-error">{dialogError}</p>}
    </AdminConfirmModal>}
  </div>;
}

export default AdminAiAnalytics;
