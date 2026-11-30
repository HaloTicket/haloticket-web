import { useTranslation } from "react-i18next";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { FaStar } from "react-icons/fa";
import {
  FiCheckCircle,
  FiFlag,
  FiImage,
  FiMessageSquare,
} from "react-icons/fi";
import { FilterChipGroup } from "@/components/common/FilterChip";
import { BlogFilterPanel, BlogFilterSearch, BlogFilterSelect, BlogRowMenu } from "@/components/blog/management/BlogManagementTable";
import { InteractionTable } from "@/components/interaction/InteractionTable";
import { ReportModal, StarRating, formatInteractionDate, isInteractionNotFoundError } from "@/components/interaction";
import { useHighlightTarget } from "@/hooks/useHighlightTarget";
import { useFocusPagination } from "@/hooks/useFocusPagination";
import { getInteractionErrorMessage, interactionApi } from "@/services/interactionApi";
import { organizerProfileApi } from "@/services/organizerProfileApi";
import { eventApi, type EventApiData } from "@/services/eventApi";
import type {
  MyOrganizationItem,
  OrganizerReviewItem,
  OrganizerReviewSummaryDto,
} from "@/types/interaction";
import { ReviewDetailDrawer } from "./ReviewDetailDrawer";

interface OrganizerReviewsWorkspaceProps {
  lockedEventId?: string;
  lockedEventTitle?: string;
}

type ReplyFilter = "ALL" | "UNREPLIED" | "REPLIED";
type SortChoice = "newest" | "oldest" | "highest" | "lowest";

