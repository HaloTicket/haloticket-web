import type { TFunction } from "i18next";
import { PATHS } from "@/routes/paths";
import type {
  PaidWithoutTicketsItem,
  PaymentExceptionItem,
  ReconciliationSummary,
} from "@/services/adminReconciliationApi";
import type { AdminAuditItem } from "@/services/adminUserApi";
import { summarizeExceptionDetail } from "@/features/admin/reconciliationFilters";
import {
  getCreatedTimestampMs,
  type ApprovalListRecord,
} from "@/features/admin/events/eventApprovalListUtils";
import type { AdminPayoutRow, AdminPolicyAuditEntry } from "@/types";
import type { AiRiskScoreResponse, AttentionResponse, SystemServiceStatus } from "@/types/ai";
import type { BlogManagePost, BlogModerationItem } from "@/types/blog";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUID_INLINE_REGEX = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

/** Kiểm tra chuỗi có phải UUID thô để tránh hiển thị mã nội bộ lên giao diện tổng quan. */
export function isUuid(value?: string | null): boolean {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

/** Loại bỏ UUID thô khỏi chuỗi mô tả nếu vô tình xuất hiện. */
function stripRawUuids(value: string): string {
  return value.replace(UUID_INLINE_REGEX, "").replace(/\s{2,}/g, " ").trim();
}

/** Định dạng tiền tệ VND ngắn gọn (`1.500.000 đ`); giá trị null/không hợp lệ trả về `null`. */
export function formatVnd(amount: number | null | undefined, locale: string): string | null {
  if (typeof amount !== "number" || !Number.isFinite(amount)) return null;
  return `${Math.round(amount).toLocaleString(locale)} đ`;
}

/** Định dạng thời gian tương đối dễ đọc (`2 phút trước`, `1 giờ trước`...); quá 7 ngày hiện ngày ngắn. */
export function formatRelativeTime(
  iso: string | null | undefined,
  locale: string,
  nowMs: number = Date.now(),
): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";

  const isEn = locale.startsWith("en");
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 60) return isEn ? "Just now" : "Vừa xong";

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return isEn ? `${diffMin} min ago` : `${diffMin} phút trước`;

  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return isEn ? `${diffHour} hr ago` : `${diffHour} giờ trước`;

  const diffDay = Math.floor(diffHour / 24);
  if (diffDay <= 7) return isEn ? `${diffDay} days ago` : `${diffDay} ngày trước`;

  return new Date(ms).toLocaleDateString(isEn ? "en-US" : "vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function riskTier(level?: string | null): number {
  const normalized = String(level ?? "").toUpperCase();
  if (normalized === "HIGH") return 3;
  if (normalized === "MEDIUM") return 2;
  if (normalized === "LOW") return 1;
  return 0;
}

/**
 * Sắp xếp sự kiện chờ duyệt cho bảng điều khiển:
 * 1) Mức rủi ro cao trước (chưa chấm xếp sau các hồ sơ đã chấm)
 * 2) Điểm rủi ro cao hơn trước
 * 3) Hồ sơ gửi lâu hơn trước
 */
export function sortPendingEventsForQueue(
  events: ApprovalListRecord[],
  riskMap: Record<string, AiRiskScoreResponse>,
): ApprovalListRecord[] {
  return events
    .filter((event) => {
      const status = String(event.eventApprovalStatus || "").toUpperCase();
      return status === "PENDING" || status === "UPDATE_PENDING";
    })
    .sort((a, b) => {
      const ra = riskMap[String(a.id)];
      const rb = riskMap[String(b.id)];
      const tierDiff = riskTier(rb?.risk_level) - riskTier(ra?.risk_level);
      if (tierDiff !== 0) return tierDiff;

      const scoreA = typeof ra?.risk_score === "number" && Number.isFinite(ra.risk_score) ? ra.risk_score : -1;
      const scoreB = typeof rb?.risk_score === "number" && Number.isFinite(rb.risk_score) ? rb.risk_score : -1;
      if (scoreA !== scoreB) return scoreB - scoreA;

      const timeA = getCreatedTimestampMs(a) ?? Number.MAX_SAFE_INTEGER;
      const timeB = getCreatedTimestampMs(b) ?? Number.MAX_SAFE_INTEGER;
      if (timeA !== timeB) return timeA - timeB;

      return String(a.id).localeCompare(String(b.id));
    });
}

