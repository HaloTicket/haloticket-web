import { useTranslation } from "react-i18next";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useOutletContext } from "react-router-dom";
import { FiShield } from "react-icons/fi";
import { BlogFilterPanel, BlogFilterSearch, BlogFilterSelect } from "@/components/blog/management/BlogManagementTable";
import { FilterChipGroup } from "@/components/common/FilterChip";
import { InteractionTable } from "@/components/interaction/InteractionTable";
import { formatInteractionDate } from "@/components/interaction";
import { useHighlightTarget } from "@/hooks/useHighlightTarget";
import { getInteractionErrorMessage, interactionApi } from "@/services/interactionApi";
import type { ReportItem } from "@/types/interaction";
import { AdminModerationDrawer } from "./AdminModerationDrawer";
import { RiskBadge } from "@/features/admin/components/RiskBadge";
import { InteractionRiskSelect, type RiskFilterSelection } from "./InteractionRiskSelect";
import {
  REPORT_REASON_LABELS,
  REPORT_STATUS_BADGE,
  REPORT_TARGET_LABELS,
  type AdminInteractionsOutletContext,
} from "./adminInteractionHelpers";

const reportStatuses = [
  { value: "ALL", label: "Tất cả" },
  { value: "PENDING", label: "Chờ xử lý", semanticColor: "processing" },
  { value: "RESOLVED", label: "Đã xử lý", semanticColor: "success" },
  { value: "DISMISSED", label: "Đã bác bỏ", semanticColor: "draft" },
] as const;
type ReportStatusFilter = (typeof reportStatuses)[number]["value"];
type ReportTargetFilter = "" | "REVIEW" | "REVIEW_REPLY" | "COMMENT";
type SortColumn = "createdAt" | "riskScore";

