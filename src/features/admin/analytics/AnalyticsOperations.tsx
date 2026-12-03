import { AlertTriangle, ArrowUpRight, RefreshCw, Sparkles, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ActionPreview, ActionReceipt, AnalyticsLanguage, OperationalIssue, OperationsResult } from '@/services/adminAnalyticsApi';
import type { AttentionItem } from '@/types/ai';
import { columnLabel, formatCell, primary, secondary, timeLabel, type Translate } from './analyticsPresentation';

const labels: Record<string, [string, string]> = {
  LATE_PAYMENT_OPEN: ['Thanh toán muộn chờ xử lý', 'Late payment pending'],
  PAID_WITHOUT_TICKETS: ['Đơn đã thanh toán thiếu vé', 'Paid order missing tickets'],
  TICKET_ISSUANCE_FAILED: ['Phát hành vé thất bại', 'Ticket issuance failed'],
  PAYMENT_AMOUNT_MISMATCH: ['Chênh lệch số tiền thanh toán', 'Payment amount mismatch'],
  PAYOUT_NEEDS_VERIFICATION: ['Yêu cầu rút tiền cần xác minh', 'Payout needs verification'],
  STOCK_DISCREPANCY: ['Chênh lệch kho vé', 'Ticket stock discrepancy'],
  HIGH_RISK_PENDING: ['Sự kiện rủi ro chờ duyệt', 'High-risk event awaiting review'],
  RESALE_PENDING: ['Tin bán lại chờ duyệt', 'Resale listings pending'],
  SERVICE_DOWN: ['Dịch vụ không hoạt động', 'Service down'],
  booking_code: ['Mã đơn', 'Booking code'], amount: ['Số tiền', 'Amount'], kind: ['Loại ngoại lệ', 'Exception type'],
  minutes_open: ['Số phút chờ', 'Minutes open'], expected_tickets: ['Vé dự kiến', 'Expected tickets'],
  issued_tickets: ['Vé đã phát hành', 'Issued tickets'], minutes_since_paid: ['Số phút sau thanh toán', 'Minutes since payment'],
  ticketTypeId: ['Mã loại vé', 'Ticket type ID'], eventId: ['Mã sự kiện', 'Event ID'], showtimeId: ['Mã suất diễn', 'Showtime ID'],
  initial: ['Tổng vé', 'Initial stock'], remaining: ['Số vé còn lại', 'Remaining'], held: ['Đang giữ', 'Held'], issued: ['Đã phát hành', 'Issued'],
  heldByReservations: ['Số vé trên phiếu đang giữ', 'Tickets on held reservations'], diffStockVsIssued: ['Chênh lệch kho', 'Stock variance'],
  activeHeld: ['Giữ chỗ còn hiệu lực', 'Active holds'], expiredHeld: ['Giữ chỗ đã hết hạn', 'Expired holds'],
  diffHeldVsReservations: ['Chênh lệch giữ chỗ', 'Reservation variance'], note: ['Ghi chú', 'Notes'],
  name: ['Tên', 'Name'], event_id: ['Mã sự kiện', 'Event ID'], risk_score: ['Điểm rủi ro', 'Risk score'],
  payout_id: ['Mã yêu cầu rút tiền', 'Payout ID'],
  payment_id: ['Mã thanh toán', 'Payment ID'], booking_id: ['Mã nội bộ đơn', 'Booking ID'],
  booking_status: ['Trạng thái đơn', 'Booking status'], booking_paid: ['Đã thanh toán', 'Paid'],
  payment_status: ['Trạng thái thanh toán', 'Payment status'], payment_method: ['Phương thức thanh toán', 'Payment method'],
  booking_verification: ['Đối chiếu đơn', 'Booking verification'], payment_verification: ['Đối chiếu thanh toán', 'Payment verification'],
  last_reissue_at: ['Lần yêu cầu phát hành lại gần nhất', 'Last reissue request'], reissue_attempts: ['Số lần yêu cầu phát hành lại', 'Reissue attempts'],
  error_entries: ['Dòng lỗi gần đây', 'Recent error entries'], warning_entries: ['Dòng cảnh báo gần đây', 'Recent warning entries'],
  last_log_at: ['Nhật ký gần nhất', 'Latest log'],
  hours_waiting: ['Số giờ chờ', 'Hours waiting'], reasons: ['Tín hiệu rủi ro', 'Risk signals'], port: ['Cổng', 'Port'],
};

function label(key: string, t: Translate) { return Object.hasOwn(labels, key) ? t(...labels[key]) : columnLabel(key, t); }

function evidenceValue(value: unknown, key: string, lang: AnalyticsLanguage, t: Translate) {
  if (key.endsWith('_verification')) return value === 'verified' ? t('Đã đối chiếu', 'Verified') : t('Chưa đối chiếu được', 'Unavailable');
  return Array.isArray(value) ? value.join(' · ') : formatCell(value, key, lang);
}

