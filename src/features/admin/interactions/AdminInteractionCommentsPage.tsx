import { useTranslation } from "react-i18next";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { FiFlag, FiShield } from "react-icons/fi";
import { BlogFilterPanel, BlogFilterSearch, BlogFilterSelect } from "@/components/blog/management/BlogManagementTable";
import { FilterChip, FilterChipGroup } from "@/components/common/FilterChip";
import { InteractionTable } from "@/components/interaction/InteractionTable";
import { formatInteractionDate } from "@/components/interaction";
import { getInteractionErrorMessage, interactionApi } from "@/services/interactionApi";
import { PATHS } from "@/routes/paths";
import type { AdminCommentItem } from "@/types/interaction";
import { AdminModerationDrawer } from "./AdminModerationDrawer";
import { RiskBadge } from "@/features/admin/components/RiskBadge";
import { InteractionRiskSelect, type RiskFilterSelection } from "./InteractionRiskSelect";
import {
  INTERACTION_STATUS_BADGE,
  type AdminInteractionsOutletContext,
} from "./adminInteractionHelpers";

type TargetFilter = "" | "BLOG_POST" | "EVENT";
type StatusFilter = "ALL" | "PUBLISHED" | "HIDDEN" | "DELETED";
type SortColumn = "createdAt" | "riskScore";

