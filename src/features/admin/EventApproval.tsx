import { writeAdminExcel } from "@/utils/adminExcel";
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link, UNSAFE_LocationContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Eye, FileText } from "lucide-react";
import "@/components/blog/management/blogManagement.css";
import "@/features/admin/events/eventApproval.css";
import { PATHS } from "@/routes/paths";
import { eventApi } from "@/services/eventApi";
import { aiApi } from "@/services/aiApi";
import { RiskBadge } from "@/features/admin/components/RiskBadge";
import {
  BlogColGroup,
  BlogExport,
  BlogFilterPanel,
  BlogFilterSearch,
  BlogFilterSelect,
  BlogPagination,
  BlogRefresh,
  BlogResizeHandle,
  BlogSortHeader,
  BlogTableState,
} from "@/components/blog/management/BlogManagementTable";
import { useResizableColumns } from "@/components/blog/management/useResizableColumns";
import { FilterChipGroup } from "@/components/common/FilterChip";
import type { AiRiskScoreResponse } from "@/types/ai";
import {
  buildApprovalExportRows,
  filterAndSortApprovalEvents,
  formatCreatedTimestamp,
  formatEventSchedule,
  getApprovalStatusText,
  getEventLocation,
  normalizeApprovalList,
  resolveEffectiveSort,
  resolveMinPrice,
  type ApprovalListRecord,
  type ApprovalListStatus,
  type ApprovalRiskFilter,
  type ApprovalSortColumn,
  type ApprovalSortDirection,
  type ApprovalSortState,
  type ApprovalStatusCounts,
} from "@/features/admin/events/eventApprovalListUtils";

const RISK_CHUNK = 30;
const DEFAULT_PAGE_SIZE = 5;
const EVENT_APPROVAL_COL_MIN_WIDTHS = [52, 176, 132, 152, 108, 124, 136, 136] as const;

const STATUS_CHIPS = [
  { value: "ALL", label: "Tất cả", showDot: false },
  { value: "PENDING", label: "Chờ duyệt mới", semanticColor: "pending" },
  { value: "UPDATE_PENDING", label: "Cần xem xét cập nhật", semanticColor: "update" },
  { value: "APPROVED", label: "Đã duyệt", semanticColor: "success" },
  { value: "REJECTED", label: "Bị từ chối", semanticColor: "failure" },
] as const;

const STATUS_BADGE_CLASSES: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60",
  UPDATE_PENDING: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800/60",
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60",
};

function EventThumbnail({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <span
        aria-hidden="true"
        data-testid="event-thumbnail-fallback"
        className="grid size-10 shrink-0 place-items-center rounded-lg border app-border bg-slate-100 text-[10px] font-bold app-text-muted dark:bg-slate-800/70"
      >
        —
      </span>
    );
  }

  return (
    <img
      src={src}
      alt=""
      onError={() => setFailed(true)}
      className="size-10 shrink-0 rounded-lg border app-border object-cover"
    />
  );
}

/**
 * Trang kiểm duyệt danh sách sự kiện phía Admin (`/admin/events-approval`):
 * đồng bộ hệ thống giao diện/bảng quản lý Blog, lọc đa điều kiện, chấm điểm rủi ro theo lô 30 hồ sơ,
 * sắp xếp toàn bộ tập khớp trước khi phân trang và xuất Excel dữ liệu thật.
 */