function alertReference(item: AttentionItem) {
  return String(item.evidence.booking_code ?? item.evidence.ticketTypeId ?? item.evidence.event_id ?? item.evidence.payout_id ?? item.evidence.name ?? item.id.split(':')[1] ?? '');
}

export function AttentionRow({ item, lang, t, disabled, onAnalyze }: {
  item: AttentionItem; lang: AnalyticsLanguage; t: Translate; disabled: boolean; onAnalyze: () => void;
}) {
  const e = item.evidence;
  const details = item.type === 'STOCK_DISCREPANCY' ? [e.name, alertReference(item), e.diffStockVsIssued == null ? null : t('Kho lệch', 'Stock variance') + ' ' + String(e.diffStockVsIssued)]
    : item.type === 'PAID_WITHOUT_TICKETS' ? [alertReference(item), typeof e.expected_tickets === 'number' && typeof e.issued_tickets === 'number'
      ? t('Thiếu', 'Missing') + ' ' + (e.expected_tickets - e.issued_tickets) + ' ' + t('vé', 'tickets') : null]
    : e.amount != null ? [alertReference(item), formatCell(e.amount, 'amount', lang)]
    : [alertReference(item), e.risk_score == null ? null : t('Điểm rủi ro', 'Risk score') + ' ' + String(e.risk_score)];
  const stamp = item.since ? timeLabel(item.since, lang) : null;
  return <li className="analytics-alert-row" data-priority={item.priority}>
    <AlertTriangle size={18} className="analytics-alert-icon" aria-label={item.priority === 'CRITICAL' ? t('Nghiêm trọng', 'Critical') : t('Cần chú ý', 'Needs attention')} role="img" />
    <div className="analytics-alert-copy">
      <strong title={item.title}>{label(item.type, t)}</strong>
      {(details.some(Boolean) || stamp) && <small title={[...details, stamp].filter(Boolean).join(' · ')}>{[...details, stamp].filter(Boolean).join(' · ')}</small>}
    </div>
    <button type="button" className="analytics-alert-button" disabled={disabled} onClick={onAnalyze}
      aria-label={t('Xử lý bằng AI', 'Analyze with AI') + ' · ' + item.title}>{t('Xử lý bằng AI', 'Analyze with AI')}</button>
  </li>;
}

export function Status({ status, t }: { status: OperationalIssue['status'] | ActionReceipt['status'] | 'checking' | 'review'; t: Translate }) {
  const copy = {
    pending_confirmation: t('Chờ xác nhận', 'Awaiting confirmation'), manual: t('Cần kiểm tra thủ công', 'Manual review required'),
    processing: t('Đang xử lý', 'Processing'), resolved: t('Đã xử lý', 'Resolved'), failed: t('Xử lý thất bại', 'Action failed'),
    checking: t('Đang phân tích', 'Analyzing'), review: t('Chờ phân tích', 'Awaiting analysis'),
  };
  return <span className="analytics-op-status" data-status={status} role="status">{copy[status]}</span>;
}

