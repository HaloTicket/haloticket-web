import { useState } from "react";
import { AlertTriangle, Check, ChevronDown, ChevronRight, Database, FileText, Layers, RefreshCw, Ticket } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AdminModal } from "@/components/admin/AdminModal";
import type {
  PaidWithoutTicketsItem,
  PaymentExceptionItem,
  StockDiscrepancyItem,
} from "@/services/adminReconciliationApi";
import { DASH, present, shortId } from "@/features/admin/reconciliationFilters";
import { CopyRef, ReconciliationBadge } from "./reconciliationShared";
import { useReconciliationFormatters } from "./reconciliationFormatters";

export type DetailTarget =
  | { type: "exception"; item: PaymentExceptionItem }
  | { type: "paid"; item: PaidWithoutTicketsItem }
  | { type: "stock"; item: StockDiscrepancyItem };

interface ReconciliationDetailModalProps {
  target: DetailTarget;
  isPendingRepublish?: boolean;
  onClose: () => void;
  onResolveException: (item: PaymentExceptionItem) => void;
  onRepublishPaid: (item: PaidWithoutTicketsItem) => void;
  onFixStock: (item: StockDiscrepancyItem) => void;
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4 py-1.5 border-b border-slate-100 dark:border-slate-800/70 last:border-b-0">
      <span className="text-xs font-medium app-text-muted shrink-0">{label}</span>
      <span className="text-xs font-semibold app-text-main sm:text-right break-words">{value}</span>
    </div>
  );
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border app-border app-bg-subnav/60 p-3.5 space-y-1">
      <h3 className="text-xs font-bold uppercase tracking-wider app-text-muted mb-2">{title}</h3>
      {children}
    </div>
  );
}

