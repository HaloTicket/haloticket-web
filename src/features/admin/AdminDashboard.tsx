import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  CalendarCheck2,
  ClipboardList,
  FileText,
  MapPin,
  RefreshCw,
  ShoppingBag,
  Tag,
  Wallet,
} from "lucide-react";
import { PATHS } from "@/routes/paths";
import { getLocale } from "@/i18n";
import { aiApi } from "@/services/aiApi";
import { eventApi } from "@/services/eventApi";
import { venueApi } from "@/services/venueApi";
import { blogManagementApi } from "@/services/blogManagementApi";
import { payoutApi } from "@/services/payoutApi";
import { adminReconciliationApi, type PaidWithoutTicketsItem, type PaymentExceptionItem, type ReconciliationSummary } from "@/services/adminReconciliationApi";
import { adminUserApi, type AdminAuditItem } from "@/services/adminUserApi";
import { getCachedUserProfile } from "@/services/userApi";
import { getAiErrorMessage } from "@/utils/aiErrors";
import { normalizeApprovalList, type ApprovalListRecord } from "@/features/admin/events/eventApprovalListUtils";
import { BlogRefresh } from "@/components/blog/management/BlogManagementTable";
import { PinnedReports } from "@/features/admin/components/PinnedReports";
import { DashboardWelcomeBanner } from "@/features/admin/dashboard/DashboardWelcomeBanner";
import { DashboardMetricCard, DashboardSection } from "@/features/admin/dashboard/DashboardMetricCard";
import { DashboardAlertSection } from "@/features/admin/dashboard/DashboardAlertSection";
import { ModerationQueueCard } from "@/features/admin/dashboard/ModerationQueueCard";
import { SystemHealthCard } from "@/features/admin/dashboard/SystemHealthCard";
import { SesiScanAgreementCard } from "@/features/admin/dashboard/SesiScanAgreementCard";
import { RecentActivityCard } from "@/features/admin/dashboard/RecentActivityCard";
import {
  buildDashboardAlerts,
  buildRecentActivities,
  formatVnd,
  sortPendingEventsForQueue,
  sortPendingPostsForQueue,
} from "@/features/admin/dashboard/dashboardUtils";
import "@/components/blog/management/blogManagement.css";
import "@/features/admin/dashboard/adminDashboard.css";
import type { AdminPayoutRow } from "@/types";
import type {
  AiRiskScoreResponse,
  AttentionResponse,
  DashboardKpis,
  DashboardSummaryResponse,
  SystemServiceStatus,
} from "@/types/ai";
import type { BlogManagePost, BlogModerationItem } from "@/types/blog";

const RISK_BATCH_SIZE = 30;

function readAdminName(): string {
  const profile = getCachedUserProfile();
  return profile?.fullName?.trim() || profile?.email?.split("@")[0] || "Admin HaloTicket";
}

function settledValue<T>(result: PromiseSettledResult<T>): T | null {
  return result.status === "fulfilled" ? result.value : null;
}

/**
 * Trang tổng quan hệ thống HaloTicket Admin (`/admin/dashboard`).
 * Trung tâm điều hành gồm 8 khu vực theo bố cục chuẩn:
 * 1. Tiêu đề + Làm mới
 * 2. Banner chào mừng + Tóm tắt AI theo yêu cầu
 * 3. Công việc chờ xử lý
 * 4. Hoạt động hệ thống
 * 5. Cần chú ý
 * 6. Yêu cầu kiểm duyệt & Sức khỏe hệ thống
 * 7. Đồng thuận SesiScan & Hoạt động gần đây
 * 8. Báo cáo đã ghim
 */
