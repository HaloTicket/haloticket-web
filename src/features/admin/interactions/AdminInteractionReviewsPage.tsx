import { useTranslation } from "react-i18next";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { FiFlag, FiShield } from "react-icons/fi";
import { FilterChip, FilterChipGroup } from "@/components/common/FilterChip";
import { BlogFilterPanel, BlogFilterSearch, BlogFilterSelect } from "@/components/blog/management/BlogManagementTable";
import { InteractionTable } from "@/components/interaction/InteractionTable";
import { StarRating, formatInteractionDate } from "@/components/interaction";
import { getInteractionErrorMessage, interactionApi } from "@/services/interactionApi";
import type { AdminReviewItem } from "@/types/interaction";
import { AdminModerationDrawer } from "./AdminModerationDrawer";
import { RiskBadge } from "@/features/admin/components/RiskBadge";
import { InteractionRiskSelect, type RiskFilterSelection } from "./InteractionRiskSelect";
import {
  INTERACTION_STATUS_BADGE,
  type AdminInteractionsOutletContext,
} from "./adminInteractionHelpers";

type StatusFilter = "ALL" | "PUBLISHED" | "HIDDEN" | "DELETED";
type SortColumn = "createdAt" | "rating" | "riskScore";

export const AdminInteractionReviewsPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const outlet = useOutletContext<AdminInteractionsOutletContext | null>();
  const summary = outlet?.summary ?? null;

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [reportedOnly, setReportedOnly] = useState(false);
  const [ratingFilter, setRatingFilter] = useState("");
  const [riskFilter, setRiskFilter] = useState<RiskFilterSelection>("ALL");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState<SortColumn>("createdAt");
  const [sortDirection, setSortDirection] = useState<"ASC" | "DESC">("DESC");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const [items, setItems] = useState<AdminReviewItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null);

  const latestRequest = useRef(0);
  const loadReviews = useCallback(async () => {
    const requestId = ++latestRequest.current;
    setLoading(true);
    setError(null);
    try {
      const res = await interactionApi.adminListReviews({
        keyword: appliedKeyword || undefined,
        rating: ratingFilter ? Number(ratingFilter) : undefined,
        status: statusFilter === "ALL" ? undefined : statusFilter,
        reportedOnly: reportedOnly || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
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
      setItems(Array.isArray(res?.items) ? res.items : []);
      setTotalItems(total);
    } catch (err) {
      if (requestId !== latestRequest.current) return;
      setError(getInteractionErrorMessage(err, t("Không thể tải danh sách đánh giá.")));
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [t, appliedKeyword, dateFrom, dateTo, page, pageSize, sortBy, sortDirection, ratingFilter, riskFilter, reportedOnly, statusFilter]);

  useEffect(() => {
    void Promise.resolve().then(() => loadReviews());
  }, [loadReviews]);

  const resetFilters = () => {
    setAppliedKeyword("");
    setRatingFilter("");
    setRiskFilter("ALL");
    setDateFrom("");
    setDateTo("");
    setStatusFilter("ALL");
    setReportedOnly(false);
    setPage(0);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border app-border app-bg-card p-4 shadow-xs">
          <p className="text-xs font-bold app-text-muted">{t("Tổng đánh giá")}</p>
          <p className="mt-1.5 text-xl font-black app-text-main tabular-nums">
            {summary?.totalReviews ?? totalItems}
          </p>
        </div>
        <div className="rounded-2xl border app-border app-bg-card p-4 shadow-xs">
          <p className="text-xs font-bold app-text-muted">{t("Công khai")}</p>
          <p className="mt-1.5 text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
            {summary?.publishedReviews ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border app-border app-bg-card p-4 shadow-xs">
          <p className="text-xs font-bold app-text-muted">{t("Có báo cáo")}</p>
          <p className="mt-1.5 text-xl font-black text-rose-600 dark:text-rose-400 tabular-nums">
            {summary?.reportedReviews ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border app-border app-bg-card p-4 shadow-xs">
          <p className="text-xs font-bold app-text-muted">{t("Đã ẩn")}</p>
          <p className="mt-1.5 text-xl font-black text-amber-600 dark:text-amber-400 tabular-nums">
            {summary?.hiddenReviews ?? 0}
          </p>
        </div>
      </div>

      <BlogFilterPanel dateLabel={t("Ngày gửi đánh giá")} onClear={resetFilters}
        onApply={(filters) => {
          setAppliedKeyword(String(filters.get("keyword") ?? "").trim());
          setRatingFilter(String(filters.get("rating") ?? ""));
          setRiskFilter(filters.get("risk") as RiskFilterSelection);
          setDateFrom(String(filters.get("fromDate") ?? ""));
          setDateTo(String(filters.get("toDate") ?? ""));
          setPage(0);
        }}
        chips={
          <div className="flex flex-wrap items-center gap-2">
            <FilterChipGroup label={t("Trạng thái hậu kiểm")} value={statusFilter}
              onChange={(value) => { setStatusFilter(value); setPage(0); }}
              options={[
                { value: "ALL", label: t("Tất cả"), count: summary?.totalReviews },
                { value: "PUBLISHED", label: t("Công khai"), semanticColor: "success", count: summary?.publishedReviews },
                { value: "HIDDEN", label: t("Đã ẩn"), semanticColor: "pending", count: summary?.hiddenReviews },
                { value: "DELETED", label: t("Đã xóa"), semanticColor: "draft" },
              ]}
            />
            <FilterChip label={t("Có báo cáo")} count={summary?.reportedReviews} selected={reportedOnly} semanticColor="failure"
              onClick={() => { setReportedOnly((previous) => !previous); setPage(0); }} />
          </div>
        }
      >
        <BlogFilterSearch label={t("Tìm nội dung đánh giá")} placeholder={t("Tìm nội dung đánh giá...")} />
        <BlogFilterSelect label={t("Số sao")} aria-label={t("Lọc theo số sao")} name="rating">
          <option value="">{t("Tất cả")}</option>
          {[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{t("{{count}} sao", { count: rating })}</option>)}
        </BlogFilterSelect>
        <InteractionRiskSelect />
      </BlogFilterPanel>

      <InteractionTable<SortColumn>
        label={t("Đánh giá sự kiện")}
        columns={[t("Người đánh giá"), t("Sự kiện / BTC"), t("Đánh giá"), t("Nội dung"), t("Rủi ro"), t("Trạng thái"), t("Ngày gửi"), t("Kiểm duyệt")]}
        loading={loading}
        error={error}
        empty={t("Không có đánh giá nào khớp bộ lọc.")}
        hasRows={items.length > 0}
        onRefresh={() => {
          outlet?.refreshSummary();
          void loadReviews();
        }}
        sort={{
          columns: { [t("Ngày gửi")]: "createdAt", [t("Đánh giá")]: "rating", [t("Rủi ro")]: "riskScore" },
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
          itemsLabel: t("đánh giá"),
          onPage: setPage,
          onSize: (size) => {
            setPageSize(size);
            setPage(0);
          },
        }}
      >
        {items.map((item, index) => {
          const badge = INTERACTION_STATUS_BADGE[item.status] ?? {
            label: item.status,
            className: "bg-slate-100 text-slate-700 border-slate-300",
          };
          return (
            <tr key={item.id} data-blog-data-row="" className="hover:bg-blue-50/40 dark:hover:bg-blue-950/15">
              <td className="text-center font-semibold tabular-nums">{page * pageSize + index + 1}</td>
              <td className="font-bold app-text-main whitespace-nowrap">
                {item.reviewerName}
              </td>
              <td className="max-w-[200px]">
                <p className="font-semibold app-text-main truncate">{item.eventTitle}</p>
                {item.organizerName && (
                  <p className="text-[11px] app-text-muted truncate">{item.organizerName}</p>
                )}
              </td>
              <td className="whitespace-nowrap">
                <div className="flex items-center gap-1.5">
                  <StarRating value={item.rating} size="sm" />
                  <span className="font-bold text-xs app-text-main">{item.rating}</span>
                </div>
              </td>
              <td className="max-w-[240px]">
                <p className="app-text-sub line-clamp-2">
                  {item.content || t("Không có bình luận văn bản")}
                </p>
              </td>
              <td><RiskBadge assessment={item.risk} compact showScore preserveIncompleteColor /></td>
              <td className="whitespace-nowrap space-y-1">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.className}`}
                >
                  {t(badge.label)}
                </span>
                {item.pendingReportCount > 0 && (
                  <span className="ml-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900">
                    <FiFlag className="w-3 h-3" />
                    {item.pendingReportCount}
                  </span>
                )}
              </td>
              <td className="whitespace-nowrap text-xs app-text-muted">
                {formatInteractionDate(item.createdAt, i18n?.language)}
              </td>
              <td className="text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => setSelectedReviewId(item.id)}
                  className="blog-management-icon text-brand-primary"
                  title={t("Kiểm duyệt")}
                  aria-label={t("Kiểm duyệt")}
                >
                  <FiShield className="w-4 h-4" aria-hidden="true" />
                </button>
              </td>
            </tr>
          );
        })}
      </InteractionTable>

      {selectedReviewId && (
        <AdminModerationDrawer
          key={selectedReviewId}
          targetType="REVIEW"
          targetId={selectedReviewId}
          onClose={() => setSelectedReviewId(null)}
          onModerated={() => {
            outlet?.refreshSummary();
            void loadReviews();
          }}
        />
      )}
    </div>
  );
};

export default AdminInteractionReviewsPage;
