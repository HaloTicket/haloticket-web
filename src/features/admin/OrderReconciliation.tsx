import { useCallback, useContext, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { UNSAFE_LocationContext } from "react-router-dom";
import { AlertCircle, AlertTriangle, FileText, Layers, Ticket } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import {
  BlogExport,
  BlogFilterPanel,
  BlogFilterSearch,
  BlogFilterSelect,
  BlogRefresh,
} from "@/components/blog/management/BlogManagementTable";
import "@/components/blog/management/blogManagement.css";
import "@/features/admin/reconciliation/orderReconciliation.css";
import { adminTransferApi } from "@/services/adminTransferApi";
import {
  adminReconciliationApi,
  errorCodeOf,
  isSourceUnavailable,
  type PaidWithoutTicketsItem,
  type PaymentExceptionItem,
  type PaymentExceptionPage,
  type ReconciliationSummary,
  type StockDiscrepancyItem,
} from "@/services/adminReconciliationApi";
import {
  ALL,
  DASH,
  EMPTY_EXCEPTION_FILTERS,
  EMPTY_PAID_FILTERS,
  EMPTY_STOCK_FILTERS,
  distinctOptions,
  filterExceptions,
  filterPaid,
  filterStock,
  formatBadgeCount,
  isFiltering,
  present,
  shortId,
  sortExceptions,
  sortPaid,
  sortStock,
  summarizeExceptionDetail,
  type ExceptionFilters,
  type ExceptionSortKey,
  type PaidFilters,
  type PaidSortKey,
  type SortDirection,
  type StockFilters,
  type StockSortKey,
} from "@/features/admin/reconciliationFilters";
import { writeAdminExcel } from "@/utils/adminExcel";
import {
  EXCEPTION_KINDS,
  EXCEPTION_STATUSES,
  useReconciliationFormatters,
} from "./reconciliation/reconciliationFormatters";
import {
  ExceptionsTable,
  PaidWithoutTicketsTable,
  StockDiscrepanciesTable,
} from "./reconciliation/ReconciliationTables";
import {
  ReconciliationDetailModal,
  type DetailTarget,
} from "./reconciliation/ReconciliationDetailModal";

/** Ba tab chức năng độc lập của màn hình đối soát đơn hàng. */
type TabId = "exceptions" | "paid" | "stock";
/** Trạng thái tải một danh sách: đang tải, lỗi (kèm cờ nguồn dữ liệu không đọc được) hoặc đã có dữ liệu. */
type ListState<T> = { status: "loading" } | { status: "error"; unavailable: boolean } | { status: "ready"; data: T };

const PENDING_POLL_MS = 3000;
const PENDING_MAX_MS = 60000;
const DEFAULT_PAGE_SIZE = 10;

/**
 * Tải một danh sách có `AbortController`; `reload()` tải lại có hiệu ứng đang tải, `refresh()` tải lại ngầm.
 * Lỗi được giữ lại thay vì hiện như danh sách rỗng.
 */
function useReconciliationList<T>(load: (signal: AbortSignal) => Promise<T>, deps: unknown[]) {
  const [nonce, setNonce] = useState(0);
  const [silentNonce, setSilentNonce] = useState(0);
  const key = JSON.stringify([...deps, nonce]);
  const [outcome, setOutcome] = useState<{ key: string; state: ListState<T> } | null>(null);
  const loadRef = useRef(load);
  useEffect(() => { loadRef.current = load; });

  useEffect(() => {
    const controller = new AbortController();
    loadRef.current(controller.signal)
      .then((data) => { if (!controller.signal.aborted) setOutcome({ key, state: { status: "ready", data } }); })
      .catch((error) => { if (!controller.signal.aborted) setOutcome({ key, state: { status: "error", unavailable: isSourceUnavailable(error) } }); });
    return () => controller.abort();
  }, [key, silentNonce]);

  const state: ListState<T> = outcome && outcome.key === key ? outcome.state : { status: "loading" };
  return {
    state,
    reload: useCallback(() => setNonce((n) => n + 1), []),
    refresh: useCallback(() => setSilentNonce((n) => n + 1), []),
  };
}

function toggleSort<K extends string>(
  current: { key: K; direction: SortDirection } | null,
  key: K,
): { key: K; direction: SortDirection } {
  if (current && current.key === key) {
    return { key, direction: current.direction === "asc" ? "desc" : "asc" };
  }
  return { key, direction: "asc" };
}

function TransferPaymentEvidence({ issueId }: { issueId: string }) {
  const { i18n } = useTranslation();
  const vietnamese = !(i18n.resolvedLanguage ?? i18n.language ?? "vi").startsWith("en");
  const label = (vi: string, en: string) => vietnamese ? vi : en;
  const evidence = useReconciliationList(
    (signal) => adminTransferApi.detail("issues", issueId, signal), [issueId],
  );
  const issue = evidence.state.status === "ready" ? evidence.state.data : null;
  return (
    <section className="blog-management-panel space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{label("Đối soát thanh toán bán lại vé", "Ticket resale payment reconciliation")}</h2>
        <BlogRefresh onRefresh={evidence.reload} loading={evidence.state.status === "loading"} />
      </div>
      {evidence.state.status === "loading" && <p role="status" className="app-text-muted">{label("Đang tải giao dịch…", "Loading transaction…")}</p>}
      {(evidence.state.status === "error" || issue && !issue.paymentId) && (
        <p role="alert" className="app-text-muted">{label("Không tải được bản ghi thanh toán liên kết.", "The linked payment record could not be loaded.")}</p>
      )}
      {issue?.paymentId && (
        <>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            {[
              [label("Sự kiện", "Event"), issue.eventTitle],
              [label("Mã giao dịch bán lại", "Resale transaction ID"), issue.referenceId],
              [label("Mã thanh toán", "Payment ID"), issue.paymentId],
              [label("Trạng thái xử lý", "Resolution status"),
                issue.status === "RESOLVED" ? label("Đã xử lý", "Resolved") : label("Chờ đối soát", "Awaiting reconciliation")],
              [label("Trạng thái thanh toán", "Payment status"),
                issue.paymentStatus === "REFUNDED" ? label("Đã hoàn tiền", "Refunded")
                  : issue.paymentStatus === "SUCCESS" ? label("Đã thanh toán", "Paid") : null],
            ].map(([title, value]) => (
              <div className="min-w-0" key={title}>
                <dt className="app-text-muted">{title}</dt>
                <dd className="break-all font-medium">{value || "—"}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm app-text-muted">
            {label("Giao dịch bán lại chuyển quyền trên vé đã phát hành. Quy trình phát hành lại vé của đơn gốc không áp dụng.",
              "Resale changes ownership of an issued ticket. The original-order ticket issuance workflow does not apply.")}
          </p>
        </>
      )}
    </section>
  );
}

/** Trang đối soát đơn hàng cho quản trị viên theo design system Quản lý bài viết. */
export default function OrderReconciliation() {
  const { t } = useTranslation();
  const fmt = useReconciliationFormatters();
  const locationContext = useContext(UNSAFE_LocationContext);
  const rawSearch = locationContext?.location?.search ?? (typeof window !== "undefined" ? window.location.search : "");
  const initialSearchParams = useMemo(() => new URLSearchParams(rawSearch), [rawSearch]);
  const initialTabParam = initialSearchParams.get("tab");
  const initialQueryParam = initialSearchParams.get("q") ?? "";
  const transferIssue = initialSearchParams.get("transferIssue");
  const initialTab: TabId =
    initialTabParam === "paid" || initialTabParam === "stock" || initialTabParam === "exceptions"
      ? initialTabParam
      : "exceptions";

  const [tab, setTab] = useState<TabId>(initialTab);

  // Trạng thái bộ lọc & phân trang độc lập cho từng tab
  const [exStatus, setExStatus] = useState<string>(ALL);
  const [exFilters, setExFilters] = useState<ExceptionFilters>(() => ({
    ...EMPTY_EXCEPTION_FILTERS,
    q: initialTab === "exceptions" ? initialQueryParam : "",
  }));
  const [exPage, setExPage] = useState(0);
  const [exSize, setExSize] = useState(DEFAULT_PAGE_SIZE);
  const [exSort, setExSort] = useState<{ key: ExceptionSortKey; direction: SortDirection } | null>(null);
  const [exResetTick, setExResetTick] = useState(0);

  const [paidFilters, setPaidFilters] = useState<PaidFilters>(() => ({
    ...EMPTY_PAID_FILTERS,
    q: initialTab === "paid" ? initialQueryParam : "",
  }));
  const [paidPage, setPaidPage] = useState(0);
  const [paidSize, setPaidSize] = useState(DEFAULT_PAGE_SIZE);
  const [paidSort, setPaidSort] = useState<{ key: PaidSortKey; direction: SortDirection } | null>(null);
  const [paidResetTick, setPaidResetTick] = useState(0);

  const [stockFilters, setStockFilters] = useState<StockFilters>(EMPTY_STOCK_FILTERS);
  const [stockPage, setStockPage] = useState(0);
  const [stockSize, setStockSize] = useState(DEFAULT_PAGE_SIZE);
  const [stockSort, setStockSort] = useState<{ key: StockSortKey; direction: SortDirection } | null>(null);
  const [stockResetTick, setStockResetTick] = useState(0);

  // Cấu hình độ rộng cột riêng cho từng bảng, giữ lại khi chuyển qua lại giữa các tab
  const [colWidths, setColWidths] = useState<Record<TabId, number[] | null>>({
    exceptions: null,
    paid: null,
    stock: null,
  });

  // Trạng thái modal chi tiết và các thao tác nghiệp vụ
  const [detailTarget, setDetailTarget] = useState<DetailTarget | null>(null);
  const [resolving, setResolving] = useState<PaymentExceptionItem | null>(null);
  const [note, setNote] = useState("");
  const [refunded, setRefunded] = useState(false);
  const [noteError, setNoteError] = useState(false);
  const [saving, setSaving] = useState(false);

  const [republishing, setRepublishing] = useState<PaidWithoutTicketsItem | null>(null);
  const [republishBusy, setRepublishBusy] = useState(false);
  const [pending, setPending] = useState<Record<string, number>>({});

  const [fixing, setFixing] = useState<StockDiscrepancyItem | null>(null);
  const [fixBusy, setFixBusy] = useState(false);

  const [exporting, setExporting] = useState(false);

  // Gọi API thật từ backend — giữ nguyên toàn bộ nghiệp vụ hiện tại
  const summary = useReconciliationList<ReconciliationSummary>(
    (signal) => adminReconciliationApi.getSummary(signal),
    [],
  );
  const exceptions = useReconciliationList<PaymentExceptionPage>(
    (signal) => adminReconciliationApi.getExceptions(
      { status: exStatus === ALL ? undefined : exStatus, page: exPage, size: exSize },
      signal,
    ),
    [exStatus, exPage, exSize],
  );
  const paid = useReconciliationList(
    (signal) => adminReconciliationApi.getPaidWithoutTickets(signal),
    [],
  );
  const stock = useReconciliationList(
    (signal) => adminReconciliationApi.getStockDiscrepancies(signal),
    [],
  );

  /** Lấy số liệu từ API tóm tắt; trả về `undefined` khi chưa tải xong hoặc `null` khi nguồn không đọc được. */
  const summaryValue = (key: keyof ReconciliationSummary): number | null | undefined =>
    summary.state.status === "ready" ? summary.state.data[key] : undefined;

  const summaryText = (key: keyof ReconciliationSummary): string => {
    if (summary.state.status === "loading") return "…";
    const value = summaryValue(key);
    return typeof value === "number" ? fmt.formatNumber(value) : fmt.unknown;
  };

  /** Mở hộp thoại đánh dấu đã xử lý một ngoại lệ. */
  const openResolve = (item: PaymentExceptionItem) => {
    setResolving(item);
    setNote("");
    setRefunded(false);
    setNoteError(false);
  };
  const closeResolve = () => { if (!saving) setResolving(null); };

  const confirmResolve = async () => {
    if (!resolving || saving) return;
    if (!note.trim()) { setNoteError(true); return; }
    setSaving(true);
    try {
      await adminReconciliationApi.resolveException(resolving.id, { note: note.trim(), refundedManually: refunded });
      toast.success(t("Đã đánh dấu đã xử lý"));
      setResolving(null);
      exceptions.reload();
      summary.reload();
    } catch {
      toast.error(t("Không thể xử lý mục này. Vui lòng thử lại."));
    } finally {
      setSaving(false);
    }
  };

  // Thăm dò ngầm mỗi 3 giây (tối đa 60 giây) khi có đơn đang phát hành lại vé
  const hasPending = Object.keys(pending).length > 0;
  const refreshPaid = paid.refresh;
  const refreshExceptions = exceptions.refresh;
  const refreshSummary = summary.refresh;

  useEffect(() => {
    if (!hasPending) return undefined;
    const id = setInterval(() => {
      refreshPaid();
      setPending((current) => {
        const now = Date.now();
        const next = Object.fromEntries(Object.entries(current).filter(([, since]) => now - since < PENDING_MAX_MS));
        return Object.keys(next).length === Object.keys(current).length ? current : next;
      });
    }, PENDING_POLL_MS);
    return () => clearInterval(id);
  }, [hasPending, refreshPaid]);

  const paidData = paid.state.status === "ready" ? paid.state.data : null;
  const stockData = stock.state.status === "ready" ? stock.state.data : null;
  const exData = exceptions.state.status === "ready" ? exceptions.state.data : null;

  useEffect(() => {
    if (!paidData) return;
    const stillThere = new Set(paidData.items.map((i) => i.bookingId));
    const done = Object.keys(pending).filter((id) => !stillThere.has(id));
    if (done.length === 0) return;
    queueMicrotask(() => {
      setPending((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !done.includes(id))));
      toast.success(t("Đã phát hành lại vé thành công."));
      refreshExceptions();
      refreshSummary();
    });
  }, [paidData, pending, refreshExceptions, refreshSummary, t]);

  const confirmRepublish = async () => {
    if (!republishing || republishBusy) return;
    setRepublishBusy(true);
    try {
      const bookingId = republishing.bookingId;
      await adminReconciliationApi.republishConfirmed(bookingId);
      toast.success(t("Đã gửi yêu cầu phát hành lại vé. Vé sẽ xuất hiện sau ít phút nếu không còn lỗi."));
      setPending((current) => ({ ...current, [bookingId]: Date.now() }));
      setRepublishing(null);
      paid.refresh();
    } catch {
      toast.error(t("Không thể phát hành lại vé. Vui lòng thử lại."));
    } finally {
      setRepublishBusy(false);
    }
  };

  const confirmFix = async () => {
    if (!fixing || fixBusy) return;
    setFixBusy(true);
    try {
      await adminReconciliationApi.fixStock(fixing.ticketTypeId);
      toast.success(t("Đã đồng bộ lại kho của hạng vé này."));
      setFixing(null);
      stock.reload();
      summary.reload();
    } catch (error) {
      toast.error(
        errorCodeOf(error) === "INITIAL_QUANTITY_UNKNOWN"
          ? t("Chưa biết số lượng phát hành ban đầu của hạng vé này, không thể tự đồng bộ. Hãy cập nhật số phát hành ở trang quản lý sự kiện.")
          : t("Không thể đồng bộ lại kho. Vui lòng thử lại."),
      );
    } finally {
      setFixBusy(false);
    }
  };

  // Dữ liệu đã lọc và sắp xếp của từng tab
  const exClientFiltering = isFiltering({ ...exFilters });
  const exFilteredRows = useMemo(
    () => sortExceptions(filterExceptions(exData?.items ?? [], exFilters), exSort),
    [exData?.items, exFilters, exSort],
  );
  const exDisplayTotal = exData ? (exClientFiltering ? exFilteredRows.length : exData.total) : 0;

  const paidFilteredAll = useMemo(
    () => sortPaid(filterPaid(paidData?.items ?? [], paidFilters), paidSort),
    [paidData?.items, paidFilters, paidSort],
  );
  const paidSafePage = Math.min(paidPage, Math.max(0, Math.ceil(paidFilteredAll.length / paidSize) - 1));
  const paidPageRows = useMemo(
    () => paidFilteredAll.slice(paidSafePage * paidSize, (paidSafePage + 1) * paidSize),
    [paidFilteredAll, paidSafePage, paidSize],
  );

  const stockFilteredAll = useMemo(
    () => sortStock(filterStock(stockData?.items ?? [], stockFilters), stockSort),
    [stockData?.items, stockFilters, stockSort],
  );
  const stockSafePage = Math.min(stockPage, Math.max(0, Math.ceil(stockFilteredAll.length / stockSize) - 1));
  const stockPageRows = useMemo(
    () => stockFilteredAll.slice(stockSafePage * stockSize, (stockSafePage + 1) * stockSize),
    [stockFilteredAll, stockSafePage, stockSize],
  );

  // Tùy chọn động cho dropdown bộ lọc từ dữ liệu thật
  const providerOptions = useMemo(
    () => distinctOptions(exData?.items ?? [], (i) => ({ value: present(i.provider), label: present(i.provider) })),
    [exData?.items],
  );
  const paidMethodOptions = useMemo(
    () => distinctOptions(paidData?.items ?? [], (i) => ({ value: present(i.paymentMethod), label: present(i.paymentMethod) })),
    [paidData?.items],
  );
  const stockEventOptions = useMemo(
    () => distinctOptions(stockData?.items ?? [], (i) => ({ value: i.eventId, label: present(i.eventTitle) ?? shortId(i.eventId) })),
    [stockData?.items],
  );

  /** Làm mới dữ liệu tab hiện tại + số liệu tổng quan & badge, giữ nguyên bộ lọc đang áp dụng. */
  const refreshActiveTab = () => {
    summary.reload();
    if (tab === "exceptions") exceptions.reload();
    else if (tab === "paid") paid.reload();
    else stock.reload();
  };

  /** Xuất toàn bộ dữ liệu phù hợp bộ lọc của tab hiện tại ra file Excel tiếng Việt. */
  const exportActiveTab = async () => {
    setExporting(true);
    try {
      if (tab === "exceptions") {
        const allItems: PaymentExceptionItem[] = [];
        const batchSize = 100;
        let fetchPage = 0;
        for (;;) {
          const batch = await adminReconciliationApi.getExceptions({
            status: exStatus === ALL ? undefined : exStatus,
            page: fetchPage++,
            size: batchSize,
          });
          allItems.push(...batch.items);
          if (batch.items.length < batchSize || allItems.length >= batch.total) break;
        }
        const matched = sortExceptions(filterExceptions(allItems, exFilters), exSort);
        const rows: (string | number)[][] = [[
          t("STT"),
          t("Đơn hàng"),
          t("Sự kiện"),
          t("Khách hàng"),
          t("Email"),
          t("Thanh toán"),
          t("Loại sự cố"),
          t("Số tiền"),
          t("Cổng thanh toán"),
          t("Trạng thái"),
          t("Chi tiết"),
          t("Tạo lúc"),
        ]];
        matched.forEach((item, index) => {
          rows.push([
            index + 1,
            item.bookingCode || shortId(item.bookingId),
            present(item.eventTitle) ?? DASH,
            present(item.customerName) ?? DASH,
            present(item.customerEmail) ?? DASH,
            present(item.paymentMethod) ?? DASH,
            fmt.kindLabel(item.kind),
            typeof item.amount === "number" ? fmt.money(item.amount) : DASH,
            present(item.provider) ?? DASH,
            fmt.statusLabel(item.status),
            summarizeExceptionDetail(item.detail).summary ?? DASH,
            fmt.time(item.createdAt),
          ]);
        });
        await writeAdminExcel(rows, "CanXuLy", "HaloTicket-DoiSoat-CanXuLy.xlsx");
      } else if (tab === "paid") {
        const rows: (string | number)[][] = [[
          t("STT"),
          t("Đơn hàng"),
          t("Sự kiện"),
          t("Khách hàng"),
          t("Email"),
          t("Phương thức thanh toán"),
          t("Số tiền"),
          t("Vé dự kiến"),
          t("Vé đã phát hành"),
          t("Còn thiếu"),
          t("Đã thanh toán cách đây"),
        ]];
        paidFilteredAll.forEach((item, index) => {
          const missing = Math.max(0, item.expectedTickets - item.issuedTickets);
          rows.push([
            index + 1,
            item.bookingCode || shortId(item.bookingId),
            present(item.eventTitle) ?? DASH,
            present(item.customerName) ?? DASH,
            present(item.customerEmail) ?? DASH,
            present(item.paymentMethod) ?? DASH,
            typeof item.amount === "number" ? fmt.money(item.amount) : DASH,
            item.expectedTickets,
            item.issuedTickets,
            missing,
            fmt.minutesText(item.minutesSincePaid),
          ]);
        });
        await writeAdminExcel(rows, "DonThieuVe", "HaloTicket-DoiSoat-DonThieuVe.xlsx");
      } else {
        const rows: (string | number)[][] = [[
          t("STT"),
          t("Sự kiện"),
          t("Hạng vé"),
          t("Phát hành"),
          t("Còn lại"),
          t("Đang giữ"),
          t("Vé đã phát hành"),
          t("Phiếu giữ chỗ"),
          t("Chênh lệch"),
          t("Ghi chú"),
        ]];
        stockFilteredAll.forEach((item, index) => {
          const diffs = fmt.stockDifferences(item).map((d) => d.text).join("; ") || t("Khớp");
          const notesText = fmt.stockNotes(item).map((c) => fmt.noteLabel(c)).join("; ") || "-";
          rows.push([
            index + 1,
            present(item.eventTitle) ?? t("không rõ tên"),
            item.name || shortId(item.ticketTypeId),
            typeof item.initial === "number" ? item.initial : t("Chưa ghi nhận"),
            typeof item.remaining === "number" ? item.remaining : fmt.unknown,
            typeof item.held === "number" ? item.held : fmt.unknown,
            typeof item.issued === "number" ? item.issued : fmt.unknown,
            typeof item.heldByReservations === "number" ? item.heldByReservations : fmt.unknown,
            diffs,
            notesText,
          ]);
        });
        await writeAdminExcel(rows, "LechKho", "HaloTicket-DoiSoat-LechKho.xlsx");
      }
    } catch {
      toast.error(t("Không thể xuất file Excel. Vui lòng thử lại."));
    } finally {
      setExporting(false);
    }
  };

  const statCards: {
    key: keyof ReconciliationSummary;
    tabId: TabId;
    label: string;
    icon: typeof AlertTriangle;
    valueClass: string;
    iconWrapClass: string;
  }[] = [
    {
      key: "openExceptions",
      tabId: "exceptions",
      label: t("Thanh toán cần xử lý"),
      icon: AlertTriangle,
      valueClass: "text-amber-600 dark:text-amber-400",
      iconWrapClass: "bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border-amber-200/80 dark:border-amber-800/70",
    },
    {
      key: "paidWithoutTickets",
      tabId: "paid",
      label: t("Đơn đã thanh toán nhưng thiếu vé"),
      icon: Ticket,
      valueClass: "text-rose-600 dark:text-rose-400",
      iconWrapClass: "bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border-rose-200/80 dark:border-rose-800/70",
    },
    {
      key: "stockDiscrepancies",
      tabId: "stock",
      label: t("Hạng vé lệch kho"),
      icon: Layers,
      valueClass: "text-blue-600 dark:text-blue-400",
      iconWrapClass: "bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border-blue-200/80 dark:border-blue-800/70",
    },
  ];

  const tabs: { id: TabId; label: string; icon: typeof AlertCircle; count: number | null | undefined }[] = [
    { id: "exceptions", label: t("Cần xử lý"), icon: AlertCircle, count: summaryValue("openExceptions") },
    { id: "paid", label: t("Đơn thiếu vé"), icon: Ticket, count: summaryValue("paidWithoutTickets") },
    { id: "stock", label: t("Lệch kho"), icon: Layers, count: summaryValue("stockDiscrepancies") },
  ];

  const onTabKey = (event: ReactKeyboardEvent, index: number) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    setTab(tabs[(index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length].id);
  };

  const activeState = tab === "exceptions" ? exceptions.state : tab === "paid" ? paid.state : stock.state;
  const activeError = activeState.status === "error"
    ? (activeState.unavailable
      ? t("Không đọc được một nguồn dữ liệu đối soát. Dữ liệu có thể chưa đầy đủ, hãy thử lại.")
      : t("Không thể tải dữ liệu đối soát"))
    : null;

  const activeHeaderTitle =
    tab === "exceptions"
      ? `${t("Danh sách cần xử lý")} (${fmt.formatNumber(exDisplayTotal)})`
      : tab === "paid"
        ? `${t("Danh sách đơn thiếu vé")} (${fmt.formatNumber(paidFilteredAll.length)})`
        : `${t("Danh sách hạng vé lệch kho")} (${fmt.formatNumber(stockFilteredAll.length)})`;

  const ActiveHeaderIcon = tab === "exceptions" ? FileText : tab === "paid" ? Ticket : Layers;
  const activeCount = tab === "exceptions" ? exDisplayTotal : tab === "paid" ? paidFilteredAll.length : stockFilteredAll.length;

  return (
    <section className="blog-management-workspace min-w-0 space-y-3">
      {/* 1 & 2. Breadcrumb + Tiêu đề và mô tả trang (ngoài card, đồng bộ Quản lý bài viết) */}
      <div className="space-y-2.5">
        <nav aria-label={t("Đường dẫn trang")} className="flex flex-wrap items-center gap-2.5 text-xs font-semibold">
          <span className="text-brand-primary">{t("Tài chính & Rút tiền")}</span>
          <span aria-hidden="true" className="app-text-muted">/</span>
          <span>{t("Đối soát đơn hàng")}</span>
        </nav>
        <div className="space-y-0.5">
          <h1 className="blog-management-page-title">{t("Đối soát đơn hàng")}</h1>
          <p className="text-sm app-text-muted">
            {t("Theo dõi thanh toán cần xử lý, đơn đã thanh toán nhưng thiếu vé và hạng vé có số lượng tồn kho chênh lệch.")}
          </p>
        </div>
      </div>

      {transferIssue?.startsWith("OWNERSHIP_TRANSFER_FAILED:") && <TransferPaymentEvidence issueId={transferIssue} />}

      {/* 3. Ba thẻ thống kê tổng quan — nhấn vào thẻ để chuyển đến tab tương ứng */}
      <section aria-label={t("Tóm tắt đối soát")} aria-live="polite" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {statCards.map((card) => {
          const Icon = card.icon;
          const active = tab === card.tabId;
          return (
            <button
              key={card.key}
              type="button"
              data-testid={`summary-${card.key}`}
              data-active={active ? "true" : undefined}
              aria-pressed={active}
              onClick={() => setTab(card.tabId)}
              className="blog-management-panel reconciliation-stat-card"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-semibold app-text-muted truncate">{card.label}</p>
                <p className={`text-2xl font-extrabold tracking-tight tabular-nums ${card.valueClass}`}>
                  {summaryText(card.key)}
                </p>
              </div>
              <span className={`grid size-10 shrink-0 place-items-center rounded-lg border ${card.iconWrapClass}`}>
                <Icon className="size-5" aria-hidden="true" />
              </span>
            </button>
          );
        })}
        {summary.state.status === "error" && (
          <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400 sm:col-span-3">
            {t("Không tải được tóm tắt.")}{" "}
            <button type="button" className="underline text-brand-primary cursor-pointer" onClick={summary.reload}>
              {t("Thử lại")}
            </button>
          </p>
        )}
      </section>

      {/* 4. Thanh tab chức năng ngang đồng bộ Quản lý bài viết + badge đỏ chữ trắng */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b app-border">
        <div role="tablist" aria-label={t("Nhóm đối soát")} className="flex min-w-0 max-w-full flex-wrap">
          {tabs.map((item, index) => {
            const Icon = item.icon;
            const active = tab === item.id;
            const badgeText = formatBadgeCount(item.count);
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                data-blog-page-tab=""
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onClick={() => setTab(item.id)}
                onKeyDown={(event) => onTabKey(event, index)}
                className="cursor-pointer"
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
                {badgeText && (
                  <span className="reconciliation-tab-badge" data-testid={`tab-badge-${item.id}`}>
                    {badgeText}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Khối bộ lọc tương ứng với tab đang chọn */}
      <div key={tab} className="admin-tab-panel-transition space-y-3">
      {tab === "exceptions" && (
        <BlogFilterPanel
          key={`filter-ex-${exResetTick}`}
          dateLabel={t("Ngày tạo")}
          initialAdvanced={{
            provider: exFilters.provider ?? ALL,
            minAmount: exFilters.minAmount ?? "",
            maxAmount: exFilters.maxAmount ?? "",
            fromDate: exFilters.fromDate ?? "",
            toDate: exFilters.toDate ?? "",
          }}
          advancedFilters={{
            provider: (
              <BlogFilterSelect
                label={t("Cổng thanh toán")}
                aria-label={t("Lọc theo cổng thanh toán")}
                name="provider"
                defaultValue={exFilters.provider ?? ALL}
              >
                <option value={ALL}>{t("Tất cả")}</option>
                {providerOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </BlogFilterSelect>
            ),
            minAmount: (
              <label className="reconciliation-filter-amount">
                <span>{t("Số tiền từ (VND)")}</span>
                <input
                  type="number"
                  min={0}
                  name="minAmount"
                  defaultValue={exFilters.minAmount ?? ""}
                  placeholder="0"
                  className="blog-management-control"
                />
              </label>
            ),
            maxAmount: (
              <label className="reconciliation-filter-amount">
                <span>{t("Số tiền đến (VND)")}</span>
                <input
                  type="number"
                  min={0}
                  name="maxAmount"
                  defaultValue={exFilters.maxAmount ?? ""}
                  placeholder="10.000.000"
                  className="blog-management-control"
                />
              </label>
            ),
          }}
          onApply={(formData) => {
            const nextStatus = String(formData.get("status") ?? ALL) || ALL;
            const nextKind = String(formData.get("kind") ?? ALL) || ALL;
            const nextQ = String(formData.get("keyword") ?? "");
            const nextProvider = String(formData.get("provider") ?? ALL) || ALL;
            const nextMin = String(formData.get("minAmount") ?? "");
            const nextMax = String(formData.get("maxAmount") ?? "");
            const nextFrom = String(formData.get("fromDate") ?? "");
            const nextTo = String(formData.get("toDate") ?? "");
            setExStatus(nextStatus);
            setExFilters({
              kind: nextKind,
              q: nextQ,
              provider: nextProvider,
              minAmount: nextMin,
              maxAmount: nextMax,
              fromDate: nextFrom,
              toDate: nextTo,
            });
            setExPage(0);
          }}
          onClear={() => {
            setExStatus(ALL);
            setExFilters(EMPTY_EXCEPTION_FILTERS);
            setExPage(0);
            setExResetTick((n) => n + 1);
          }}
        >
          <BlogFilterSearch
            label={t("Tìm theo mã đơn, khách hàng, sự kiện...")}
            defaultValue={exFilters.q}
          />
          <BlogFilterSelect
            label={t("Loại sự cố")}
            aria-label={t("Lọc theo loại sự cố")}
            name="kind"
            defaultValue={exFilters.kind}
          >
            <option value={ALL}>{t("Tất cả")}</option>
            {EXCEPTION_KINDS.map((k) => (
              <option key={k} value={k}>{fmt.kindLabel(k)}</option>
            ))}
          </BlogFilterSelect>
          <BlogFilterSelect
            label={t("Trạng thái")}
            aria-label={t("Lọc theo trạng thái")}
            name="status"
            defaultValue={exStatus}
          >
            <option value={ALL}>{t("Tất cả")}</option>
            {EXCEPTION_STATUSES.map((s) => (
              <option key={s} value={s}>{fmt.statusLabel(s)}</option>
            ))}
          </BlogFilterSelect>
        </BlogFilterPanel>
      )}

      {tab === "paid" && (
        <BlogFilterPanel
          key={`filter-paid-${paidResetTick}`}
          dateLabel={t("Thời gian thanh toán")}
          initialAdvanced={{
            minAmount: paidFilters.minAmount ?? "",
            maxAmount: paidFilters.maxAmount ?? "",
            fromDate: paidFilters.fromDate ?? "",
            toDate: paidFilters.toDate ?? "",
          }}
          advancedFilters={{
            minAmount: (
              <label className="reconciliation-filter-amount">
                <span>{t("Số tiền từ (VND)")}</span>
                <input
                  type="number"
                  min={0}
                  name="minAmount"
                  defaultValue={paidFilters.minAmount ?? ""}
                  placeholder="0"
                  className="blog-management-control"
                />
              </label>
            ),
            maxAmount: (
              <label className="reconciliation-filter-amount">
                <span>{t("Số tiền đến (VND)")}</span>
                <input
                  type="number"
                  min={0}
                  name="maxAmount"
                  defaultValue={paidFilters.maxAmount ?? ""}
                  placeholder="10.000.000"
                  className="blog-management-control"
                />
              </label>
            ),
          }}
          onApply={(formData) => {
            setPaidFilters({
              q: String(formData.get("keyword") ?? ""),
              method: String(formData.get("method") ?? ALL) || ALL,
              age: String(formData.get("age") ?? ALL) || ALL,
              minAmount: String(formData.get("minAmount") ?? ""),
              maxAmount: String(formData.get("maxAmount") ?? ""),
              fromDate: String(formData.get("fromDate") ?? ""),
              toDate: String(formData.get("toDate") ?? ""),
            });
            setPaidPage(0);
          }}
          onClear={() => {
            setPaidFilters(EMPTY_PAID_FILTERS);
            setPaidPage(0);
            setPaidResetTick((n) => n + 1);
          }}
        >
          <BlogFilterSearch
            label={t("Tìm theo mã đơn, khách hàng, sự kiện...")}
            defaultValue={paidFilters.q}
          />
          <BlogFilterSelect
            label={t("Phương thức thanh toán")}
            aria-label={t("Lọc theo phương thức thanh toán")}
            name="method"
            defaultValue={paidFilters.method}
          >
            <option value={ALL}>{t("Tất cả")}</option>
            {paidMethodOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </BlogFilterSelect>
          <BlogFilterSelect
            label={t("Đã thanh toán cách đây")}
            aria-label={t("Lọc theo thời gian đã thanh toán")}
            name="age"
            defaultValue={paidFilters.age}
          >
            <option value={ALL}>{t("Tất cả")}</option>
            <option value="recent">{t("Dưới 30 phút")}</option>
            <option value="waiting">{t("30 phút đến 2 giờ")}</option>
            <option value="stale">{t("Trên 2 giờ")}</option>
          </BlogFilterSelect>
        </BlogFilterPanel>
      )}

      {tab === "stock" && (
        <BlogFilterPanel
          key={`filter-stock-${stockResetTick}`}
          onApply={(formData) => {
            setStockFilters({
              q: String(formData.get("keyword") ?? ""),
              event: String(formData.get("event") ?? ALL) || ALL,
              issue: String(formData.get("issue") ?? ALL) || ALL,
            });
            setStockPage(0);
          }}
          onClear={() => {
            setStockFilters(EMPTY_STOCK_FILTERS);
            setStockPage(0);
            setStockResetTick((n) => n + 1);
          }}
        >
          <BlogFilterSearch
            label={t("Tìm theo sự kiện, hạng vé...")}
            defaultValue={stockFilters.q}
          />
          <BlogFilterSelect
            label={t("Sự kiện")}
            aria-label={t("Lọc theo sự kiện")}
            name="event"
            defaultValue={stockFilters.event}
          >
            <option value={ALL}>{t("Tất cả")}</option>
            {stockEventOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </BlogFilterSelect>
          <BlogFilterSelect
            label={t("Loại lệch")}
            aria-label={t("Lọc theo loại lệch kho")}
            name="issue"
            defaultValue={stockFilters.issue}
          >
            <option value={ALL}>{t("Tất cả")}</option>
            <option value="unrecorded">{t("Chưa ghi số phát hành")}</option>
            <option value="notDeducted">{t("Kho chưa trừ vé đã phát hành")}</option>
            <option value="overDeducted">{t("Kho trừ nhiều hơn vé phát hành")}</option>
            <option value="held">{t("Lệch số đang giữ")}</option>
          </BlogFilterSelect>
        </BlogFilterPanel>
      )}

      {/* 6 & 7. Khối bảng dữ liệu + phân trang rút gọn */}
      <section className="blog-management-panel space-y-2.5 p-3" aria-live="polite" aria-busy={activeState.status === "loading"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight sm:text-lg">
            <ActiveHeaderIcon className="size-5 text-brand-primary shrink-0" aria-hidden="true" />
            <span>{activeHeaderTitle}</span>
          </h2>
          <div className="flex flex-wrap gap-2">
            <BlogRefresh loading={activeState.status === "loading"} onRefresh={refreshActiveTab} />
            <BlogExport
              loading={exporting}
              disabled={activeState.status === "loading" || activeCount === 0 || Boolean(activeError)}
              onExport={() => void exportActiveTab()}
            />
          </div>
        </div>

        {tab === "exceptions" && (
          <ExceptionsTable
            items={exFilteredRows}
            sort={exSort}
            onSort={(key) => setExSort((current) => toggleSort(current, key))}
            onView={(item) => setDetailTarget({ type: "exception", item })}
            loading={exceptions.state.status === "loading"}
            error={activeError}
            emptyMessage={exClientFiltering || exStatus !== ALL ? t("Không có mục nào khớp bộ lọc") : t("Không có mục nào cần xử lý")}
            onRetry={exceptions.reload}
            page={exPage}
            size={exSize}
            total={exDisplayTotal}
            onPage={(nextPage) => setExPage(nextPage)}
            onSize={(nextSize) => { setExSize(nextSize); setExPage(0); }}
            initialWidths={colWidths.exceptions}
            onWidthsChange={(widths) => setColWidths((prev) => ({ ...prev, exceptions: widths }))}
          />
        )}

        {tab === "paid" && (
          <PaidWithoutTicketsTable
            items={paidPageRows}
            pending={pending}
            sort={paidSort}
            onSort={(key) => setPaidSort((current) => toggleSort(current, key))}
            onView={(item) => setDetailTarget({ type: "paid", item })}
            onRepublish={(item) => setRepublishing(item)}
            loading={paid.state.status === "loading"}
            error={activeError}
            emptyMessage={isFiltering({ ...paidFilters }) ? t("Không có mục nào khớp bộ lọc") : t("Không có mục nào cần xử lý")}
            onRetry={paid.reload}
            page={paidSafePage}
            size={paidSize}
            total={paidFilteredAll.length}
            onPage={(nextPage) => setPaidPage(nextPage)}
            onSize={(nextSize) => { setPaidSize(nextSize); setPaidPage(0); }}
            initialWidths={colWidths.paid}
            onWidthsChange={(widths) => setColWidths((prev) => ({ ...prev, paid: widths }))}
          />
        )}

        {tab === "stock" && (
          <StockDiscrepanciesTable
            items={stockPageRows}
            sort={stockSort}
            onSort={(key) => setStockSort((current) => toggleSort(current, key))}
            onView={(item) => setDetailTarget({ type: "stock", item })}
            loading={stock.state.status === "loading"}
            error={activeError}
            emptyMessage={isFiltering({ ...stockFilters }) ? t("Không có mục nào khớp bộ lọc") : t("Không có mục nào cần xử lý")}
            onRetry={stock.reload}
            page={stockSafePage}
            size={stockSize}
            total={stockFilteredAll.length}
            onPage={(nextPage) => setStockPage(nextPage)}
            onSize={(nextSize) => { setStockSize(nextSize); setStockPage(0); }}
            initialWidths={colWidths.stock}
            onWidthsChange={(widths) => setColWidths((prev) => ({ ...prev, stock: widths }))}
          />
        )}
      </section>
      </div>

      {/* Modal xem chi tiết riêng cho từng loại đối soát */}
      {detailTarget && (
        <ReconciliationDetailModal
          target={detailTarget}
          isPendingRepublish={detailTarget.type === "paid" ? Boolean(pending[detailTarget.item.bookingId]) : false}
          onClose={() => setDetailTarget(null)}
          onResolveException={(item) => openResolve(item)}
          onRepublishPaid={(item) => setRepublishing(item)}
          onFixStock={(item) => setFixing(item)}
        />
      )}

      {/* Modal xác nhận đồng bộ lại kho */}
      {fixing && (
        <AdminConfirmModal
          title={t("Đồng bộ lại kho")}
          subtitle={t("Tính lại số còn lại của hạng vé {{name}} từ số vé đã phát hành thực tế.", { name: fixing.name || shortId(fixing.ticketTypeId) })}
          confirmText={fixBusy ? t("Đang đồng bộ…") : t("Đồng bộ lại kho")}
          cancelText={t("Hủy bỏ")}
          isDanger={false}
          pending={fixBusy}
          onClose={() => { if (!fixBusy) setFixing(null); }}
          onConfirm={confirmFix}
        >
          <p className="text-sm app-text-main">
            {t("Vé đã phát hành và đơn đã thanh toán không bị thay đổi; chỉ số liệu kho của hạng vé này được tính lại.")}
          </p>
        </AdminConfirmModal>
      )}

      {/* Modal xác nhận phát hành lại vé */}
      {republishing && (
        <AdminConfirmModal
          title={t("Phát hành lại vé")}
          subtitle={t("Gửi lại yêu cầu phát hành vé cho đơn {{code}}. Việc này an toàn: vé đã có sẽ không bị tạo trùng.", { code: republishing.bookingCode || shortId(republishing.bookingId) })}
          confirmText={republishBusy ? t("Đang gửi…") : t("Phát hành lại vé")}
          cancelText={t("Hủy bỏ")}
          isDanger={false}
          pending={republishBusy}
          onClose={() => { if (!republishBusy) setRepublishing(null); }}
          onConfirm={confirmRepublish}
        >
          <p className="text-sm app-text-main">
            {t("Nếu vé vẫn không xuất hiện sau ít phút, nguyên nhân còn nằm ở dữ liệu hạng vé hoặc kho; hãy xem chi tiết lỗi ở tab 'Cần xử lý'.")}
          </p>
        </AdminConfirmModal>
      )}

      {/* Modal xác nhận đánh dấu đã xử lý ngoại lệ thanh toán */}
      {resolving && (
        <AdminConfirmModal
          title={t("Đánh dấu đã xử lý")}
          subtitle={t("Ghi lại cách bạn đã xử lý thanh toán này. Hệ thống không tự hoàn tiền.")}
          confirmText={saving ? t("Đang lưu…") : t("Xác nhận")}
          cancelText={t("Hủy bỏ")}
          isDanger={false}
          pending={saving}
          onClose={closeResolve}
          onConfirm={confirmResolve}
        >
          <div className="space-y-3">
            <label className="block text-xs font-semibold app-text-main" htmlFor="reconciliation-note">{t("Ghi chú xử lý")} *</label>
            <textarea
              id="reconciliation-note"
              value={note}
              onChange={(e) => { setNote(e.target.value); if (e.target.value.trim()) setNoteError(false); }}
              rows={3}
              maxLength={500}
              aria-required="true"
              aria-invalid={noteError}
              aria-describedby={noteError ? "reconciliation-note-error" : undefined}
              className="w-full rounded-lg border app-border app-bg-subnav p-3 text-sm app-text-main"
            />
            {noteError && (
              <p id="reconciliation-note-error" role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                {t("Vui lòng nhập ghi chú xử lý")}
              </p>
            )}
            <label className="flex items-center gap-2 text-sm app-text-main">
              <input
                type="checkbox"
                checked={refunded}
                onChange={(e) => setRefunded(e.target.checked)}
                className="h-4 w-4 accent-blue-600"
              />
              {t("Đã hoàn tiền thủ công trên cổng thanh toán")}
            </label>
          </div>
        </AdminConfirmModal>
      )}
    </section>
  );
}
