// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import "@/i18n";
import i18n from "@/i18n";
import {
  buildDashboardAlerts,
  buildRecentActivities,
  formatRelativeTime,
  formatVnd,
  isUuid,
  sortPendingEventsForQueue,
  sortPendingPostsForQueue,
} from "@/features/admin/dashboard/dashboardUtils";
import type { ApprovalListRecord } from "@/features/admin/events/eventApprovalListUtils";
import type { BlogModerationItem } from "@/types/blog";

const t = i18n.t.bind(i18n);

describe("dashboardUtils", () => {
  it("formats VND currency and relative timestamps accurately", () => {
    expect(formatVnd(0, "vi-VN")).toBe("0 đ");
    expect(formatVnd(1500000, "vi-VN")).toContain("1.500.000");
    expect(formatVnd(null, "vi-VN")).toBeNull();

    const now = Date.parse("2026-12-03T10:00:00Z");
    expect(formatRelativeTime("2026-12-03T09:59:30Z", "vi-VN", now)).toBe("Vừa xong");
    expect(formatRelativeTime("2026-12-03T09:58:00Z", "vi-VN", now)).toBe("2 phút trước");
    expect(formatRelativeTime("2026-12-03T08:00:00Z", "vi-VN", now)).toBe("2 giờ trước");
    expect(formatRelativeTime("2026-12-01T10:00:00Z", "vi-VN", now)).toBe("2 ngày trước");
    expect(formatRelativeTime("invalid", "vi-VN", now)).toBe("");
  });

  it("merges order alerts sharing the same bookingCode without losing details", () => {
    const { items } = buildDashboardAlerts({
      reconciliationSummary: { openExceptions: 1, paidWithoutTickets: 1, stockDiscrepancies: 4 },
      openExceptions: [
        {
          id: "ex-1",
          bookingId: "b-1",
          bookingCode: "HALO-1795106990301",
          kind: "ISSUANCE_FAILED",
          status: "OPEN",
          detail: "Phát hành vé thất bại do timeout",
          createdAt: "2026-12-03T09:00:00Z",
        },
      ],
      paidWithoutTickets: [
        {
          bookingId: "b-1",
          bookingCode: "HALO-1795106990301",
          expectedTickets: 2,
          issuedTickets: 0,
          minutesSincePaid: 35,
          paidAt: "2026-12-03T09:05:00Z",
        },
      ],
      attention: { generated_at: "", items: [], sources: { events: "ok" } },
      systemHealth: [],
      t,
    });

    expect(items).toHaveLength(2);
    expect(items[0].severity).toBe("CRITICAL");
    expect(items[0].title).toBe("Đơn hàng HALO-1795106990301");
    expect(items[0].detail).toContain("Đã thanh toán nhưng thiếu vé");
    expect(items[0].detail).toContain("Phát hành vé thất bại");
    expect(items[0].link).toBe("/admin/reconciliation?tab=paid&q=HALO-1795106990301");

    expect(items[1].id).toBe("stock-discrepancies");
    expect(items[1].severity).toBe("WARNING");
    expect(items[1].detail).toContain("4 hạng vé");
    expect(items[1].link).toBe("/admin/reconciliation?tab=stock");
  });

  it("sorts pending events and posts by risk severity then longest waiting", () => {
    const events = [
      { id: "e-low", title: "Low", eventApprovalStatus: "PENDING", submittedAt: "2026-12-01T00:00:00Z", hasRealTitle: true, tickets: [], showtimes: [], galleryImages: [], customQuestions: [] },
      { id: "e-unscored", title: "Unscored", eventApprovalStatus: "UPDATE_PENDING", submittedAt: "2026-11-30T00:00:00Z", hasRealTitle: true, tickets: [], showtimes: [], galleryImages: [], customQuestions: [] },
      { id: "e-med-new", title: "Med New", eventApprovalStatus: "PENDING", submittedAt: "2026-12-02T00:00:00Z", hasRealTitle: true, tickets: [], showtimes: [], galleryImages: [], customQuestions: [] },
      { id: "e-med-old", title: "Med Old", eventApprovalStatus: "UPDATE_PENDING", submittedAt: "2026-12-01T00:00:00Z", hasRealTitle: true, tickets: [], showtimes: [], galleryImages: [], customQuestions: [] },
    ] as unknown as ApprovalListRecord[];

    const sortedEvents = sortPendingEventsForQueue(events, {
      "e-low": { risk_level: "LOW", risk_score: 0 },
      "e-med-new": { risk_level: "MEDIUM", risk_score: 30 },
      "e-med-old": { risk_level: "MEDIUM", risk_score: 30 },
    });
    expect(sortedEvents.map((e) => e.id)).toEqual(["e-med-old", "e-med-new", "e-low", "e-unscored"]);

    const posts = [
      { revisionId: "r-unscored", postId: "p1", slug: "s1", versionNumber: 1, version: 1, title: "Unscored", authorId: "a", relatedEventIds: [], submittedAt: "2026-12-01T00:00:00Z", requestType: "NEW_POST", postStatus: "DRAFT", risk: { revisionId: "r-unscored", status: "UNSCORED" } },
      { revisionId: "r-high", postId: "p2", slug: "s2", versionNumber: 1, version: 1, title: "High", authorId: "a", relatedEventIds: [], submittedAt: "2026-12-02T00:00:00Z", requestType: "EDIT", postStatus: "PUBLISHED", risk: { revisionId: "r-high", status: "COMPLETE", risk_level: "HIGH", risk_score: 78 } },
    ] as BlogModerationItem[];
    expect(sortPendingPostsForQueue(posts).map((p) => p.revisionId)).toEqual(["r-high", "r-unscored"]);
  });

  it("builds top 5 recent activities sorted newest first and strips raw UUIDs", () => {
    const uuid = "123e4567-e89b-12d3-a456-426614174000";
    expect(isUuid(uuid)).toBe(true);

    const activities = buildRecentActivities({
      approvalEvents: [
        {
          id: "e1",
          title: "LCP 2026 Promotion Series",
          hasRealTitle: true,
          moderationHistory: [
            { action: "APPROVED", decidedAt: "2026-12-03T10:05:00Z" },
          ],
        } as unknown as ApprovalListRecord,
      ],
      payouts: [
        {
          id: uuid,
          eventId: "e2",
          eventName: "Đêm nhạc Sài Gòn",
          status: "COMPLETED",
          transferredAt: "2026-12-03T09:30:00Z",
        } as never,
      ],
      resolvedExceptions: [
        {
          id: "rx1",
          bookingId: uuid,
          bookingCode: "HALO-999",
          kind: "ISSUANCE_FAILED",
          status: "RESOLVED",
          resolvedAt: "2026-12-03T09:50:00Z",
        },
      ],
      policyAudits: [
        { id: "pa1", scope: "GLOBAL", reason: "tune", actorId: uuid, changedAt: "2026-12-03T09:10:00Z" },
      ],
      userAudits: [
        { id: "ua1", action: "CHANGE_STATUS", targetId: uuid, targetEmail: "user@example.com", createdAt: "2026-12-03T09:40:00Z" },
        { id: "ua2", action: "CREATE_USER", targetId: uuid, targetEmail: "new@example.com", createdAt: "2026-12-03T08:00:00Z" },
      ],
      t,
    });

    expect(activities).toHaveLength(5);
    expect(activities[0].message).toContain("LCP 2026 Promotion Series");
    expect(activities[1].message).toContain("HALO-999");
    expect(activities.every((a) => !a.message.includes(uuid))).toBe(true);
  });
});