export function AdminInteractionReportsPage() {
  const { t, i18n } = useTranslation();
  const outlet = useOutletContext<AdminInteractionsOutletContext | null>();
  const summary = outlet?.summary ?? null;

  const [statusFilter, setStatusFilter] = useState<ReportStatusFilter>("ALL");
  const [targetFilter, setTargetFilter] = useState<ReportTargetFilter>("");
  const [riskFilter, setRiskFilter] = useState<RiskFilterSelection>("ALL");
  const [keyword, setKeyword] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState<SortColumn>("createdAt");
  const [sortDirection, setSortDirection] = useState<"ASC" | "DESC">("DESC");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const [items, setItems] = useState<ReportItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeReport, setActiveReport] = useState<{
    id: string;
    targetType: string;
    targetId: string;
    reportId: string | null;
  } | null>(null);

  const { search } = useLocation();
  const reportParams = new URLSearchParams(search);
  const paramReportId = reportParams.get("reportId")?.trim() || null;
  const paramTargetType = reportParams.get("targetType")?.trim() || null;
  const paramTargetId = reportParams.get("targetId")?.trim() || null;
  const paramKey = paramReportId || (paramTargetType && paramTargetId ? `${paramTargetType}:${paramTargetId}` : null);
  const openedParamRef = useRef<string | null>(null);

  const matchedItem = items.find(
    (rep) => (paramReportId && rep.id === paramReportId)
      || (paramTargetType && paramTargetId && rep.targetType === paramTargetType && rep.targetId === paramTargetId),
  ) ?? null;

  const reportHighlight = useHighlightTarget({
    targetId: matchedItem?.id ?? paramReportId,
    domIdPrefix: "report-",
    ready: !loading && !error,
    itemIds: items.map((rep) => rep.id),
  });

  const latestRequest = useRef(0);
  const loadReports = useCallback(async () => {
    const requestId = ++latestRequest.current;
    setLoading(true);
    setError(null);
    try {
      const res = await interactionApi.adminListReports({
        status: statusFilter === "ALL" ? undefined : statusFilter,
        targetType: targetFilter || undefined,
        keyword: keyword || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        grouped: true,
        risk: riskFilter === "ALL" ? undefined : riskFilter,
        sortBy,
        sortDirection,
        page,
        pageSize,
      });
      if (requestId !== latestRequest.current) return;
      const total = res?.totalItems ?? 0;
      const lastPage = Math.max(0, Math.ceil(total / pageSize) - 1);
      if (page > lastPage) {
        setPage(lastPage);
        return;
      }
      const nextItems = Array.isArray(res?.items) ? res.items : [];
      setItems(nextItems);
      setTotalItems(total);

      if (paramKey && openedParamRef.current !== paramKey) {
        const matched = nextItems.find(
          (rep) => (paramReportId && rep.id === paramReportId)
            || (paramTargetType && paramTargetId && rep.targetType === paramTargetType && rep.targetId === paramTargetId),
        );
        if (matched) {
          openedParamRef.current = paramKey;
          setActiveReport({
            id: matched.id,
            targetType: matched.targetType,
            targetId: matched.targetId,
            reportId: matched.status === "PENDING" ? matched.id : null,
          });
        } else if (paramTargetType && paramTargetId) {
          openedParamRef.current = paramKey;
          setActiveReport({
            id: paramReportId ?? `${paramTargetType}-${paramTargetId}`,
            targetType: paramTargetType,
            targetId: paramTargetId,
            reportId: paramReportId,
          });
        }
      }
    } catch (err) {
      if (requestId !== latestRequest.current) return;
      setError(getInteractionErrorMessage(err, t("Không thể tải danh sách báo cáo.")));
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [t, dateFrom, dateTo, keyword, page, pageSize, paramKey, paramReportId, paramTargetId, paramTargetType, riskFilter, sortBy, sortDirection, statusFilter, targetFilter]);

  useEffect(() => {
    void Promise.resolve().then(() => loadReports());
  }, [loadReports]);

  const resetFilters = () => {
    setTargetFilter("");
    setRiskFilter("ALL");
    setStatusFilter("ALL");
    setKeyword("");
    setDateFrom("");
    setDateTo("");
    setPage(0);
  };

  return (
    <div className="space-y-3">
      <BlogFilterPanel onClear={resetFilters} dateLabel={t("Ngày gửi báo cáo")}
        onApply={(filters) => {
          setTargetFilter(String(filters.get("targetType") ?? "") as ReportTargetFilter);
          setRiskFilter(filters.get("risk") as RiskFilterSelection);
          setKeyword(String(filters.get("keyword") ?? "").trim());
          setDateFrom(String(filters.get("fromDate") ?? ""));
          setDateTo(String(filters.get("toDate") ?? ""));
          setPage(0);
        }}
        chips={
          <FilterChipGroup label={t("Trạng thái báo cáo")} value={statusFilter}
            onChange={(value) => { setStatusFilter(value); setPage(0); }}
            options={reportStatuses.map((option) => ({
              ...option, label: t(option.label), count: option.value === "PENDING" ? summary?.pendingReports : undefined,
            }))}
          />
        }
      >
        <BlogFilterSearch label={t("Tìm theo nội dung báo cáo, người báo cáo...")} />
        <BlogFilterSelect label={t("Loại nội dung")} aria-label={t("Lọc loại nội dung bị báo cáo")} name="targetType">
          <option value="">{t("Tất cả")}</option>
          <option value="REVIEW">{t("Đánh giá")}</option>
          <option value="REVIEW_REPLY">{t("Phản hồi BTC")}</option>
          <option value="COMMENT">{t("Bình luận / Hỏi đáp")}</option>
        </BlogFilterSelect>
        <BlogFilterSelect label={t("Trạng thái")} aria-label={t("Lọc trạng thái báo cáo")} name="status" value={statusFilter}
          onChange={(event) => { setStatusFilter(event.target.value as ReportStatusFilter); setPage(0); }}>
          {reportStatuses.map(({ value, label }) => <option key={value} value={value}>{t(label)}</option>)}
        </BlogFilterSelect>
        <InteractionRiskSelect />
      </BlogFilterPanel>

      {reportHighlight.notFound && !(paramTargetType && paramTargetId) && (
        <div role="status" className="rounded-xl border app-border app-bg-card px-4 py-2.5 text-xs app-text-muted">
          {t("Báo cáo được liên kết hiện không nằm trong trang này hoặc đã được xử lý.")}
        </div>
      )}

      <InteractionTable<SortColumn>
        label={t("Báo cáo vi phạm")}
        columns={[t("Loại nội dung"), t("Nội dung bị báo cáo"), t("Lý do"), t("Người báo cáo"), t("Rủi ro"), t("Trạng thái"), t("Ngày gửi"), t("Thao tác")]}
        loading={loading}
        error={error}
        empty={t("Không có báo cáo nào trong mục này.")}
        hasRows={items.length > 0}
        onRefresh={() => {
          outlet?.refreshSummary();
          void loadReports();
        }}
        sort={{
          columns: { [t("Ngày gửi")]: "createdAt", [t("Rủi ro")]: "riskScore" },
          active: sortBy,
          direction: sortDirection,
          onSort: (column) => {
            setSortDirection(sortBy === column && sortDirection === "DESC" ? "ASC" : "DESC");
            setSortBy(column);
            setPage(0);
          },
        }}
        pagination={{
          page,
          size: pageSize,
          total: totalItems,
          itemsLabel: t("báo cáo"),
          onPage: setPage,
          onSize: (size) => {
            setPageSize(size);
            setPage(0);
          },
        }}
      >
        {items.map((rep, index) => {
          const badge = REPORT_STATUS_BADGE[rep.status] ?? {
            label: rep.status,
            className: "bg-slate-100 text-slate-700 border-slate-300",
          };
          return (
            <tr
              key={rep.id}
              id={`report-${rep.id}`}
              data-blog-data-row=""
              data-highlighted={reportHighlight.isHighlighted(rep.id) ? "true" : undefined}
              className={`hover:bg-blue-50/40 dark:hover:bg-blue-950/15 ${
                reportHighlight.isHighlighted(rep.id) ? "bg-blue-50/80 ring-2 ring-inset ring-blue-500 dark:bg-blue-950/40" : ""
              }`}
            >
              <td className="text-center font-semibold tabular-nums">{page * pageSize + index + 1}</td>
              <td className="whitespace-nowrap font-bold app-text-main">
                {t(REPORT_TARGET_LABELS[rep.targetType] || rep.targetType)}
                {rep.pendingGroupCount > 1 && (
                  <span className="ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                    {rep.pendingGroupCount}{" "}{t("báo cáo")}
                  </span>
                )}
              </td>
              <td className="max-w-[260px]">
                <p className="app-text-sub line-clamp-2">
                  {rep.targetSnippet || rep.targetId}
                </p>
              </td>
              <td className="whitespace-nowrap font-semibold app-text-main">
                {t(REPORT_REASON_LABELS[rep.reason] || rep.reason)}
              </td>
              <td className="whitespace-nowrap app-text-sub">
                {rep.reporterName}
              </td>
              <td><RiskBadge assessment={rep.risk} compact showScore preserveIncompleteColor /></td>
              <td className="whitespace-nowrap">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.className}`}
                >
                  {t(badge.label)}
                </span>
              </td>
              <td className="whitespace-nowrap text-xs app-text-muted">
                {formatInteractionDate(rep.createdAt, i18n?.language)}
              </td>
              <td className="text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => setActiveReport({
                    id: rep.id,
                    targetType: rep.targetType,
                    targetId: rep.targetId,
                    reportId: rep.status === "PENDING" ? rep.id : null,
                  })}
                  className="blog-management-icon text-brand-primary"
                  title={t("Xử lý")}
                  aria-label={t("Xử lý")}
                >
                  <FiShield className="w-4 h-4" aria-hidden="true" />
                </button>
              </td>
            </tr>
          );
        })}
      </InteractionTable>

      {activeReport && (
        <AdminModerationDrawer
          key={activeReport.id}
          targetType={activeReport.targetType}
          targetId={activeReport.targetId}
          reportId={activeReport.reportId}
          onClose={() => setActiveReport(null)}
          onModerated={() => {
            outlet?.refreshSummary();
            void loadReports();
          }}
        />
      )}
    </div>
  );
}

export default AdminInteractionReportsPage;