export const OrganizerReviewsWorkspace: React.FC<OrganizerReviewsWorkspaceProps> = ({
  lockedEventId,
  lockedEventTitle,
}) => {
  const { t, i18n } = useTranslation();
  const isLocked = Boolean(lockedEventId);

  const [organizations, setOrganizations] = useState<MyOrganizationItem[]>([]);
  const [myEvents, setMyEvents] = useState<EventApiData[]>([]);
  const [filterOrganizerId, setFilterOrganizerId] = useState("");
  const [selectedOrganizerId, setSelectedOrganizerId] = useState("");
  const [selectedEventId, setSelectedEventId] = useState("");

  const [replyFilter, setReplyFilter] = useState<ReplyFilter>("ALL");
  const [ratingFilter, setRatingFilter] = useState<string>("");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortChoice, setSortChoice] = useState<SortChoice>("newest");
  const sortBy = sortChoice === "highest" || sortChoice === "lowest" ? "rating" : "createdAt";
  const sortDirection: "ASC" | "DESC" =
    sortChoice === "oldest" || sortChoice === "lowest" ? "ASC" : "DESC";
  const [pageSize, setPageSize] = useState(10);

  const [summary, setSummary] = useState<OrganizerReviewSummaryDto | null>(null);
  const [reviews, setReviews] = useState<OrganizerReviewItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeReview, setActiveReview] = useState<OrganizerReviewItem | null>(null);
  const [reportReview, setReportReview] = useState<OrganizerReviewItem | null>(null);
  const { search } = useLocation();
  const targetReviewId = new URLSearchParams(search).get("reviewId")?.trim() || null;
  const focusReply = new URLSearchParams(search).get("reply") === "1";
  const openedFromParamRef = useRef<string | null>(null);
  const {
    page,
    setPage,
    focusUnavailable,
    getFocusId,
    syncResolvedPage,
    markFocusUnavailable,
    consumeSkipNextLoad,
  } = useFocusPagination({ focusId: targetReviewId, scopeKey: lockedEventId ?? "scoped" });
  const reviewHighlight = useHighlightTarget({
    targetId: targetReviewId,
    domIdPrefix: "review-",
    ready: !loading && !error,
    itemIds: reviews.map((rev) => rev.id),
  });

  useEffect(() => {
    if (isLocked) return;
    let active = true;
    void Promise.resolve().then(async () => {
      const [orgsRes, eventsRes] = await Promise.allSettled([
        organizerProfileApi.getMyOrganizations(),
        eventApi.getMyEvents(),
      ]);
      if (!active) return;
      if (orgsRes.status === "fulfilled") setOrganizations(orgsRes.value);
      if (eventsRes.status === "fulfilled") setMyEvents(eventsRes.value);
    });
    return () => {
      active = false;
    };
  }, [isLocked]);

  const filteredEventOptions = useMemo(() => {
    if (!filterOrganizerId) return myEvents;
    return myEvents.filter((ev) => {
      const primaryOrgId =
        (ev as { primaryOrganizerId?: string }).primaryOrganizerId ||
        (ev.organizer as { id?: string } | undefined)?.id;
      return !primaryOrgId || primaryOrgId === filterOrganizerId;
    });
  }, [myEvents, filterOrganizerId]);

  const latestRequest = useRef(0);
  const loadReviews = useCallback(async () => {
    const requestId = ++latestRequest.current;
    const focusId = getFocusId();
    let fellBack = false;
    setLoading(true);
    setError(null);
    const replyStatus = replyFilter === "ALL" ? undefined : replyFilter;
    const rating = ratingFilter ? Number(ratingFilter) : undefined;
    const baseQuery = {
      rating,
      replyStatus,
      keyword: appliedKeyword || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      sortBy,
      sortDirection,
      pageSize,
    };

    try {
      const fetchList = (queryPage: number, queryFocusId?: string) => (
        lockedEventId
          ? interactionApi.getOrganizerEventReviews(lockedEventId, {
              ...baseQuery,
              ...(queryFocusId ? { focusId: queryFocusId } : {}),
              page: queryPage,
            })
          : interactionApi.getOrganizerScopedReviews({
              organizerId: selectedOrganizerId || undefined,
              eventId: selectedEventId || undefined,
              ...baseQuery,
              ...(queryFocusId ? { focusId: queryFocusId } : {}),
              page: queryPage,
            })
      );

      const [sumRes, listRes] = await Promise.all([
        interactionApi.getOrganizerReviewSummary({
          organizerId: isLocked ? undefined : selectedOrganizerId || undefined,
          eventId: lockedEventId || selectedEventId || undefined,
        }),
        fetchList(page, focusId).catch(async (err) => {
          if (focusId && isInteractionNotFoundError(err)) {
            fellBack = true;
            const fallback = await fetchList(0);
            if (requestId === latestRequest.current) {
              markFocusUnavailable(page, true);
            }
            return fallback;
          }
          throw err;
        }),
      ]);
      if (requestId !== latestRequest.current) return;
      const total = listRes?.totalItems ?? 0;
      if (focusId && !fellBack) {
        syncResolvedPage(listRes?.page, page);
      } else if (!fellBack) {
        const lastPage = Math.max(0, Math.ceil(total / pageSize) - 1);
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }
      }
      setSummary(sumRes);
      const nextItems = Array.isArray(listRes?.items) ? listRes.items : [];
      setReviews(nextItems);
      setTotalItems(total);
      const matchedFromParam = targetReviewId ? nextItems.find((item) => item.id === targetReviewId) ?? null : null;
      if (matchedFromParam && openedFromParamRef.current !== targetReviewId) {
        openedFromParamRef.current = targetReviewId;
        setActiveReview(matchedFromParam);
      } else {
        setActiveReview((prev) =>
          prev ? nextItems.find((item) => item.id === prev.id) ?? null : null,
        );
      }
    } catch (err) {
      if (requestId !== latestRequest.current) return;
      setError(getInteractionErrorMessage(err, t("Không thể tải danh sách đánh giá.")));
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [
    t,
    appliedKeyword,
    dateFrom,
    dateTo,
    getFocusId,
    isLocked,
    lockedEventId,
    markFocusUnavailable,
    page,
    pageSize,
    ratingFilter,
    replyFilter,
    selectedEventId,
    selectedOrganizerId,
    setPage,
    sortBy,
    sortDirection,
    syncResolvedPage,
    targetReviewId,
  ]);

  useEffect(() => {
    if (consumeSkipNextLoad(page)) return;
    void Promise.resolve().then(() => loadReviews());
  }, [loadReviews, consumeSkipNextLoad, page]);

  const scopeSummaryCount = summary?.totalReviews ?? 0;

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border app-border app-bg-card p-4 shadow-xs">
          <p className="text-xs font-bold app-text-muted">{t("Điểm trung bình")}</p>
          <div className="mt-1.5 flex items-center gap-1.5">
            <FaStar className="w-4 h-4 text-amber-400" />
            <span className="text-xl font-black app-text-main">
              {summary?.averageRating !== null && summary?.averageRating !== undefined
                ? summary.averageRating.toFixed(1)
                : t("Chưa có")}
            </span>
          </div>
          {lockedEventTitle && (
            <p className="mt-1 text-[11px] app-text-muted truncate">{lockedEventTitle}</p>
          )}
        </div>

        <div className="rounded-2xl border app-border app-bg-card p-4 shadow-xs">
          <p className="text-xs font-bold app-text-muted">{t("Tổng đánh giá")}</p>
          <p className="mt-1.5 text-xl font-black app-text-main tabular-nums">
            {summary?.totalReviews ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border app-border app-bg-card p-4 shadow-xs">
          <p className="text-xs font-bold app-text-muted">{t("Chưa phản hồi")}</p>
          <p className="mt-1.5 text-xl font-black text-amber-600 dark:text-amber-400 tabular-nums">
            {summary?.unrepliedCount ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border app-border app-bg-card p-4 shadow-xs">
          <p className="text-xs font-bold app-text-muted">{t("Tỷ lệ phản hồi")}</p>
          <p className="mt-1.5 text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
            {summary ? `${summary.replyRate.toFixed(0)}%` : "0%"}
          </p>
        </div>
      </div>

      {/* Filters & Scope Controls */}
      <BlogFilterPanel dateLabel={t("Ngày gửi đánh giá")}
        onApply={(filters) => {
          setSelectedOrganizerId(String(filters.get("organizer") ?? ""));
          setSelectedEventId(String(filters.get("event") ?? ""));
          setRatingFilter(String(filters.get("rating") ?? ""));
          setAppliedKeyword(String(filters.get("keyword") ?? "").trim());
          setDateFrom(String(filters.get("fromDate") ?? ""));
          setDateTo(String(filters.get("toDate") ?? ""));
          setPage(0);
        }}
        onClear={() => {
          setFilterOrganizerId("");
          setSelectedOrganizerId("");
          setSelectedEventId("");
          setRatingFilter("");
          setAppliedKeyword("");
          setDateFrom("");
          setDateTo("");
          setReplyFilter("ALL");
          setPage(0);
        }}
        chips={
          <FilterChipGroup label={t("Trạng thái phản hồi")} value={replyFilter}
            onChange={(value) => { setReplyFilter(value); setPage(0); }}
            options={[
              { value: "ALL", label: t("Tất cả"), count: scopeSummaryCount },
              { value: "UNREPLIED", label: t("Chưa phản hồi"), count: summary?.unrepliedCount ?? 0, semanticColor: "pending" },
              { value: "REPLIED", label: t("Đã phản hồi"), count: summary?.repliedCount ?? 0, semanticColor: "success" },
            ]}
          />
        }
      >
        <BlogFilterSearch label={t("Tìm nội dung đánh giá")} placeholder={t("Tìm nội dung đánh giá...")} />
        {!isLocked && (
          <>
            <BlogFilterSelect label={t("Ban tổ chức")} aria-label={t("Phạm vi Ban tổ chức")} name="organizer"
              onChange={(event) => {
                const eventFilter = event.currentTarget.form?.elements.namedItem("event");
                if (eventFilter instanceof HTMLSelectElement) eventFilter.value = "";
                setFilterOrganizerId(event.target.value);
              }}>
              <option value="">{t("Tất cả")}</option>
              {organizations.map((org) => {
                const hasSameName = organizations.some((other) => other.id !== org.id && other.name === org.name);
                return <option key={org.id} value={org.id}>
                  {hasSameName ? `${org.name} · /${org.slug || org.id}` : org.name}
                </option>;
              })}
            </BlogFilterSelect>
            <BlogFilterSelect key={filterOrganizerId} label={t("Sự kiện")} aria-label={t("Lọc theo sự kiện")} name="event">
              <option value="">{t("Tất cả")}</option>
              {filteredEventOptions.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}
            </BlogFilterSelect>
          </>
        )}
        <BlogFilterSelect label={t("Số sao")} aria-label={t("Lọc theo số sao")} name="rating">
          <option value="">{t("Tất cả")}</option>
          {[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{t("{{count}} sao", { count: rating })}</option>)}
        </BlogFilterSelect>
      </BlogFilterPanel>

      {focusUnavailable ? (
        <div role="status" className="rounded-xl border app-border app-bg-card px-4 py-2.5 text-xs app-text-muted">
          {t("Nội dung được liên kết đã bị xóa hoặc bị ẩn.")}
        </div>
      ) : reviewHighlight.notFound && (
        <div role="status" className="rounded-xl border app-border app-bg-card px-4 py-2.5 text-xs app-text-muted">
          {t("Đánh giá được liên kết hiện không nằm trong trang này hoặc đã bị xóa.")}
        </div>
      )}

      {/* Reviews Table */}
      <InteractionTable
        label={t("Đánh giá và phản hồi")}
        columns={[...(isLocked ? [] : [t("Sự kiện / BTC")]), t("Khách hàng"), t("Đánh giá"), t("Nội dung"), t("Phản hồi BTC"), t("Ngày gửi"), t("Thao tác")]}
        loading={loading}
        error={error}
        empty={t("Chưa có đánh giá nào")}
        hasRows={reviews.length > 0}
        onRefresh={() => void loadReviews()}
        sort={{
          columns: { [t("Ngày gửi")]: "createdAt", [t("Đánh giá")]: "rating" },
          active: sortBy,
          direction: sortDirection,
          onSort: (column) => {
            const ascending = sortBy === column && sortDirection === "DESC";
            setSortChoice(column === "rating" ? (ascending ? "lowest" : "highest") : (ascending ? "oldest" : "newest"));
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
        {reviews.map((rev, index) => (
          <tr
            key={rev.id}
            id={`review-${rev.id}`}
            data-blog-data-row=""
            data-highlighted={reviewHighlight.isHighlighted(rev.id) ? "true" : undefined}
            className={`hover:bg-blue-50/40 dark:hover:bg-blue-950/15 ${
              reviewHighlight.isHighlighted(rev.id) ? "bg-blue-50/80 ring-2 ring-inset ring-blue-500 dark:bg-blue-950/40" : ""
            }`}
          >
            <td className="text-center font-semibold tabular-nums">{page * pageSize + index + 1}</td>
            {!isLocked && (
              <td className="max-w-[200px]">
                <p className="font-bold app-text-main truncate">{rev.eventTitle}</p>
                {rev.organizerName && (
                  <p className="text-[11px] app-text-muted truncate">{rev.organizerName}</p>
                )}
              </td>
            )}
            <td className="whitespace-nowrap">
              <p className="font-bold app-text-main">{rev.reviewerName}</p>
              {rev.attendanceVerified && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                  <FiCheckCircle className="w-3 h-3" />
                  {t("Đã check-in")}
                </span>
              )}
            </td>
            <td className="whitespace-nowrap">
              <div className="flex items-center gap-1.5">
                <StarRating value={rev.rating} size="sm" />
                <span className="text-xs font-bold app-text-main">{rev.rating}</span>
              </div>
            </td>
            <td className="max-w-[260px]">
              <p className="app-text-sub line-clamp-2">
                {rev.content || t("Không có bình luận văn bản")}
              </p>
              {rev.media?.length > 0 && (
                <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                  <FiImage className="w-3 h-3" />
                  {rev.media.length}{" "}{t("ảnh")}
                </span>
              )}
            </td>
            <td className="whitespace-nowrap">
              {rev.replied ? (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900">
                  {t("Đã phản hồi")}
                </span>
              ) : (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900">
                  {t("Chưa phản hồi")}
                </span>
              )}
            </td>
            <td className="whitespace-nowrap text-xs app-text-muted">
              {formatInteractionDate(rev.createdAt, i18n?.language)}
            </td>
            <td className="text-right whitespace-nowrap">
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveReview(rev)}
                  className="blog-management-icon text-brand-primary"
                  title={rev.replied ? t("Chi tiết") : t("Phản hồi")}
                  aria-label={rev.replied ? t("Chi tiết") : t("Phản hồi")}
                >
                  <FiMessageSquare className="w-4 h-4" aria-hidden="true" />
                </button>
                <BlogRowMenu>
                  <button type="button" onClick={() => setReportReview(rev)} className="blog-management-action">
                    <FiFlag className="w-4 h-4" aria-hidden="true" />
                    {t("Báo cáo đánh giá")}
                  </button>
                </BlogRowMenu>
              </div>
            </td>
          </tr>
        ))}
      </InteractionTable>

      {activeReview && (
        <ReviewDetailDrawer
          key={activeReview.id}
          review={activeReview}
          focusReply={focusReply && activeReview.id === targetReviewId}
          onClose={() => setActiveReview(null)}
          onChanged={() => void loadReviews()}
          onReport={(item) => setReportReview(item)}
        />
      )}

      {reportReview && (
        <ReportModal
          open
          targetType="REVIEW"
          targetId={reportReview.id}
          targetPreview={reportReview.content || `${reportReview.rating}★ - ${reportReview.reviewerName}`}
          onClose={() => setReportReview(null)}
        />
      )}
    </div>
  );
};

export default OrganizerReviewsWorkspace;