/**
 * Sắp xếp bài viết chờ kiểm duyệt:
 * 1) Rủi ro cao trước (đã chấm xong xếp trước chưa chấm)
 * 2) Điểm rủi ro giảm dần
 * 3) Gửi lâu hơn trước
 */
export function sortPendingPostsForQueue(posts: BlogModerationItem[]): BlogModerationItem[] {
  return [...posts].sort((a, b) => {
    const aComplete = a.risk?.status === "COMPLETE";
    const bComplete = b.risk?.status === "COMPLETE";
    const tierA = aComplete ? riskTier(a.risk?.risk_level) : 0;
    const tierB = bComplete ? riskTier(b.risk?.risk_level) : 0;
    if (tierA !== tierB) return tierB - tierA;

    const scoreA = aComplete && typeof a.risk?.risk_score === "number" && Number.isFinite(a.risk.risk_score) ? a.risk.risk_score : -1;
    const scoreB = bComplete && typeof b.risk?.risk_score === "number" && Number.isFinite(b.risk.risk_score) ? b.risk.risk_score : -1;
    if (scoreA !== scoreB) return scoreB - scoreA;

    const msA = Date.parse(a.submittedAt);
    const msB = Date.parse(b.submittedAt);
    const validA = Number.isFinite(msA) ? msA : Number.MAX_SAFE_INTEGER;
    const validB = Number.isFinite(msB) ? msB : Number.MAX_SAFE_INTEGER;
    if (validA !== validB) return validA - validB;

    return a.revisionId.localeCompare(b.revisionId);
  });
}

export type DashboardAlertSeverity = "CRITICAL" | "WARNING" | "INFO";

export interface DashboardAlertItem {
  id: string;
  severity: DashboardAlertSeverity;
  title: string;
  detail: string;
  actionLabel: string;
  link: string;
  sinceMs: number;
}

export interface BuildDashboardAlertsInput {
  reconciliationSummary: ReconciliationSummary | null;
  openExceptions: PaymentExceptionItem[] | null;
  paidWithoutTickets: PaidWithoutTicketsItem[] | null;
  attention: AttentionResponse | null;
  systemHealth: SystemServiceStatus[] | null;
  t: TFunction;
  unavailableSources?: string[];
}

function exceptionKindText(kind: string, t: TFunction): string {
  switch (kind) {
    case "LATE_PAYMENT_NO_STOCK":
      return t("Thanh toán muộn, hết vé");
    case "LATE_PAYMENT_SEATS_UNAVAILABLE":
      return t("Thanh toán muộn, ghế không còn");
    case "LATE_PAYMENT_UNEXPECTED_STATUS":
      return t("Thanh toán muộn, đơn ở trạng thái lạ");
    case "ISSUANCE_FAILED":
      return t("Phát hành vé thất bại");
    case "AMOUNT_MISMATCH":
      return t("Số tiền thanh toán lệch đơn");
    default:
      return t("Ngoại lệ thanh toán");
  }
}

function displayOrderCode(bookingCode?: string | null, bookingId?: string | null): string | null {
  const code = bookingCode?.trim();
  if (code && !isUuid(code)) return code;
  const id = bookingId?.trim();
  if (id && !isUuid(id)) return id;
  return null;
}