export const AdminInteractionCommentsPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const outlet = useOutletContext<AdminInteractionsOutletContext | null>();
  const summary = outlet?.summary ?? null;

  const [targetType, setTargetType] = useState<TargetFilter>("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [reportedOnly, setReportedOnly] = useState(false);
  const [riskFilter, setRiskFilter] = useState<RiskFilterSelection>("ALL");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState<SortColumn>("createdAt");
  const [sortDirection, setSortDirection] = useState<"ASC" | "DESC">("DESC");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const [items, setItems] = useState<AdminCommentItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCommentId, setSelectedCommentId] = useState<string | null>(null);

  const latestRequest = useRef(0);
  const loadComments = useCallback(async () => {
    const requestId = ++latestRequest.current;
    setLoading(true);
    setError(null);
    try {
      const res = await interactionApi.adminListComments({
        keyword: appliedKeyword || undefined,
        targetType: targetType || undefined,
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
      setError(getInteractionErrorMessage(err, t("Không thể tải danh sách bình luận.")));
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [t, appliedKeyword, dateFrom, dateTo, page, pageSize, sortBy, sortDirection, reportedOnly, riskFilter, statusFilter, targetType]);

  useEffect(() => {
    void Promise.resolve().then(() => loadComments());
  }, [loadComments]);

  const resetFilters = () => {
    setAppliedKeyword("");
    setDateFrom("");
    setDateTo("");
    setTargetType("");
    setStatusFilter("ALL");
    setReportedOnly(false);
    setRiskFilter("ALL");
    setPage(0);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border app-border app-bg-card p-4 shadow-xs">
          <p className="text-xs font-bold app-text-muted">{t("Tổng bình luận")}</p>
          <p className="mt-1.5 text-xl font-black app-text-main tabular-nums">
            {summary?.totalComments ?? totalItems}
          </p>
        </div>
        <div className="rounded-2xl border app-border app-bg-card p-4 shadow-xs">
          <p className="text-xs font-bold app-text-muted">{t("Công khai")}</p>
          <p className="mt-1.5 text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
            {summary?.publishedComments ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border app-border app-bg-card p-4 shadow-xs">
          <p className="text-xs font-bold app-text-muted">{t("Có báo cáo")}</p>
          <p className="mt-1.5 text-xl font-black text-rose-600 dark:text-rose-400 tabular-nums">
            {summary?.reportedComments ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border app-border app-bg-card p-4 shadow-xs">
          <p className="text-xs font-bold app-text-muted">{t("Đã ẩn")}</p>
          <p className="mt-1.5 text-xl font-black text-amber-600 dark:text-amber-400 tabular-nums">
            {summary?.hiddenComments ?? 0}
          </p>
        </div>
      </div>

      <BlogFilterPanel onClear={resetFilters} dateLabel={t("Ngày gửi bình luận hoặc câu hỏi")}
        onApply={(filters) => {
          setAppliedKeyword(String(filters.get("keyword") ?? "").trim());
          setTargetType(String(filters.get("targetType") ?? "") as TargetFilter);
          setRiskFilter(filters.get("risk") as RiskFilterSelection);
          setDateFrom(String(filters.get("fromDate") ?? ""));
          setDateTo(String(filters.get("toDate") ?? ""));
          setPage(0);
        }}
        chips={
          <div className="flex flex-wrap items-center gap-2">
            <FilterChipGroup label={t("Trạng thái")} value={statusFilter}
              onChange={(value) => { setStatusFilter(value); setPage(0); }}
              options={[
                { value: "ALL", label: t("Tất cả"), count: summary?.totalComments },
                { value: "PUBLISHED", label: t("Công khai"), semanticColor: "success", count: summary?.publishedComments },
                { value: "HIDDEN", label: t("Đã ẩn"), semanticColor: "pending", count: summary?.hiddenComments },
                { value: "DELETED", label: t("Đã xóa"), semanticColor: "draft" },
              ]}
            />
            <FilterChip label={t("Có báo cáo")} count={summary?.reportedComments} selected={reportedOnly} semanticColor="failure"
              onClick={() => { setReportedOnly((previous) => !previous); setPage(0); }} />
          </div>
        }
      >
        <BlogFilterSearch label={t("Tìm nội dung bình luận")} placeholder={t("Tìm nội dung bình luận hoặc câu hỏi...")} />
        <BlogFilterSelect label={t("Nguồn")} aria-label={t("Nguồn nội dung")} name="targetType">
          <option value="">{t("Tất cả")}</option>
          <option value="BLOG_POST">{t("Bài viết Blog")}</option>
          <option value="EVENT">{t("Hỏi đáp")}</option>
        </BlogFilterSelect>
        <InteractionRiskSelect />
      </BlogFilterPanel>

      <InteractionTable<SortColumn>
        label={t("Bình luận và hỏi đáp")}
        columns={[t("Loại"), t("Đối tượng"), t("Người gửi"), t("Nội dung"), t("Rủi ro"), t("Trạng thái"), t("Ngày gửi"), t("Kiểm duyệt")]}
        loading={loading}
        error={error}
        empty={t("Không có bình luận nào khớp bộ lọc.")}
        hasRows={items.length > 0}
        onRefresh={() => {
          outlet?.refreshSummary();
          void loadComments();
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
          itemsLabel: t("bình luận"),
          onPage: setPage,
          onSize: (size) => {
            setPageSize(size);
            setPage(0);
          },
        }}
      >
        {items.map((item, index) => {
          const isBlog = item.targetType === "BLOG_POST";
          const targetTitle = item.targetTitle && item.targetTitle !== item.targetId
            ? item.targetTitle : isBlog ? t("Bài viết Blog") : t("Sự kiện");
          const targetLink = isBlog
            ? item.targetSlug ? PATHS.BLOG_DETAIL(item.targetSlug) : null
            : item.targetTitle && item.targetTitle !== item.targetId ? PATHS.EVENT_DETAIL(encodeURIComponent(item.targetId)) : null;
          const badge = INTERACTION_STATUS_BADGE[item.status] ?? {
            label: item.status,
            className: "bg-slate-100 text-slate-700 border-slate-300",
          };
          return (
            <tr key={item.id} data-blog-data-row="" className="hover:bg-blue-50/40 dark:hover:bg-blue-950/15">
              <td className="text-center font-semibold tabular-nums">{page * pageSize + index + 1}</td>
              <td className="whitespace-nowrap font-semibold app-text-sub">
                {isBlog ? "Blog" : t("Hỏi đáp")}
              </td>
              <td className="max-w-64 app-text-main">
                {targetLink ? (
                  <Link to={targetLink} title={targetTitle} className="block truncate font-bold hover:underline">{targetTitle}</Link>
                ) : <span className="block truncate font-bold" title={targetTitle}>{targetTitle}</span>}
                {item.targetOrganizerName && <p className="truncate text-xs app-text-muted" title={item.targetOrganizerName}>BTC · {item.targetOrganizerName}</p>}
                {item.targetAuthorName && <p className="truncate text-xs app-text-muted" title={item.targetAuthorName}>{t("Tác giả ·")}{" "}{item.targetAuthorName}</p>}
              </td>
              <td className="whitespace-nowrap">
                <span className="font-bold app-text-main">{item.authorName}</span>
                <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 app-text-muted">
                  {item.authorType}
                </span>
              </td>
              <td className="max-w-[260px]">
                <p className="app-text-sub line-clamp-2">{item.content}</p>
              </td>
              <td><RiskBadge assessment={item.risk} compact showScore preserveIncompleteColor /></td>
              <td className="whitespace-nowrap">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.className}`}
                >
                  {t(badge.label)}
                </span>
                {item.pendingReportCount > 0 && (
                  <span className="ml-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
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
                  onClick={() => setSelectedCommentId(item.id)}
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

      {selectedCommentId && (
        <AdminModerationDrawer
          key={selectedCommentId}
          targetType="COMMENT"
          targetId={selectedCommentId}
          onClose={() => setSelectedCommentId(null)}
          onModerated={() => {
            outlet?.refreshSummary();
            void loadComments();
          }}
        />
      )}
    </div>
  );
};

export default AdminInteractionCommentsPage;