export const EventApproval: React.FC = () => {
  const { t, i18n } = useTranslation();
  const locationContext = useContext(UNSAFE_LocationContext);
  const rawSearch = locationContext?.location?.search ?? (typeof window !== "undefined" ? window.location.search : "");
  const initialSearchParams = useMemo(() => new URLSearchParams(rawSearch), [rawSearch]);
  const initialStatusParam = initialSearchParams.get("status")?.toUpperCase();
  const initialStatus: ApprovalListStatus =
    initialStatusParam === "PENDING" ||
    initialStatusParam === "UPDATE_PENDING" ||
    initialStatusParam === "APPROVED" ||
    initialStatusParam === "REJECTED" ||
    initialStatusParam === "ALL"
      ? initialStatusParam
      : "ALL";
  const initialQuery = initialSearchParams.get("q") ?? "";

  const [allEventsList, setAllEventsList] = useState<ApprovalListRecord[]>([]);
  const [counts, setCounts] = useState<ApprovalStatusCounts>({
    ALL: 0,
    PENDING: 0,
    UPDATE_PENDING: 0,
    APPROVED: 0,
    REJECTED: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ApprovalListStatus>(initialStatus);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [riskFilter, setRiskFilter] = useState<ApprovalRiskFilter>("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortState, setSortState] = useState<ApprovalSortState>({ mode: "auto" });
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [filterPanelKey, setFilterPanelKey] = useState(0);
  const [exporting, setExporting] = useState(false);

  const [risk, setRisk] = useState<Record<string, AiRiskScoreResponse>>({});
  const [riskState, setRiskState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const { tableRef, widths, tableClassName, tableStyle, resizeHandleProps } = useResizableColumns(
    EVENT_APPROVAL_COL_MIN_WIDTHS.length,
    EVENT_APPROVAL_COL_MIN_WIDTHS,
  );

  const listRequestVersion = useRef(0);
  const riskRequestVersion = useRef(0);
  const lastAppliedSortOrderRef = useRef("");

  const loadApprovalEvents = useCallback(async () => {
    const version = ++listRequestVersion.current;
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await eventApi.getApprovalEvents("ALL");
      if (version !== listRequestVersion.current) return;
      const normalized = normalizeApprovalList(Array.isArray(data) ? data : []);
      setAllEventsList(normalized.events);
      setCounts(normalized.counts);
      setHasLoadedOnce(true);
    } catch (err) {
      if (version !== listRequestVersion.current) return;
      console.error("Failed to load approval events", err);
      const message = t("Không thể tải danh sách sự kiện từ hệ thống");
      setLoadError(message);
      toast.error(message);
    } finally {
      if (version === listRequestVersion.current) {
        setIsLoading(false);
      }
    }
  }, [t]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadApprovalEvents();
    }, 0);
    const handleApprovalUpdated = () => {
      void loadApprovalEvents();
    };
    window.addEventListener("approval-events-updated", handleApprovalUpdated);
    return () => {
      clearTimeout(timer);
      listRequestVersion.current += 1;
      window.removeEventListener("approval-events-updated", handleApprovalUpdated);
    };
  }, [loadApprovalEvents]);

  const loadRisk = useCallback(async (items: ApprovalListRecord[]) => {
    const ids = items
      .filter((item) => Boolean(item.id))
      .map((item) => String(item.id));
    const version = ++riskRequestVersion.current;
    if (ids.length === 0) {
      setRisk({});
      setRiskState("idle");
      return;
    }
    setRiskState("loading");
    try {
      const merged: Record<string, AiRiskScoreResponse> = {};
      for (let start = 0; start < ids.length; start += RISK_CHUNK) {
        const batch = await aiApi.getRiskBatch(ids.slice(start, start + RISK_CHUNK));
        if (version !== riskRequestVersion.current) return;
        for (const [id, assessment] of Object.entries(batch.assessments)) {
          if (Number.isFinite(assessment?.risk_score)) merged[id] = assessment;
        }
      }
      setRisk(merged);
      setRiskState("ready");
    } catch (err) {
      console.error("Risk batch failed", err);
      if (version !== riskRequestVersion.current) return;
      setRisk({});
      setRiskState("error");
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void loadRisk(allEventsList);
    });
  }, [allEventsList, loadRisk]);

  useEffect(() => {
    return () => {
      riskRequestVersion.current += 1;
    };
  }, []);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of allEventsList) {
      const category = item.categoryName?.trim();
      if (category) set.add(category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "vi"));
  }, [allEventsList]);

  const locationOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of allEventsList) {
      const location = getEventLocation(item);
      if (location) set.add(location);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "vi"));
  }, [allEventsList]);

  const filteredEvents = useMemo(
    () =>
      filterAndSortApprovalEvents(
        allEventsList,
        {
          status: activeTab,
          query: searchQuery,
          category: categoryFilter,
          location: locationFilter,
          risk: riskFilter,
          fromDate,
          toDate,
        },
        risk,
        sortState,
      ),
    [allEventsList, activeTab, searchQuery, categoryFilter, locationFilter, riskFilter, fromDate, toDate, risk, sortState],
  );

  const effectiveSort = useMemo(
    () => resolveEffectiveSort(sortState, activeTab),
    [sortState, activeTab],
  );

  const totalPages = Math.max(1, Math.ceil(filteredEvents.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const paginatedEvents = useMemo(
    () => filteredEvents.slice(safePage * pageSize, (safePage + 1) * pageSize),
    [filteredEvents, safePage, pageSize],
  );

  const locale = i18n.language.startsWith("en") ? "en-US" : "vi-VN";
  const formatNumber = useMemo(() => new Intl.NumberFormat(i18n.language), [i18n.language]);

  const toggleSort = (column: ApprovalSortColumn) => {
    const nextDirection: ApprovalSortDirection =
      effectiveSort.column === column
        ? effectiveSort.direction === "asc" ? "desc" : "asc"
        : column === "title" ? "asc" : "desc";
    setSortState({ mode: "manual", column, direction: nextDirection });
    setPage(0);
  };

  const resetAllFilters = (remountPanel = false) => {
    setSearchQuery("");
    setCategoryFilter("");
    setLocationFilter("");
    setRiskFilter("");
    setFromDate("");
    setToDate("");
    setActiveTab("ALL");
    setSortState({ mode: "auto" });
    setPageSize(DEFAULT_PAGE_SIZE);
    setPage(0);
    lastAppliedSortOrderRef.current = "";
    if (remountPanel) {
      setFilterPanelKey((prev) => prev + 1);
    }
  };

  const handleApplyFilters = (formData: FormData) => {
    setSearchQuery(String(formData.get("keyword") ?? "").trim());
    setCategoryFilter(String(formData.get("category") ?? ""));
    setLocationFilter(String(formData.get("location") ?? ""));
    setRiskFilter(String(formData.get("risk") ?? "") as ApprovalRiskFilter);
    setFromDate(String(formData.get("fromDate") ?? ""));
    setToDate(String(formData.get("toDate") ?? ""));

    const sortOrder = String(formData.get("sortOrder") ?? "");
    if (sortOrder !== lastAppliedSortOrderRef.current) {
      lastAppliedSortOrderRef.current = sortOrder;
      if (!sortOrder) {
        setSortState({ mode: "auto" });
      } else {
        const [col, dir] = sortOrder.split(":") as [ApprovalSortColumn, ApprovalSortDirection];
        setSortState({ mode: "manual", column: col, direction: dir });
      }
    }
    setPage(0);
  };

  const handleExportExcel = async () => {
    if (isLoading || exporting || filteredEvents.length === 0 || loadError) return;
    setExporting(true);
    try {
      const rows = buildApprovalExportRows(filteredEvents, risk, t, locale, formatNumber);
      await writeAdminExcel(rows, "EventsApproval", "HaloTicket-Events-Approval.xlsx");
      toast.success(t("Đã xuất file Excel thành công."));
    } catch (err) {
      console.error("Failed to export approval events", err);
      toast.error(t("Không thể xuất file Excel. Vui lòng thử lại."));
    } finally {
      setExporting(false);
    }
  };

  const hasNonDefaultFilters = Boolean(
    searchQuery ||
      categoryFilter ||
      locationFilter ||
      riskFilter ||
      fromDate ||
      toDate ||
      activeTab !== "ALL",
  );

  const riskFallbackLabel = riskState === "error"
    ? t("ai.risk.loadFailed")
    : riskState === "ready" ? undefined : t("Đang tải");

  return (
    <section className="blog-management-workspace event-approval-workspace min-w-0 space-y-3 pb-24">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold">
          <span className="text-brand-primary">{t("Quản lý sự kiện")}</span>
          <span aria-hidden="true" className="app-text-muted">/</span>
          <span>{t("Kiểm duyệt sự kiện")}</span>
        </div>
        <div className="space-y-0.5">
          <h1 className="blog-management-page-title">{t("Kiểm duyệt sự kiện")}</h1>
          <p className="text-sm app-text-muted">
            {t("Quản lý và kiểm duyệt yêu cầu đăng tải, cập nhật sự kiện từ Ban tổ chức.")}
          </p>
        </div>
      </div>

      <BlogFilterPanel
        key={filterPanelKey}
        dateLabel={t("Thời điểm tạo hồ sơ")}
        advancedFilters={{
          sortOrder: (
            <BlogFilterSelect label={t("Sắp xếp")} aria-label={t("Sắp xếp")} name="sortOrder">
              <option value="">{t("Mặc định")}</option>
              <option value="createdAt:desc">{t("Tạo hồ sơ mới nhất")}</option>
              <option value="createdAt:asc">{t("Tạo hồ sơ cũ nhất")}</option>
              <option value="risk:desc">{t("ai.risk.sort.risk")}</option>
              <option value="risk:asc">{t("Rủi ro thấp trước")}</option>
            </BlogFilterSelect>
          ),
        }}
        onApply={handleApplyFilters}
        onClear={() => resetAllFilters(false)}
        chips={
          <FilterChipGroup
            label={t("Lọc theo trạng thái duyệt")}
            value={activeTab}
            onChange={(value) => {
              setActiveTab(value);
              setPage(0);
            }}
            options={STATUS_CHIPS.map((chip) => ({
              value: chip.value,
              label: t(chip.label),
              count: hasLoadedOnce ? formatNumber.format(counts[chip.value]) : undefined,
              reserveCount: !hasLoadedOnce,
              showDot: "showDot" in chip ? chip.showDot : true,
              semanticColor: "semanticColor" in chip ? chip.semanticColor : undefined,
            }))}
          />
        }
      >
        <BlogFilterSearch label={t("Tìm tên sự kiện, Ban tổ chức...")} />
        <BlogFilterSelect label={t("Thể loại")} aria-label={t("Lọc theo thể loại")} name="category">
          <option value="">{t("Tất cả")}</option>
          {categoryOptions.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </BlogFilterSelect>
        <BlogFilterSelect label={t("Địa điểm")} aria-label={t("Lọc theo địa điểm")} name="location">
          <option value="">{t("Tất cả")}</option>
          {locationOptions.map((location) => (
            <option key={location} value={location}>
              {location}
            </option>
          ))}
        </BlogFilterSelect>
        <BlogFilterSelect label={t("Rủi ro")} aria-label={t("ai.risk.filter.label")} name="risk">
          <option value="">{t("Tất cả")}</option>
          <option value="HIGH">{t("ai.risk.filter.high")}</option>
          <option value="MEDIUM">{t("ai.risk.filter.medium")}</option>
          <option value="LOW">{t("ai.risk.filter.low")}</option>
          <option value="incomplete">{t("Chưa đủ lớp")}</option>
          <option value="unscored">{t("ai.risk.unscored")}</option>
        </BlogFilterSelect>
      </BlogFilterPanel>

      {riskState === "error" && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <span>{t("ai.risk.batchFailed")}</span>
          <button
            type="button"
            onClick={() => void loadRisk(allEventsList)}
            className="cursor-pointer rounded-md border border-amber-400 px-2.5 py-1 font-bold hover:bg-amber-100 dark:hover:bg-amber-900/40"
          >
            {t("ai.action.retry")}
          </button>
        </div>
      )}

      <section className="blog-management-panel space-y-2.5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight sm:text-lg">
            <FileText className="size-5 text-brand-primary" aria-hidden="true" />
            <span>
              {t("Danh sách yêu cầu kiểm duyệt")} ({formatNumber.format(filteredEvents.length)})
            </span>
          </h2>
          <div className="flex flex-wrap gap-2">
            <BlogRefresh loading={isLoading} onRefresh={() => void loadApprovalEvents()} />
            <BlogExport loading={exporting} disabled={isLoading || filteredEvents.length === 0 || !!loadError}
              onExport={() => void handleExportExcel()} />
          </div>
        </div>

        <div className="blog-management-table-scroll" role="region" aria-label={t("Danh sách yêu cầu kiểm duyệt")} tabIndex={0}>
          <table
            ref={tableRef}
            style={tableStyle}
            className={`blog-management-table event-approval-table ${tableClassName}`.trim()}
            aria-busy={isLoading}
          >
            {widths ? (
              <BlogColGroup widths={widths} />
            ) : (
              <colgroup>
                <col className="event-approval-col-index" />
                <col />
                <col className="event-approval-col-category" />
                <col className="event-approval-col-schedule" />
                <col className="event-approval-col-price" />
                <col className="event-approval-col-risk" />
                <col className="event-approval-col-status" />
                <col className="event-approval-col-action" />
              </colgroup>
            )}
            <thead>
              <tr>
                <th scope="col" className="text-center">
                  {t("STT")}
                  <BlogResizeHandle {...resizeHandleProps(0, t("STT"))} />
                </th>
                <BlogSortHeader
                  direction={effectiveSort.column === "title" ? effectiveSort.direction : undefined}
                  onSort={() => toggleSort("title")}
                  resizeHandle={<BlogResizeHandle {...resizeHandleProps(1, t("Sự kiện & BTC"))} />}
                >
                  {t("Sự kiện & BTC")}
                </BlogSortHeader>
                <th scope="col">
                  {t("Thể loại & Địa điểm")}
                  <BlogResizeHandle {...resizeHandleProps(2, t("Thể loại & Địa điểm"))} />
                </th>
                <BlogSortHeader
                  direction={effectiveSort.column === "eventDate" ? effectiveSort.direction : undefined}
                  onSort={() => toggleSort("eventDate")}
                  resizeHandle={<BlogResizeHandle {...resizeHandleProps(3, t("Thời gian diễn ra"))} />}
                >
                  {t("Thời gian diễn ra")}
                </BlogSortHeader>
                <BlogSortHeader
                  className="text-right"
                  direction={effectiveSort.column === "minPrice" ? effectiveSort.direction : undefined}
                  onSort={() => toggleSort("minPrice")}
                  resizeHandle={<BlogResizeHandle {...resizeHandleProps(4, t("Giá vé từ"))} />}
                >
                  {t("Giá vé từ")}
                </BlogSortHeader>
                <BlogSortHeader
                  direction={effectiveSort.column === "risk" ? effectiveSort.direction : undefined}
                  onSort={() => toggleSort("risk")}
                  resizeHandle={<BlogResizeHandle {...resizeHandleProps(5, t("Rủi ro"))} />}
                >
                  {t("Rủi ro")}
                </BlogSortHeader>
                <th scope="col" className="text-center">
                  {t("Trạng thái duyệt")}
                  <BlogResizeHandle {...resizeHandleProps(6, t("Trạng thái duyệt"))} />
                </th>
                <th scope="col" className="text-right">
                  {t("Thao tác")}
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading && !hasLoadedOnce ? (
                <tr className="sr-only">
                  <td colSpan={8}>{t("Đang tải danh sách yêu cầu kiểm duyệt")}</td>
                </tr>
              ) : null}
              {isLoading && !hasLoadedOnce ? (
                Array.from({ length: DEFAULT_PAGE_SIZE }, (_, idx) => (
                  <tr key={`skeleton-${idx}`} data-testid="event-approval-skeleton" aria-hidden="true">
                    <td className="text-center">
                      <span className="inline-block h-3.5 w-6 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                    </td>
                    <td>
                      <div className="flex items-center gap-3">
                        <span className="size-10 shrink-0 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
                        <div className="flex-1 space-y-1.5">
                          <span className="block h-3.5 w-40 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                          <span className="block h-3 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="space-y-1.5">
                        <span className="block h-4 w-20 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
                        <span className="block h-3 w-28 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                      </div>
                    </td>
                    <td>
                      <div className="space-y-1.5">
                        <span className="block h-3.5 w-32 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                        <span className="block h-3 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                      </div>
                    </td>
                    <td className="text-right">
                      <span className="ml-auto block h-3.5 w-16 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                    </td>
                    <td>
                      <span className="block h-5 w-20 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
                    </td>
                    <td className="text-center">
                      <span className="mx-auto block h-5 w-24 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
                    </td>
                    <td className="text-right">
                      <span className="ml-auto block h-8 w-24 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
                    </td>
                  </tr>
                ))
              ) : loadError ? (
                <BlogTableState columns={8} error={loadError}>
                  <button
                    type="button"
                    onClick={() => void loadApprovalEvents()}
                    className="blog-management-control blog-management-button"
                  >
                    {t("Thử lại")}
                  </button>
                </BlogTableState>
              ) : paginatedEvents.length === 0 ? (
                <BlogTableState
                  columns={8}
                  title={
                    allEventsList.length > 0
                      ? t("Không có yêu cầu kiểm duyệt nào phù hợp")
                      : t("Chưa có yêu cầu kiểm duyệt sự kiện nào")
                  }
                >
                  {allEventsList.length > 0 && hasNonDefaultFilters && (
                    <button
                      type="button"
                      onClick={() => resetAllFilters(true)}
                      className="blog-management-control blog-management-button"
                    >
                      {t("Đặt lại")}
                    </button>
                  )}
                </BlogTableState>
              ) : (
                paginatedEvents.map((item, index) => {
                  const status = String(item.eventApprovalStatus || "PENDING").toUpperCase();
                  const statusClass =
                    STATUS_BADGE_CLASSES[status] ??
                    "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
                  const statusLabel = getApprovalStatusText(status, t);
                  const titleText = item.hasRealTitle ? item.title : t("Sự kiện chưa đặt tên");
                  const organizerText = item.organizerName?.trim() || "";
                  const categoryText = item.categoryName?.trim() || "";
                  const locationText = getEventLocation(item);
                  const scheduleText = formatEventSchedule(item, locale);
                  const createdText = formatCreatedTimestamp(item, locale);
                  const minPrice = resolveMinPrice(item);
                  const thumbnailSrc = item.posterImage || item.bannerUrl;
                  const assessment = risk[String(item.id)];

                  return (
                    <tr key={item.id} className="hover:bg-blue-50/40 dark:hover:bg-blue-950/15">
                      <td className="text-center font-semibold tabular-nums">
                        {safePage * pageSize + index + 1}
                      </td>
                      <td>
                        <div className="flex items-center gap-3">
                          <EventThumbnail key={thumbnailSrc || `none-${item.id}`} src={thumbnailSrc} />
                          <div className="min-w-0 flex-1">
                            <p
                              className="line-clamp-2 font-bold app-text-main [overflow-wrap:anywhere]"
                              title={titleText}
                            >
                              {titleText}
                            </p>
                            <p
                              className={`mt-0.5 truncate text-xs font-medium ${organizerText ? "text-brand-primary" : "app-text-muted"}`}
                              title={organizerText || t("Chưa cập nhật")}
                            >
                              {organizerText || t("Chưa cập nhật")}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td>
                        {categoryText ? (
                          <span
                            className="inline-block max-w-full truncate rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950/50 dark:text-blue-200"
                            title={categoryText}
                          >
                            {categoryText}
                          </span>
                        ) : (
                          <span className="text-xs app-text-muted">{t("Chưa cập nhật")}</span>
                        )}
                        <p
                          className={`mt-1 truncate text-xs ${locationText ? "font-medium app-text-main" : "app-text-muted"}`}
                          title={locationText || t("Chưa cập nhật")}
                        >
                          {locationText || t("Chưa cập nhật")}
                        </p>
                      </td>
                      <td>
                        <p
                          className={`truncate text-xs ${scheduleText ? "font-semibold app-text-main" : "app-text-muted"}`}
                          title={scheduleText || t("Chưa cập nhật")}
                        >
                          {scheduleText || t("Chưa cập nhật")}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] app-text-muted">
                          {t("Tạo lúc:")} {createdText || t("Chưa rõ")}
                        </p>
                      </td>
                      <td className="whitespace-nowrap text-right font-bold tabular-nums">
                        {minPrice === null ? (
                          <span className="font-medium app-text-muted">{t("Chưa cập nhật")}</span>
                        ) : minPrice === 0 ? (
                          <span className="text-emerald-700 dark:text-emerald-300">{t("Miễn phí")}</span>
                        ) : (
                          <span className="text-brand-primary">{`${formatNumber.format(minPrice)} đ`}</span>
                        )}
                      </td>
                      <td data-testid={`risk-cell-${item.id}`}>
                        <RiskBadge
                          assessment={assessment}
                          label={riskFallbackLabel}
                          warning={riskState === "error"}
                          showScore
                          compact
                        />
                      </td>
                      <td className="whitespace-nowrap text-center">
                        <span
                          className={`inline-block max-w-full truncate rounded-full border px-2.5 py-0.5 align-middle text-xs font-semibold ${statusClass}`}
                          title={statusLabel}
                        >
                          {statusLabel}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-right">
                        <Link
                          to={PATHS.ADMIN_EVENT_APPROVAL_DETAIL(item.id)}
                          className="blog-management-control blog-management-button blog-management-create inline-flex"
                        >
                          <Eye size={14} aria-hidden="true" />
                          <span>{t("Xem hồ sơ")}</span>
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!(isLoading && !hasLoadedOnce) && !loadError && (
          <BlogPagination
            page={safePage}
            size={pageSize}
            total={filteredEvents.length}
            onPage={setPage}
            onSize={(nextSize) => {
              setPageSize(nextSize);
              setPage(0);
            }}
            itemsLabel={t("yêu cầu")}
            compact
          />
        )}
      </section>
    </section>
  );
};

export default EventApproval;