export const AdminDashboard: React.FC = () => {
  const { t, i18n } = useTranslation();
  const locale = getLocale();
  const [adminName, setAdminName] = useState<string>(readAdminName);
  const [refreshNonce, setRefreshNonce] = useState(0);

  // 1. Tóm tắt AI (chỉ gọi khi Admin bấm nút)
  const [summary, setSummary] = useState<DashboardSummaryResponse | null>(null);
  const [summaryState, setSummaryState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [summaryError, setSummaryError] = useState<string | null>(null);

  // 2. KPI tổng quan từ /admin/dashboard/kpis
  const [kpis, setKpis] = useState<DashboardKpis | null>(null);
  const [kpiState, setKpiState] = useState<"loading" | "ready" | "error">("loading");

  // 3. Sức khỏe hệ thống từ /admin/system-health (dùng chung cho Banner, Sức khỏe hệ thống và Cảnh báo)
  const [services, setServices] = useState<SystemServiceStatus[] | null>(null);
  const [servicesState, setServicesState] = useState<"loading" | "ready" | "error">("loading");

  // 4. Sự kiện chờ duyệt & điểm rủi ro SesiScan
  const [allApprovalEvents, setAllApprovalEvents] = useState<ApprovalListRecord[]>([]);
  const [eventsState, setEventsState] = useState<"loading" | "ready" | "error">("loading");
  const [riskMap, setRiskMap] = useState<Record<string, AiRiskScoreResponse>>({});
  const [riskState, setRiskState] = useState<"idle" | "loading" | "ready" | "error">("idle");

  // 5. Bài viết chờ kiểm duyệt
  const [pendingPosts, setPendingPosts] = useState<BlogModerationItem[]>([]);
  const [postsTotal, setPostsTotal] = useState<number | null>(null);
  const [postsState, setPostsState] = useState<"loading" | "ready" | "error">("loading");

  // 6. Tài chính rút tiền & Địa điểm
  const [pendingPayoutsCount, setPendingPayoutsCount] = useState<number | null>(null);
  const [payoutsList, setPayoutsList] = useState<AdminPayoutRow[]>([]);
  const [payoutsLoading, setPayoutsLoading] = useState(true);

  const [venuesCount, setVenuesCount] = useState<number | null>(null);
  const [venuesLoading, setVenuesLoading] = useState(true);

  // 7. Cần chú ý & Đối soát
  const [reconSummary, setReconSummary] = useState<ReconciliationSummary | null>(null);
  const [openExceptions, setOpenExceptions] = useState<PaymentExceptionItem[] | null>(null);
  const [paidWithoutTickets, setPaidWithoutTickets] = useState<PaidWithoutTicketsItem[] | null>(null);
  const [attention, setAttention] = useState<AttentionResponse | null>(null);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [alertsError, setAlertsError] = useState(false);
  const [unavailableAlertSources, setUnavailableAlertSources] = useState<string[]>([]);

  // 8. Hoạt động quản trị gần đây
  const [recentBlogPosts, setRecentBlogPosts] = useState<BlogManagePost[]>([]);
  const [resolvedExceptions, setResolvedExceptions] = useState<PaymentExceptionItem[]>([]);
  const [userAudits, setUserAudits] = useState<AdminAuditItem[]>([]);
  const [activityState, setActivityState] = useState<"loading" | "ready" | "error">("loading");

  const [isRefreshing, setIsRefreshing] = useState(false);

  const kpiVersion = useRef(0);
  const healthVersion = useRef(0);
  const eventsVersion = useRef(0);
  const postsVersion = useRef(0);
  const alertsVersion = useRef(0);
  const activityVersion = useRef(0);
  const workCountsVersion = useRef(0);

  // Đồng bộ tên Admin nếu hồ sơ cập nhật sau khi mount
  useEffect(() => {
    const syncName = () => setAdminName(readAdminName());
    window.addEventListener("user-updated", syncName);
    window.addEventListener("auth-changed", syncName);
    return () => {
      window.removeEventListener("user-updated", syncName);
      window.removeEventListener("auth-changed", syncName);
    };
  }, []);

  const loadKpis = useCallback(async () => {
    const ver = ++kpiVersion.current;
    setKpiState("loading");
    try {
      const data = await aiApi.getDashboardKpis();
      if (ver !== kpiVersion.current) return;
      setKpis(data);
      setKpiState("ready");
    } catch (err) {
      if (ver !== kpiVersion.current) return;
      console.error("Failed to load dashboard KPIs:", err);
      setKpiState("error");
    }
  }, []);

  const loadSystemHealth = useCallback(async () => {
    const ver = ++healthVersion.current;
    setServicesState("loading");
    try {
      const data = await aiApi.getSystemHealth();
      if (ver !== healthVersion.current) return;
      setServices(data);
      setServicesState("ready");
    } catch {
      if (ver !== healthVersion.current) return;
      setServices(null);
      setServicesState("error");
    }
  }, []);

  const loadEventsAndRisk = useCallback(async () => {
    const ver = ++eventsVersion.current;
    setEventsState("loading");
    try {
      const raw = await eventApi.getApprovalEvents("ALL");
      if (ver !== eventsVersion.current) return;
      const normalized = normalizeApprovalList(Array.isArray(raw) ? raw : []);
      setAllApprovalEvents(normalized.events);
      setEventsState("ready");

      const pendingIds = normalized.events
        .filter((ev) => {
          const st = String(ev.eventApprovalStatus || "").toUpperCase();
          return st === "PENDING" || st === "UPDATE_PENDING";
        })
        .map((ev) => String(ev.id));

      if (pendingIds.length === 0) {
        setRiskMap({});
        setRiskState("idle");
        return;
      }

      setRiskState("loading");
      try {
        const merged: Record<string, AiRiskScoreResponse> = {};
        for (let start = 0; start < pendingIds.length; start += RISK_BATCH_SIZE) {
          const batch = await aiApi.getRiskBatch(pendingIds.slice(start, start + RISK_BATCH_SIZE));
          if (ver !== eventsVersion.current) return;
          for (const [id, assessment] of Object.entries(batch.assessments)) {
            if (Number.isFinite(assessment?.risk_score)) merged[id] = assessment;
          }
        }
        setRiskMap(merged);
        setRiskState("ready");
      } catch {
        if (ver !== eventsVersion.current) return;
        setRiskMap({});
        setRiskState("error");
      }
    } catch {
      if (ver !== eventsVersion.current) return;
      setEventsState("error");
    }
  }, []);

  const loadPendingPosts = useCallback(async () => {
    const ver = ++postsVersion.current;
    setPostsState("loading");
    try {
      const page = await blogManagementApi.adminModerationQueue({
        direction: "asc",
        page: 0,
        size: 20,
      });
      if (ver !== postsVersion.current) return;
      setPendingPosts(page.content);
      setPostsTotal(page.totalElements);
      setPostsState("ready");
    } catch {
      if (ver !== postsVersion.current) return;
      setPostsState("error");
    }
  }, []);

  const loadWorkCounts = useCallback(async () => {
    const ver = ++workCountsVersion.current;
    setPayoutsLoading(true);
    setVenuesLoading(true);

    const [queueRes, venuesRes] = await Promise.allSettled([
      payoutApi.getAdminPayoutQueue(),
      venueApi.getVenues(),
    ]);
    if (ver !== workCountsVersion.current) return;

    if (queueRes.status === "fulfilled") {
      setPayoutsList(queueRes.value);
      setPendingPayoutsCount(queueRes.value.filter((p) => p.status === "PENDING").length);
    } else {
      try {
        const pendingOnly = await payoutApi.getPendingPayouts();
        if (ver !== workCountsVersion.current) return;
        setPendingPayoutsCount(pendingOnly.length);
      } catch {
        if (ver !== workCountsVersion.current) return;
        setPendingPayoutsCount(null);
      }
    }
    setPayoutsLoading(false);

    if (venuesRes.status === "fulfilled" && Array.isArray(venuesRes.value)) {
      setVenuesCount(venuesRes.value.length);
    } else {
      setVenuesCount(null);
    }
    setVenuesLoading(false);
  }, []);

  const loadAlerts = useCallback(async () => {
    const ver = ++alertsVersion.current;
    setAlertsLoading(true);
    setAlertsError(false);

    const [summaryRes, exceptionsRes, paidRes, attentionRes] = await Promise.allSettled([
      adminReconciliationApi.getSummary(),
      adminReconciliationApi.getExceptions({ status: "OPEN", page: 0, size: 10 }),
      adminReconciliationApi.getPaidWithoutTickets(),
      aiApi.getAttention(),
    ]);

    if (ver !== alertsVersion.current) return;

    const recon = settledValue(summaryRes);
    const exceptionsPage = settledValue(exceptionsRes);
    const paidList = settledValue(paidRes);
    const attn = settledValue(attentionRes);

    setReconSummary(recon);
    setOpenExceptions(exceptionsPage ? exceptionsPage.items : null);
    setPaidWithoutTickets(paidList ? paidList.items : null);
    setAttention(attn);

    const missingSources: string[] = [];
    if (exceptionsRes.status === "rejected" && attentionRes.status === "rejected") {
      missingSources.push(t("ai.attn.source.late_payments"));
    }
    if (paidRes.status === "rejected" && attentionRes.status === "rejected") {
      missingSources.push(t("ai.attn.source.paid_without_tickets"));
    }
    setUnavailableAlertSources(missingSources);

    const allFailed =
      summaryRes.status === "rejected" &&
      exceptionsRes.status === "rejected" &&
      paidRes.status === "rejected" &&
      attentionRes.status === "rejected";
    setAlertsError(allFailed);
    setAlertsLoading(false);
  }, [t]);

  const loadRecentActivities = useCallback(async () => {
    const ver = ++activityVersion.current;
    setActivityState("loading");

    const [postsRes, resolvedRes, userAuditRes] = await Promise.allSettled([
      blogManagementApi.adminListPosts({ page: 0, size: 10, sort: "updatedAt", direction: "desc" }),
      adminReconciliationApi.getExceptions({ status: "RESOLVED", page: 0, size: 5 }),
      adminUserApi.getAudit({ page: 1, size: 8 }),
    ]);

    if (ver !== activityVersion.current) return;

    const postsPage = settledValue(postsRes);
    const resolvedPage = settledValue(resolvedRes);
    const userAuditPage = settledValue(userAuditRes);

    setRecentBlogPosts(postsPage?.content ?? []);
    setResolvedExceptions(resolvedPage?.items ?? []);
    setUserAudits(userAuditPage?.content ?? []);

    const allFailed =
      postsRes.status === "rejected" &&
      resolvedRes.status === "rejected" &&
      userAuditRes.status === "rejected";
    setActivityState(allFailed ? "error" : "ready");
  }, []);

  const loadAllNonAiData = useCallback(async () => {
    setIsRefreshing(true);
    await Promise.allSettled([
      loadKpis(),
      loadSystemHealth(),
      loadEventsAndRisk(),
      loadPendingPosts(),
      loadWorkCounts(),
      loadAlerts(),
      loadRecentActivities(),
    ]);
    setIsRefreshing(false);
  }, [
    loadAlerts,
    loadEventsAndRisk,
    loadKpis,
    loadPendingPosts,
    loadRecentActivities,
    loadSystemHealth,
    loadWorkCounts,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadAllNonAiData();
    }, 0);
    const onApprovalUpdated = () => {
      void Promise.allSettled([loadKpis(), loadEventsAndRisk()]);
    };
    window.addEventListener("approval-events-updated", onApprovalUpdated);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("approval-events-updated", onApprovalUpdated);
    };
  }, [loadAllNonAiData, loadEventsAndRisk, loadKpis]);

  const handleRefresh = () => {
    setRefreshNonce((n) => n + 1);
    void loadAllNonAiData();
  };

  /** Yêu cầu AI tạo đoạn tóm tắt chỉ khi Admin bấm nút (không bao giờ tự động gọi). */
  const createSummary = async (refresh: boolean) => {
    setSummaryState("loading");
    setSummaryError(null);
    try {
      const lang = i18n.language.startsWith("en") ? "en" : "vi";
      const result = await aiApi.getDashboardSummary(lang, refresh);
      setSummary(result);
      setSummaryState("ready");
    } catch (err) {
      setSummaryError(getAiErrorMessage(err));
      setSummaryState("error");
    }
  };

  // Dữ liệu đã sắp xếp cho hàng đợi kiểm duyệt
  const sortedPendingEvents = useMemo(
    () => sortPendingEventsForQueue(allApprovalEvents, riskMap),
    [allApprovalEvents, riskMap],
  );
  const sortedPendingPosts = useMemo(
    () => sortPendingPostsForQueue(pendingPosts),
    [pendingPosts],
  );

  // Số liệu Công việc chờ xử lý
  const pendingEventsCount = useMemo(() => {
    if (kpis) return kpis.pending_events ? kpis.pending_events.total : null;
    if (eventsState === "ready") return sortedPendingEvents.length;
    return null;
  }, [kpis, eventsState, sortedPendingEvents.length]);

  const pendingEventsLink = useMemo(() => {
    const newCount =
      kpis?.pending_events?.pending ??
      sortedPendingEvents.filter((e) => e.eventApprovalStatus === "PENDING").length;
    const updateCount =
      kpis?.pending_events?.update_pending ??
      sortedPendingEvents.filter((e) => e.eventApprovalStatus === "UPDATE_PENDING").length;
    if (newCount > 0 && updateCount === 0) return `${PATHS.ADMIN_EVENTS_APPROVAL}?status=PENDING`;
    if (updateCount > 0 && newCount === 0) return `${PATHS.ADMIN_EVENTS_APPROVAL}?status=UPDATE_PENDING`;
    return PATHS.ADMIN_EVENTS_APPROVAL;
  }, [kpis, sortedPendingEvents]);

  const pendingResaleCount = kpis?.resale_pending ? kpis.resale_pending.count : null;

  // Số liệu Hoạt động hệ thống
  const liveEventsCount = kpis?.live_events ?? null;
  const orders7dCount = kpis?.transactions_7d ? kpis.transactions_7d.orders_total : null;
  const revenue7dText = formatVnd(kpis?.transactions_7d?.revenue_total, locale);

  // Số liệu Cần chú ý (giữ tách biệt hoàn toàn, không cộng gộp khác loại)
  const latePaymentsCount =
    reconSummary?.openExceptions !== undefined
      ? reconSummary.openExceptions
      : (kpis?.late_payments_open ?? null);
  const paidWithoutTicketsCount =
    reconSummary?.paidWithoutTickets !== undefined
      ? reconSummary.paidWithoutTickets
      : (kpis?.paid_without_tickets ?? null);
  const stockDiscrepanciesCount =
    reconSummary?.stockDiscrepancies !== undefined
      ? reconSummary.stockDiscrepancies
      : (kpis?.stock_discrepancies ?? null);

  // Đồng bộ nguồn dịch vụ cho Health Card: ưu tiên /admin/system-health, dự phòng nếu KPI có services
  const effectiveServices = useMemo<SystemServiceStatus[] | null>(() => {
    if (services && services.length > 0) return services;
    return null;
  }, [services]);

  const effectiveReconSummary = useMemo<ReconciliationSummary | null>(() => {
    if (reconSummary) return reconSummary;
    if (
      latePaymentsCount !== null ||
      paidWithoutTicketsCount !== null ||
      stockDiscrepanciesCount !== null
    ) {
      return {
        openExceptions: latePaymentsCount,
        paidWithoutTickets: paidWithoutTicketsCount,
        stockDiscrepancies: stockDiscrepanciesCount,
      };
    }
    return null;
  }, [reconSummary, latePaymentsCount, paidWithoutTicketsCount, stockDiscrepanciesCount]);

  const alertData = useMemo(
    () =>
      buildDashboardAlerts({
        reconciliationSummary: effectiveReconSummary,
        openExceptions,
        paidWithoutTickets,
        attention,
        systemHealth: effectiveServices,
        t,
        unavailableSources: unavailableAlertSources,
      }),
    [
      effectiveReconSummary,
      openExceptions,
      paidWithoutTickets,
      attention,
      effectiveServices,
      t,
      unavailableAlertSources,
    ],
  );

  const recentActivities = useMemo(
    () =>
      buildRecentActivities({
        approvalEvents: allApprovalEvents,
        blogPosts: recentBlogPosts,
        payouts: payoutsList,
        resolvedExceptions,
        userAudits,
        t,
      }),
    [allApprovalEvents, recentBlogPosts, payoutsList, resolvedExceptions, userAudits, t],
  );

  const downSources = Object.entries(kpis?.sources ?? {})
    .filter(([, status]) => status !== "ok")
    .map(([name]) => name);

  const countText = (value: number | null) =>
    typeof value === "number" && Number.isFinite(value) ? value.toLocaleString(locale) : null;

  const pendingTone = (value: number | null) =>
    typeof value === "number" && value > 0
      ? "text-amber-600 dark:text-amber-400"
      : "app-text-main";

  return (
    <div className="blog-management-workspace admin-dashboard-workspace min-w-0 space-y-5 pb-8">
      {/* 1. Tiêu đề trang và nút Làm mới */}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="blog-management-page-title">{t("Tổng quan hệ thống")}</h1>
          <p className="text-sm app-text-muted">
            {t("Theo dõi hoạt động và tình trạng vận hành HaloTicket.")}
          </p>
        </div>
        <div className="ml-auto flex shrink-0 items-center">
          <BlogRefresh loading={isRefreshing} onRefresh={handleRefresh} />
        </div>
      </header>

      {/* 2. Banner chào mừng & tóm tắt AI theo yêu cầu */}
      <DashboardWelcomeBanner
        adminName={adminName}
        services={effectiveServices}
        servicesState={servicesState}
        summary={summary}
        summaryState={summaryState}
        summaryError={summaryError}
        onGenerateSummary={(refresh) => void createSummary(refresh)}
      />

      {/* Báo lỗi KPI nếu toàn bộ request KPI lỗi */}
      {kpiState === "error" && !kpis && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-300 bg-rose-50 p-3.5 text-xs font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <span>{t("ai.dash.kpiError")}</span>
          <button
            type="button"
            onClick={() => void loadKpis()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-rose-400 px-3 py-1 font-bold hover:bg-rose-100 dark:hover:bg-rose-900/40"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            <span>{t("ai.action.retry")}</span>
          </button>
        </div>
      )}

      {/* 3. Công việc chờ xử lý */}
      <DashboardSection
        title={t("Công việc chờ xử lý")}
        icon={<ClipboardList className="size-4" />}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <DashboardMetricCard
            id="pending"
            title={t("Sự kiện chờ duyệt")}
            value={countText(pendingEventsCount)}
            loading={kpiState === "loading" && eventsState === "loading"}
            to={pendingEventsLink}
            icon={<CalendarCheck2 className="size-4.5" />}
            iconWrapClass="border-amber-200/80 bg-amber-50 text-amber-600 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-400"
            valueClass={pendingTone(pendingEventsCount)}
          />
          <DashboardMetricCard
            id="pending-posts"
            title={t("Bài viết chờ duyệt")}
            value={countText(postsTotal)}
            loading={postsState === "loading"}
            to={PATHS.ADMIN_BLOG_MODERATION}
            icon={<FileText className="size-4.5" />}
            iconWrapClass="border-amber-200/80 bg-amber-50 text-amber-600 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-400"
            valueClass={pendingTone(postsTotal)}
          />
          <DashboardMetricCard
            id="pending-payouts"
            title={t("Yêu cầu rút tiền")}
            value={countText(pendingPayoutsCount)}
            loading={payoutsLoading}
            to={`${PATHS.ADMIN_FINANCE}?status=PENDING`}
            icon={<Wallet className="size-4.5" />}
            iconWrapClass="border-slate-200 bg-slate-50 text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
            valueClass={pendingTone(pendingPayoutsCount)}
          />
          <DashboardMetricCard
            id="resale"
            title={t("Tin bán lại chờ duyệt")}
            value={countText(pendingResaleCount)}
            loading={kpiState === "loading" && !kpis}
            to={PATHS.ADMIN_RESALE_TICKETS}
            icon={<Tag className="size-4.5" />}
            iconWrapClass="border-slate-200 bg-slate-50 text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
            valueClass={pendingTone(pendingResaleCount)}
          />
        </div>
      </DashboardSection>

      {/* 4. Hoạt động hệ thống */}
      <DashboardSection
        title={t("Hoạt động hệ thống")}
        icon={<Activity className="size-4" />}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <DashboardMetricCard
            id="live"
            title={t("Sự kiện đang mở bán")}
            value={countText(liveEventsCount)}
            loading={kpiState === "loading" && !kpis}
            to={PATHS.ADMIN_EVENTS_APPROVAL}
            icon={<CalendarCheck2 className="size-4.5" />}
            iconWrapClass="border-blue-200/80 bg-blue-50 text-blue-600 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-400"
            valueClass="text-blue-600 dark:text-blue-400"
          />
          <DashboardMetricCard
            id="orders"
            title={t("Đơn hàng 7 ngày")}
            value={countText(orders7dCount)}
            loading={kpiState === "loading" && !kpis}
            to={PATHS.ADMIN_EVENT_REPORTS}
            icon={<ShoppingBag className="size-4.5" />}
            iconWrapClass="border-blue-200/80 bg-blue-50 text-blue-600 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-400"
            valueClass="text-blue-600 dark:text-blue-400"
          />
          <DashboardMetricCard
            id="revenue"
            title={t("Doanh thu 7 ngày")}
            value={revenue7dText}
            loading={kpiState === "loading" && !kpis}
            to={PATHS.ADMIN_EVENT_REPORTS}
            icon={<Wallet className="size-4.5" />}
            iconWrapClass="border-emerald-200/80 bg-emerald-50 text-emerald-600 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-400"
            valueClass="text-emerald-600 dark:text-emerald-400"
          />
          <DashboardMetricCard
            id="venues"
            title={t("Địa điểm & SeatMap")}
            value={countText(venuesCount)}
            loading={venuesLoading}
            to={PATHS.ADMIN_VENUES_MANAGEMENT}
            icon={<MapPin className="size-4.5" />}
            iconWrapClass="border-blue-200/80 bg-blue-50 text-blue-600 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-400"
            valueClass="text-blue-600 dark:text-blue-400"
          />
        </div>
        {downSources.length > 0 && (
          <p role="note" className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            {t("ai.dash.kpi.sourcesDown", { names: downSources.join(", ") })}
          </p>
        )}
      </DashboardSection>

      {/* 5. Cần chú ý (toàn chiều rộng) */}
      <DashboardAlertSection
        latePaymentsCount={latePaymentsCount}
        paidWithoutTicketsCount={paidWithoutTicketsCount}
        stockDiscrepanciesCount={stockDiscrepanciesCount}
        countsLoading={alertsLoading && reconSummary === null && kpiState === "loading"}
        alerts={alertData.items}
        alertsLoading={alertsLoading}
        unavailableSources={alertData.unavailable}
        error={alertsError}
        onRetry={() => void loadAlerts()}
      />

      {/* 6. Yêu cầu kiểm duyệt (~58%) và Sức khỏe hệ thống (~42%) */}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <ModerationQueueCard
            events={sortedPendingEvents}
            eventsCount={pendingEventsCount}
            eventsState={eventsState}
            riskMap={riskMap}
            riskState={riskState}
            onRetryEvents={() => void loadEventsAndRisk()}
            posts={sortedPendingPosts}
            postsCount={postsTotal}
            postsState={postsState}
            onRetryPosts={() => void loadPendingPosts()}
          />
        </div>
        <div className="min-w-0 lg:col-span-5">
          <SystemHealthCard
            services={effectiveServices}
            state={servicesState}
            onRetry={() => void loadSystemHealth()}
          />
        </div>
      </div>

      {/* 7. Đồng thuận SesiScan & Admin và Hoạt động gần đây */}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
        <div className="min-w-0">
          <SesiScanAgreementCard refreshNonce={refreshNonce} />
        </div>
        <div className="min-w-0">
          <RecentActivityCard
            items={recentActivities}
            state={activityState}
            onRetry={() => void loadRecentActivities()}
          />
        </div>
      </div>

      {/* 8. Báo cáo đã ghim (thu gọn khi chưa có báo cáo) */}
      <PinnedReports collapsible refreshNonce={refreshNonce} />
    </div>
  );
};

export default AdminDashboard;