/**
 * Dựng danh sách cảnh báo theo quy tắc nghiệp vụ (không dùng AI), gộp cùng mã đơn hàng khi
 * một đơn vừa có lỗi thanh toán cần xử lý vừa thiếu vé mà vẫn giữ đầy đủ thông tin lỗi.
 */
export function buildDashboardAlerts({
  reconciliationSummary,
  openExceptions,
  paidWithoutTickets,
  attention,
  systemHealth,
  t,
  unavailableSources = [],
}: BuildDashboardAlertsInput): { items: DashboardAlertItem[]; unavailable: string[] } {
  const items: DashboardAlertItem[] = [];
  const unavailable = new Set<string>(unavailableSources);

  if (attention?.sources) {
    for (const [source, status] of Object.entries(attention.sources)) {
      if (status !== "ok") {
        unavailable.add(t(`ai.attn.source.${source}`, { defaultValue: source }));
      }
    }
  }

  // 1. Dịch vụ hệ thống ngừng hoạt động
  const downServices = new Set<string>();
  for (const svc of systemHealth ?? []) {
    if (svc.status === "DOWN" && svc.name) {
      downServices.add(svc.name);
      items.push({
        id: `service-down:${svc.name}`,
        severity: "CRITICAL",
        title: t("Dịch vụ ngừng hoạt động: {{name}}", { name: svc.name }),
        detail: t("Dịch vụ đang mất kết nối · Cần kiểm tra trạng thái hệ thống ngay"),
        actionLabel: t("Kiểm tra"),
        link: PATHS.ADMIN_SYSTEM_MONITORING,
        sinceMs: 0,
      });
    }
  }

  // 2. Gộp lỗi thanh toán (OPEN) và đơn thiếu vé theo mã đơn / bookingId
  const orderGroups = new Map<
    string,
    {
      bookingCode: string | null;
      exception?: PaymentExceptionItem;
      paid?: PaidWithoutTicketsItem;
    }
  >();

  for (const ex of openExceptions ?? []) {
    if (String(ex.status).toUpperCase() !== "OPEN") continue;
    const key = ex.bookingCode?.trim() || ex.bookingId?.trim() || ex.id;
    const existing = orderGroups.get(key) ?? {
      bookingCode: displayOrderCode(ex.bookingCode, ex.bookingId),
    };
    if (!existing.exception) existing.exception = ex;
    if (!existing.bookingCode) existing.bookingCode = displayOrderCode(ex.bookingCode, ex.bookingId);
    orderGroups.set(key, existing);
  }

  for (const p of paidWithoutTickets ?? []) {
    const key = p.bookingCode?.trim() || p.bookingId;
    const existing = orderGroups.get(key) ?? {
      bookingCode: displayOrderCode(p.bookingCode, p.bookingId),
    };
    if (!existing.paid) existing.paid = p;
    if (!existing.bookingCode) existing.bookingCode = displayOrderCode(p.bookingCode, p.bookingId);
    orderGroups.set(key, existing);
  }

  for (const [key, group] of orderGroups.entries()) {
    const code = group.bookingCode;
    const title = code
      ? t("Đơn hàng {{code}}", { code })
      : t("Đơn hàng cần đối soát");
    const querySuffix = code ? `&q=${encodeURIComponent(code)}` : "";

    if (group.paid && group.exception) {
      const issued = group.paid.issuedTickets;
      const expected = group.paid.expectedTickets;
      const missingPart =
        issued === 0
          ? t("Đã thanh toán nhưng thiếu vé")
          : t("Đã thanh toán nhưng thiếu vé ({{issued}}/{{expected}} vé)", { issued, expected });
      const exKind = exceptionKindText(group.exception.kind, t);
      const sinceMs = Date.parse(group.paid.paidAt ?? group.exception.createdAt ?? "") || Date.now();
      items.push({
        id: `order:${key}`,
        severity: "CRITICAL",
        title,
        detail: `${missingPart} · ${exKind}`,
        actionLabel: t("Xử lý"),
        link: `${PATHS.ADMIN_RECONCILIATION}?tab=paid${querySuffix}`,
        sinceMs,
      });
    } else if (group.paid) {
      const issued = group.paid.issuedTickets;
      const expected = group.paid.expectedTickets;
      const detail =
        issued === 0
          ? t("Đã thanh toán nhưng thiếu vé · Phát hành vé thất bại")
          : t("Đã thanh toán nhưng thiếu vé · Đã phát {{issued}}/{{expected}} vé", { issued, expected });
      const sinceMs = Date.parse(group.paid.paidAt ?? "") || Date.now();
      items.push({
        id: `paid:${key}`,
        severity: "CRITICAL",
        title,
        detail,
        actionLabel: t("Xử lý"),
        link: `${PATHS.ADMIN_RECONCILIATION}?tab=paid${querySuffix}`,
        sinceMs,
      });
    } else if (group.exception) {
      const exKind = exceptionKindText(group.exception.kind, t);
      const rawDetail = summarizeExceptionDetail(group.exception.detail).summary;
      const cleanDetail =
        rawDetail && !/could not execute|statement|\[ERROR:|Exception/i.test(rawDetail)
          ? rawDetail
          : null;
      const detail = cleanDetail ? `${exKind} · ${cleanDetail}` : exKind;
      const createdMs = Date.parse(group.exception.createdAt ?? "");
      const isUrgent =
        group.exception.kind === "ISSUANCE_FAILED" ||
        (Number.isFinite(createdMs) && Date.now() - createdMs >= 60 * 60 * 1000);
      items.push({
        id: `exception:${group.exception.id}`,
        severity: isUrgent ? "CRITICAL" : "WARNING",
        title,
        detail,
        actionLabel: t("Xử lý"),
        link: `${PATHS.ADMIN_RECONCILIATION}?tab=exceptions${querySuffix}`,
        sinceMs: Number.isFinite(createdMs) ? createdMs : Date.now(),
      });
    }
  }

  // Fallback nếu attention feed trả về paid/late mà chưa có trong openExceptions/paidWithoutTickets
  if (openExceptions === null && paidWithoutTickets === null && attention) {
    for (const attn of attention.items) {
      if (attn.type === "PAID_WITHOUT_TICKETS" || attn.type === "LATE_PAYMENT_OPEN") {
        const code = typeof attn.evidence?.booking_code === "string" ? attn.evidence.booking_code : "";
        const targetTab = attn.type === "PAID_WITHOUT_TICKETS" ? "paid" : "exceptions";
        items.push({
          id: `attn:${attn.id}`,
          severity: attn.priority === "CRITICAL" ? "CRITICAL" : "WARNING",
          title: code ? t("Đơn hàng {{code}}", { code }) : stripRawUuids(attn.title),
          detail:
            attn.type === "PAID_WITHOUT_TICKETS"
              ? t("Đã thanh toán nhưng thiếu vé · Phát hành vé thất bại")
              : t("Thanh toán muộn chờ xử lý"),
          actionLabel: t("Xử lý"),
          link: `${PATHS.ADMIN_RECONCILIATION}?tab=${targetTab}${code ? `&q=${encodeURIComponent(code)}` : ""}`,
          sinceMs: Date.parse(attn.since ?? "") || Date.now(),
        });
      }
    }
  }

  // 3. Chênh lệch kho vé
  const stockCount = reconciliationSummary?.stockDiscrepancies;
  if (typeof stockCount === "number" && stockCount > 0) {
    items.push({
      id: "stock-discrepancies",
      severity: "WARNING",
      title: t("Chênh lệch kho vé"),
      detail: t("{{count}} hạng vé có số lượng kho không khớp · Cần kiểm tra và đối soát", { count: stockCount }),
      actionLabel: t("Kiểm tra"),
      link: `${PATHS.ADMIN_RECONCILIATION}?tab=stock`,
      sinceMs: Number.MAX_SAFE_INTEGER - 2,
    });
  }

  // 4. Sự kiện rủi ro cao chờ lâu hoặc dịch vụ down từ attention (nếu chưa có)
  for (const attn of attention?.items ?? []) {
    if (attn.type === "SERVICE_DOWN") {
      const name = typeof attn.evidence?.name === "string" ? attn.evidence.name : "";
      if (!name || downServices.has(name)) continue;
      items.push({
        id: `attn:${attn.id}`,
        severity: "CRITICAL",
        title: stripRawUuids(attn.title),
        detail: t("Dịch vụ đang mất kết nối · Cần kiểm tra trạng thái hệ thống ngay"),
        actionLabel: t("Kiểm tra"),
        link: PATHS.ADMIN_SYSTEM_MONITORING,
        sinceMs: 0,
      });
    } else if (attn.type === "HIGH_RISK_PENDING") {
      const hours = typeof attn.evidence?.hours_waiting === "number" ? attn.evidence.hours_waiting : null;
      const score = typeof attn.evidence?.risk_score === "number" ? attn.evidence.risk_score : null;
      const parts = [
        score !== null ? t("Điểm rủi ro {{score}}", { score }) : null,
        hours !== null ? t("Chờ {{hours}} giờ", { hours }) : null,
      ].filter(Boolean);
      items.push({
        id: `attn:${attn.id}`,
        severity: attn.priority === "CRITICAL" ? "CRITICAL" : "WARNING",
        title: stripRawUuids(attn.title),
        detail: parts.join(" · ") || t("Hồ sơ rủi ro cao cần kiểm duyệt ưu tiên"),
        actionLabel: t("Xử lý"),
        link: attn.link,
        sinceMs: Date.parse(attn.since ?? "") || Date.now(),
      });
    } else if (attn.type === "RESALE_PENDING") {
      const count = typeof attn.evidence?.count === "number" ? attn.evidence.count : null;
      const oldest = typeof attn.evidence?.oldest_hours === "number" ? attn.evidence.oldest_hours : null;
      items.push({
        id: `attn:${attn.id}`,
        severity: "INFO",
        title: stripRawUuids(attn.title),
        detail:
          oldest !== null
            ? t("{{count}} tin bán lại tồn đọng · Tin cũ nhất chờ {{hours}} giờ", { count: count ?? 0, hours: oldest })
            : t("Có tin bán lại vé đang chờ kiểm duyệt"),
        actionLabel: t("Kiểm tra"),
        link: PATHS.ADMIN_RESALE_TICKETS,
        sinceMs: Date.parse(attn.since ?? "") || Number.MAX_SAFE_INTEGER - 1,
      });
    }
  }

  const severityRank: Record<DashboardAlertSeverity, number> = {
    CRITICAL: 0,
    WARNING: 1,
    INFO: 2,
  };

  items.sort((a, b) => {
    const rankDiff = severityRank[a.severity] - severityRank[b.severity];
    if (rankDiff !== 0) return rankDiff;
    if (a.sinceMs !== b.sinceMs) return a.sinceMs - b.sinceMs;
    return a.id.localeCompare(b.id);
  });

  return {
    items,
    unavailable: Array.from(unavailable),
  };
}

export type AdminActivityKind = "event" | "blog" | "payout" | "reconciliation" | "config" | "user";

export interface AdminRecentActivityItem {
  id: string;
  kind: AdminActivityKind;
  message: string;
  isoTime: string;
  timestampMs: number;
  link?: string;
}

export interface BuildRecentActivitiesInput {
  approvalEvents?: ApprovalListRecord[];
  blogPosts?: BlogManagePost[];
  payouts?: AdminPayoutRow[];
  resolvedExceptions?: PaymentExceptionItem[];
  policyAudits?: AdminPolicyAuditEntry[];
  userAudits?: AdminAuditItem[];
  t: TFunction;
}

/**
 * Tổng hợp tối đa 5 hoạt động quản trị thực tế gần nhất từ các API hệ thống:
 * sự kiện, bài viết Blog, rút tiền, đối soát đơn hàng, cấu hình chính sách và tài khoản.
 * Tuyệt đối không hiển thị UUID thô, stack trace hay dữ liệu giả.
 */
export function buildRecentActivities({
  approvalEvents = [],
  blogPosts = [],
  payouts = [],
  resolvedExceptions = [],
  policyAudits = [],
  userAudits = [],
  t,
}: BuildRecentActivitiesInput): AdminRecentActivityItem[] {
  const all: AdminRecentActivityItem[] = [];

  // 1. Sự kiện
  for (const ev of approvalEvents) {
    const title = ev.hasRealTitle ? ev.title : t("Sự kiện");
    for (const entry of ev.moderationHistory ?? []) {
      const ms = entry.decidedAt ? Date.parse(entry.decidedAt) : NaN;
      if (!Number.isFinite(ms)) continue;
      const action = String(entry.action || "").toUpperCase();
      let message: string | null = null;
      if (action === "APPROVED") {
        message = entry.fromStatus === "UPDATE_PENDING"
          ? t('Duyệt cập nhật sự kiện "{{title}}"', { title })
          : t('Duyệt sự kiện "{{title}}"', { title });
      } else if (action === "REJECTED") {
        message = t('Từ chối sự kiện "{{title}}"', { title });
      } else if (action === "CHANGES_REQUESTED") {
        message = t('Yêu cầu chỉnh sửa sự kiện "{{title}}"', { title });
      } else if (action === "APPROVAL_REVERTED") {
        message = t('Hoàn tác phê duyệt sự kiện "{{title}}"', { title });
      }
      if (!message) continue;
      all.push({
        id: `event:${ev.id}:${action}:${entry.decidedAt}`,
        kind: "event",
        message: stripRawUuids(message),
        isoTime: entry.decidedAt!,
        timestampMs: ms,
        link: PATHS.ADMIN_EVENT_APPROVAL_DETAIL(ev.id),
      });
    }
  }

  // 2. Bài viết Blog
  for (const post of blogPosts) {
    const rev = post.latestRevision;
    if (!rev?.reviewedAt) continue;
    const ms = Date.parse(rev.reviewedAt);
    if (!Number.isFinite(ms)) continue;
    const status = String(rev.status || "").toUpperCase();
    const title = rev.title?.trim() || t("Bài viết");
    let message: string | null = null;
    if (status === "APPROVED") {
      message = t('Duyệt bài viết "{{title}}"', { title });
    } else if (status === "REJECTED") {
      message = t('Từ chối bài viết "{{title}}"', { title });
    }
    if (!message) continue;
    all.push({
      id: `blog:${rev.id}:${status}:${rev.reviewedAt}`,
      kind: "blog",
      message: stripRawUuids(message),
      isoTime: rev.reviewedAt,
      timestampMs: ms,
      link: PATHS.ADMIN_BLOG_MODERATION_DETAIL(rev.id),
    });
  }

  // 3. Yêu cầu rút tiền
  for (const payout of payouts) {
    const status = String(payout.status || "").toUpperCase();
    if (!["APPROVED", "PROCESSING", "COMPLETED", "REJECTED", "DISPUTE"].includes(status)) continue;
    const timestamp = payout.transferredAt || payout.updatedAt;
    const ms = timestamp ? Date.parse(timestamp) : NaN;
    if (!Number.isFinite(ms)) continue;
    const targetName = payout.eventName?.trim();
    const labelSuffix = targetName && !isUuid(targetName) ? ` "${targetName}"` : "";
    let message: string;
    if (status === "COMPLETED") message = `${t("Hoàn tất chi trả rút tiền")}${labelSuffix}`;
    else if (status === "APPROVED" || status === "PROCESSING") message = `${t("Phê duyệt yêu cầu rút tiền")}${labelSuffix}`;
    else if (status === "REJECTED") message = `${t("Từ chối yêu cầu rút tiền")}${labelSuffix}`;
    else message = `${t("Tạm giữ yêu cầu rút tiền")}${labelSuffix}`;

    all.push({
      id: `payout:${payout.id}:${status}:${timestamp}`,
      kind: "payout",
      message: stripRawUuids(message),
      isoTime: timestamp!,
      timestampMs: ms,
      link: `${PATHS.ADMIN_FINANCE}?payoutId=${encodeURIComponent(payout.id)}`,
    });
  }

  // 4. Đối soát đơn hàng đã xử lý
  for (const ex of resolvedExceptions) {
    const timestamp = ex.resolvedAt || ex.createdAt;
    const ms = timestamp ? Date.parse(timestamp) : NaN;
    if (!Number.isFinite(ms)) continue;
    const code = displayOrderCode(ex.bookingCode, ex.bookingId);
    const message = code
      ? t("Xử lý đối soát đơn hàng {{code}}", { code })
      : t("Xử lý sự cố thanh toán đơn hàng");
    all.push({
      id: `recon:${ex.id}:${timestamp}`,
      kind: "reconciliation",
      message: stripRawUuids(message),
      isoTime: timestamp!,
      timestampMs: ms,
      link: code ? `${PATHS.ADMIN_RECONCILIATION}?tab=exceptions&q=${encodeURIComponent(code)}` : PATHS.ADMIN_RECONCILIATION,
    });
  }

  // 5. Cấu hình chính sách tài chính
  for (const audit of policyAudits) {
    const ms = audit.changedAt ? Date.parse(audit.changedAt) : NaN;
    if (!Number.isFinite(ms)) continue;
    all.push({
      id: `policy:${audit.id}:${audit.changedAt}`,
      kind: "config",
      message: t("Cập nhật cấu hình chính sách chi trả"),
      isoTime: audit.changedAt,
      timestampMs: ms,
      link: PATHS.ADMIN_FINANCE,
    });
  }

  // 6. Quản trị tài khoản người dùng
  for (const audit of userAudits) {
    const ms = audit.createdAt ? Date.parse(audit.createdAt) : NaN;
    if (!Number.isFinite(ms)) continue;
    const target = audit.targetEmail && !isUuid(audit.targetEmail) ? audit.targetEmail.trim() : "";
    const action = String(audit.action || "").toUpperCase();
    let message: string;
    if (action === "CREATE_USER") {
      message = target ? t("Tạo tài khoản {{target}}", { target }) : t("Tạo tài khoản người dùng mới");
    } else if (action === "CHANGE_STATUS") {
      message = target ? t("Thay đổi trạng thái tài khoản {{target}}", { target }) : t("Thay đổi trạng thái tài khoản");
    } else if (action === "CHANGE_ROLES") {
      message = target ? t("Cập nhật vai trò tài khoản {{target}}", { target }) : t("Cập nhật vai trò tài khoản");
    } else {
      message = target ? t("Cập nhật thông tin tài khoản {{target}}", { target }) : t("Cập nhật thông tin tài khoản");
    }
    all.push({
      id: `user:${audit.id}:${audit.createdAt}`,
      kind: "user",
      message: stripRawUuids(message),
      isoTime: audit.createdAt,
      timestampMs: ms,
      link: PATHS.ADMIN_USER_MANAGEMENT,
    });
  }

  const seen = new Set<string>();
  const deduped: AdminRecentActivityItem[] = [];
  for (const item of all.sort((a, b) => b.timestampMs - a.timestampMs)) {
    if (seen.has(item.id) || !item.message) continue;
    seen.add(item.id);
    deduped.push(item);
    if (deduped.length >= 5) break;
  }
  return deduped;
}