export function ReconciliationDetailModal({
  target,
  isPendingRepublish = false,
  onClose,
  onResolveException,
  onRepublishPaid,
  onFixStock,
}: ReconciliationDetailModalProps) {
  const { t } = useTranslation();
  const fmt = useReconciliationFormatters();
  const [techOpen, setTechOpen] = useState(false);

  if (target.type === "exception") {
    const { item } = target;
    const rawDetail = present(item.detail);
    const hasHistory = Boolean(item.resolvedAt || item.resolvedBy || item.resolutionNote);

    return (
      <AdminModal
        title={t("Chi tiết thanh toán cần xử lý")}
        subtitle={`${t("Đơn hàng")}: ${item.bookingCode || shortId(item.bookingId)}`}
        icon={<AlertTriangle className="size-5" aria-hidden="true" />}
        maxWidth="2xl"
        onClose={onClose}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <ReconciliationBadge tone={fmt.statusTone(item.status)}>{fmt.statusLabel(item.status)}</ReconciliationBadge>
            {item.status === "RESOLVED" && item.resolvedBy === "system" && (
              <ReconciliationBadge tone="slate">{t("Tự động đã xử lý")}</ReconciliationBadge>
            )}
            <ReconciliationBadge tone="blue">{fmt.kindLabel(item.kind)}</ReconciliationBadge>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <SectionCard title={t("Thông tin đơn hàng & sự kiện")}>
              <InfoRow label={t("Mã đơn hàng")} value={item.bookingCode || shortId(item.bookingId)} />
              <InfoRow label={t("ID đơn hàng")} value={item.bookingId ? <CopyRef value={item.bookingId} label={t("Sao chép ID đơn hàng")} /> : DASH} />
              <InfoRow label={t("Sự kiện")} value={present(item.eventTitle) ?? DASH} />
              <InfoRow label={t("Tạo lúc")} value={fmt.time(item.createdAt)} />
            </SectionCard>

            <SectionCard title={t("Thông tin khách hàng & thanh toán")}>
              <InfoRow label={t("Khách hàng")} value={present(item.customerName) ?? DASH} />
              <InfoRow label={t("Email")} value={present(item.customerEmail) ?? DASH} />
              <InfoRow label={t("Số điện thoại")} value={present(item.customerPhone) ?? DASH} />
              <InfoRow label={t("Phương thức")} value={present(item.paymentMethod) ?? DASH} />
              <InfoRow label={t("Cổng thanh toán")} value={present(item.provider) ?? DASH} />
              <InfoRow label={t("Số tiền")} value={<span className="font-bold text-blue-600 dark:text-blue-400 tabular-nums">{fmt.money(item.amount)}</span>} />
              <InfoRow label={t("Mã thanh toán")} value={item.paymentId ? <CopyRef value={item.paymentId} /> : t("Chưa có mã thanh toán")} />
            </SectionCard>
          </div>

          <SectionCard title={t("Nguyên nhân phát sinh sự cố")}>
            <p className="text-sm font-semibold app-text-main">{fmt.kindLabel(item.kind)}</p>
            <p className="text-xs app-text-muted leading-relaxed">{fmt.kindDescription(item.kind)}</p>
          </SectionCard>

          {rawDetail && (
            <div className="rounded-lg border app-border overflow-hidden">
              <button
                type="button"
                aria-expanded={techOpen}
                onClick={() => setTechOpen((open) => !open)}
                className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-bold app-text-main app-bg-subnav hover:bg-slate-100 dark:hover:bg-slate-800/80 cursor-pointer transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="size-3.5 text-brand-primary" aria-hidden="true" />
                  {t("Chi tiết lỗi kỹ thuật")}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold app-text-muted">
                  {techOpen ? t("Thu gọn") : t("Mở rộng")}
                  {techOpen ? <ChevronDown className="size-3.5" aria-hidden="true" /> : <ChevronRight className="size-3.5" aria-hidden="true" />}
                </span>
              </button>
              {techOpen && (
                <pre className="max-h-56 overflow-auto p-3.5 text-[11px] font-mono leading-relaxed whitespace-pre-wrap break-words app-text-main bg-slate-50 dark:bg-slate-900/70 border-t app-border">
                  {rawDetail}
                </pre>
              )}
            </div>
          )}

          {hasHistory && (
            <SectionCard title={t("Lịch sử xử lý")}>
              <InfoRow label={t("Thời gian xử lý")} value={fmt.time(item.resolvedAt)} />
              <InfoRow
                label={t("Người xử lý")}
                value={item.resolvedBy === "system" ? t("Hệ thống tự động") : (present(item.resolvedBy) ?? DASH)}
              />
              <InfoRow label={t("Ghi chú xử lý")} value={present(item.resolutionNote) ?? DASH} />
            </SectionCard>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t app-border pt-4">
            <button
              type="button"
              onClick={onClose}
              className="blog-management-control blog-management-button"
            >
              {t("Đóng")}
            </button>
            {item.status === "OPEN" && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onResolveException(item);
                }}
                className="blog-management-control blog-management-button blog-management-create"
              >
                <Check className="size-4" aria-hidden="true" />
                {t("Đánh dấu đã xử lý")}
              </button>
            )}
          </div>
        </div>
      </AdminModal>
    );
  }

  if (target.type === "paid") {
    const { item } = target;
    const missing = Math.max(0, item.expectedTickets - item.issuedTickets);

    return (
      <AdminModal
        title={t("Chi tiết đơn thiếu vé")}
        subtitle={`${t("Đơn hàng")}: ${item.bookingCode || shortId(item.bookingId)}`}
        icon={<Ticket className="size-5" aria-hidden="true" />}
        maxWidth="2xl"
        onClose={onClose}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <ReconciliationBadge tone="rose">{t("Thiếu {{count}} vé", { count: missing })}</ReconciliationBadge>
            <ReconciliationBadge tone="emerald">{t("Đã thanh toán")}</ReconciliationBadge>
            {isPendingRepublish && (
              <ReconciliationBadge tone="blue">{t("Đang phát hành lại…")}</ReconciliationBadge>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-lg border app-border app-bg-subnav/60 p-3 text-center">
              <p className="text-[11px] font-medium app-text-muted">{t("Vé dự kiến")}</p>
              <p className="mt-1 text-lg font-extrabold tabular-nums app-text-main">{fmt.formatNumber(item.expectedTickets)}</p>
            </div>
            <div className="rounded-lg border app-border app-bg-subnav/60 p-3 text-center">
              <p className="text-[11px] font-medium app-text-muted">{t("Vé đã phát hành")}</p>
              <p className="mt-1 text-lg font-extrabold tabular-nums app-text-main">{fmt.formatNumber(item.issuedTickets)}</p>
            </div>
            <div className="rounded-lg border border-rose-200 dark:border-rose-800/80 bg-rose-50/70 dark:bg-rose-950/30 p-3 text-center">
              <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">{t("Còn thiếu")}</p>
              <p className="mt-1 text-lg font-extrabold tabular-nums text-rose-600 dark:text-rose-400">{fmt.formatNumber(missing)}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <SectionCard title={t("Thông tin đơn hàng & sự kiện")}>
              <InfoRow label={t("Mã đơn hàng")} value={item.bookingCode || shortId(item.bookingId)} />
              <InfoRow label={t("ID đơn hàng")} value={<CopyRef value={item.bookingId} label={t("Sao chép ID đơn hàng")} />} />
              <InfoRow label={t("Sự kiện")} value={present(item.eventTitle) ?? DASH} />
            </SectionCard>

            <SectionCard title={t("Thông tin khách hàng & thanh toán")}>
              <InfoRow label={t("Khách hàng")} value={present(item.customerName) ?? DASH} />
              <InfoRow label={t("Email")} value={present(item.customerEmail) ?? DASH} />
              <InfoRow label={t("Số điện thoại")} value={present(item.customerPhone) ?? DASH} />
              <InfoRow label={t("Phương thức thanh toán")} value={present(item.paymentMethod) ?? DASH} />
              <InfoRow label={t("Số tiền")} value={<span className="font-bold text-blue-600 dark:text-blue-400 tabular-nums">{fmt.money(item.amount)}</span>} />
              <InfoRow label={t("Thời điểm thanh toán")} value={fmt.time(item.paidAt)} />
              <InfoRow label={t("Đã thanh toán cách đây")} value={fmt.minutesText(item.minutesSincePaid)} />
            </SectionCard>
          </div>

          <SectionCard title={t("Nguyên nhân & hướng xử lý")}>
            <p className="text-xs app-text-muted leading-relaxed">
              {t("Đơn hàng đã được xác nhận thanh toán nhưng số vé đã phát hành chưa đủ so với số vé dự kiến. Bạn có thể gửi lại yêu cầu phát hành vé; hệ thống đảm bảo không phát hành trùng các vé đã tồn tại.")}
            </p>
          </SectionCard>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t app-border pt-4">
            <button type="button" onClick={onClose} className="blog-management-control blog-management-button">
              {t("Đóng")}
            </button>
            {isPendingRepublish ? (
              <span role="status" className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 px-3 py-1.5">
                <RefreshCw aria-hidden="true" className="size-3.5 animate-spin motion-reduce:animate-none" />
                {t("Đang phát hành lại…")}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRepublishPaid(item);
                }}
                className="blog-management-control blog-management-button blog-management-create"
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                {t("Phát hành lại vé")}
              </button>
            )}
          </div>
        </div>
      </AdminModal>
    );
  }

  const { item } = target;
  const diffs = fmt.stockDifferences(item);
  const noteCodes = fmt.stockNotes(item);
  const numOrUnknown = (v?: number | null) => (typeof v === "number" ? fmt.formatNumber(v) : fmt.unknown);

  return (
    <AdminModal
      title={t("Chi tiết hạng vé lệch kho")}
      subtitle={item.name || shortId(item.ticketTypeId)}
      icon={<Layers className="size-5" aria-hidden="true" />}
      maxWidth="2xl"
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {diffs.length === 0 ? (
            <ReconciliationBadge tone="emerald">{t("Khớp")}</ReconciliationBadge>
          ) : (
            diffs.map((d) => <ReconciliationBadge key={d.text} tone={d.tone}>{d.text}</ReconciliationBadge>)
          )}
        </div>

        <SectionCard title={t("Thông tin sự kiện & hạng vé")}>
          <InfoRow label={t("Sự kiện")} value={present(item.eventTitle) ?? t("không rõ tên")} />
          <InfoRow label={t("ID sự kiện")} value={item.eventId ? <CopyRef value={item.eventId} label={t("Sao chép ID sự kiện")} /> : DASH} />
          <InfoRow label={t("Hạng vé")} value={item.name || shortId(item.ticketTypeId)} />
          <InfoRow label={t("ID hạng vé")} value={<CopyRef value={item.ticketTypeId} label={t("Sao chép ID hạng vé")} />} />
        </SectionCard>

        <SectionCard title={t("Chi tiết chênh lệch tồn kho")}>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 pt-1">
            {[
              { label: t("Phát hành"), value: typeof item.initial === "number" ? fmt.formatNumber(item.initial) : t("Chưa ghi nhận") },
              { label: t("Còn lại"), value: numOrUnknown(item.remaining) },
              { label: t("Đang giữ"), value: numOrUnknown(item.held) },
              { label: t("Vé đã phát hành"), value: numOrUnknown(item.issued) },
              { label: t("Phiếu giữ chỗ"), value: numOrUnknown(item.heldByReservations) },
            ].map((metric) => (
              <div key={metric.label} className="rounded-md border app-border app-bg-card p-2.5 text-center">
                <p className="text-[11px] app-text-muted">{metric.label}</p>
                <p className="mt-1 text-sm font-bold tabular-nums app-text-main">{metric.value}</p>
              </div>
            ))}
          </div>
        </SectionCard>

        {noteCodes.length > 0 && (
          <SectionCard title={t("Ghi chú kiểm tra")}>
            <ul className="list-disc pl-4 space-y-1 text-xs app-text-main">
              {noteCodes.map((code) => <li key={code}>{fmt.noteLabel(code)}</li>)}
            </ul>
          </SectionCard>
        )}

        <div className="rounded-lg border app-border overflow-hidden">
          <button
            type="button"
            aria-expanded={techOpen}
            onClick={() => setTechOpen((open) => !open)}
            className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-bold app-text-main app-bg-subnav hover:bg-slate-100 dark:hover:bg-slate-800/80 cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-1.5">
              <FileText className="size-3.5 text-brand-primary" aria-hidden="true" />
              {t("Chi tiết kỹ thuật")}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold app-text-muted">
              {techOpen ? t("Thu gọn") : t("Mở rộng")}
              {techOpen ? <ChevronDown className="size-3.5" aria-hidden="true" /> : <ChevronRight className="size-3.5" aria-hidden="true" />}
            </span>
          </button>
          {techOpen && (
            <div className="p-3.5 text-[11px] font-mono space-y-1 app-text-main bg-slate-50 dark:bg-slate-900/70 border-t app-border break-all">
              <p>ticketTypeId: {item.ticketTypeId}</p>
              {item.eventId && <p>eventId: {item.eventId}</p>}
              {item.showtimeId && <p>showtimeId: {item.showtimeId}</p>}
              <p>diffStockVsIssued: {item.diffStockVsIssued ?? "null"}</p>
              <p>diffHeldVsReservations: {item.diffHeldVsReservations ?? "null"}</p>
              {present(item.note) && <p>codes: {item.note}</p>}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t app-border pt-4">
          <button type="button" onClick={onClose} className="blog-management-control blog-management-button">
            {t("Đóng")}
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onFixStock(item);
            }}
            className="blog-management-control blog-management-button blog-management-create"
          >
            <Database className="size-4" aria-hidden="true" />
            {t("Đồng bộ lại kho")}
          </button>
        </div>
      </div>
    </AdminModal>
  );
}