export function OperationsPanel({ selection, result, busy, blocked, processingId, error, receipts, lang, t, onAnalyze, onCheck, onCancel, onConfirm }: {
  selection: AttentionItem[]; result?: OperationsResult; busy: boolean; blocked: boolean; processingId?: string; error?: string;
  receipts: Record<string, ActionReceipt>; lang: AnalyticsLanguage; t: Translate;
  onAnalyze: () => void; onCheck: (id: string) => void; onCancel: () => void; onConfirm: (issue: OperationalIssue) => void;
}) {
  return <>
    <div className="analytics-heading analytics-result-heading">
      <h2><Sparkles size={17} />{t('AI xử lý nhanh', 'AI quick resolution')}</h2>
      <div className="analytics-actions">
        <button type="button" className={secondary} disabled={blocked} onClick={onAnalyze}><RefreshCw size={15} />{t('Phân tích lại', 'Reanalyze')}</button>
        <button type="button" className={secondary} disabled={blocked} onClick={onCancel}><X size={15} />{t('Hủy', 'Cancel')}</button>
      </div>
    </div>
    {error && <p role="alert" className="analytics-error">{error}</p>}
    {busy && <div className="analytics-operations-list" aria-busy="true">{selection.map(item => <div className="analytics-heading" key={item.id}>
      <span>{item.title}</span><Status status="checking" t={t} />
    </div>)}</div>}
    {!busy && result && <div className="analytics-operations-list">
      {!result.ai_available && <p className="analytics-note">{t('Tóm tắt AI hiện chưa khả dụng. Dữ liệu đối soát và thao tác hợp lệ vẫn được hiển thị.', 'AI summaries are currently unavailable. Verified evidence and eligible actions remain available.')}</p>}
      {result.missing_ids.length > 0 && <p className="analytics-note">{t('Một số cảnh báo đã thay đổi hoặc nguồn chưa phản hồi. Kiểm tra dữ liệu nghiệp vụ để xác nhận trạng thái.', 'Some alerts have changed or their sources are unavailable. Check the business records to confirm their status.')}</p>}
      {result.issues.map(issue => {
        const item = issue.alerts[0];
        const data = issue.analysis;
        const receipt = receipts[item.id];
        const preview = issue.preview;
        const canExecute = preview && receipt?.status !== 'processing' && receipt?.status !== 'resolved' && processingId !== item.id;
        return <article className="analytics-issue" key={item.id}>
          <div className="analytics-heading">
            <div><h3>{label(item.type, t)}</h3><p className="text-xs app-text-muted">{[alertReference(item), item.since && timeLabel(item.since, lang)].filter(Boolean).join(' · ')}</p></div>
            <Status status={processingId === item.id ? 'processing' : (receipt?.status ?? issue.status)} t={t} />
          </div>
          {data?.summary && <p>{data.summary}</p>}
          <div className="analytics-flow">
            <h4>{t('Dữ liệu liên quan', 'Related evidence')}</h4>
            {issue.alerts.map(alert => <div key={alert.id}>
              {issue.alerts.length > 1 && <p className="app-text-muted">{label(alert.type, t)}</p>}
              <dl className="analytics-evidence">{Object.entries(alert.evidence).filter(([, value]) => value != null).map(([key, value]) =>
                <div key={key}><dt>{label(key, t)}</dt><dd>{evidenceValue(value, key, lang, t)}</dd></div>
              )}</dl>
            </div>)}
          </div>
          {data && <div className="analytics-flow">
            {data.causes.length > 0 && <NarrativeList heading={t('Nguyên nhân có thể xảy ra', 'Possible causes')} values={data.causes} />}
            {data.impact && <div><h4>{t('Mức độ ảnh hưởng', 'Impact')}</h4><p>{data.impact}</p></div>}
            {data.steps.length > 0 && <NarrativeList heading={t('Phương án xử lý đề xuất', 'Proposed steps')} values={data.steps} />}
            {data.checks.length > 0 && <NarrativeList heading={t('Điều kiện cần kiểm tra', 'Checks before acting')} values={data.checks} />}
            {data.expected && <div><h4>{t('Kết quả dự kiến', 'Expected outcome')}</h4><p>{data.expected}</p></div>}
          </div>}
          {canExecute && <ActionPreviewDetails preview={preview} t={t} />}
          {receipt && receipt.status === 'resolved' && receipt.outcome?.remaining != null && <p className="analytics-note">
            {t('Tồn kho đã xác minh', 'Verified remaining stock')} <strong>{receipt.outcome.remaining}</strong>
          </p>}
          {receipt?.status === 'resolved' && receipt.outcome?.issued != null && <p className="analytics-note">
            {t('Số vé đã phát hành được xác minh', 'Verified issued tickets')} <strong>{receipt.outcome.issued}/{receipt.outcome.expected}</strong>
          </p>}
          {receipt && (receipt.status === 'manual' || receipt.status === 'failed') && <p className="analytics-note">
            {t('Kiểm tra dữ liệu tại trang đối soát trước khi thực hiện thêm thao tác.', 'Check the reconciliation records before taking further action.')}
          </p>}
          <div className="analytics-actions">
            <button type="button" className={secondary} disabled={blocked} onClick={() => onCheck(item.id)}><RefreshCw size={14} />{t('Kiểm tra lại', 'Check again')}</button>
            {issue.alerts.map(alert => <Link className={secondary} key={alert.id} to={alert.link}><ArrowUpRight size={14} />
              {issue.alerts.length === 1 ? t('Xem chi tiết nghiệp vụ', 'View business details') : label(alert.type, t)}</Link>)}
            {canExecute && <button type="button" disabled={blocked} className={primary} onClick={() => onConfirm(issue)}>
              {receipt ? t('Thực hiện lại', 'Retry action') : t('Thực hiện xử lý', 'Proceed with action')}
            </button>}
          </div>
        </article>;
      })}
    </div>}
  </>;
}

export function ActionPreviewDetails({ preview, t }: { preview: ActionPreview; t: Translate }) {
  return <div className="analytics-note">
    {preview.kind === 'stock' ? <>
      <h4>{t('Xem trước đồng bộ kho', 'Stock synchronization preview')}</h4>
      <p>{t('Số vé còn lại', 'Remaining tickets')} <strong>{preview.remaining_before} → {preview.remaining_after}</strong></p>
    </> : <>
      <h4>{t('Xem trước yêu cầu phát hành vé', 'Ticket reissue preview')}</h4>
      <p>{t('Vé đã phát hành', 'Issued tickets')} <strong>{preview.issued}/{preview.expected}</strong></p>
      <p>{t('Số vé còn thiếu', 'Missing tickets')} <strong>{preview.expected - preview.issued}</strong></p>
    </>}
  </div>;
}

function NarrativeList({ heading, values }: { heading: string; values: string[] }) {
  return <div><h4>{heading}</h4><ul className="analytics-list">{values.map((value, index) => <li key={index}>{value}</li>)}</ul></div>;
}
