import { describe, expect, it } from "vitest";
import { isSafeInternalPath, notificationTarget } from "@/utils/notificationTarget";
import { PATHS } from "@/routes/paths";

const n = (type: string, extra: { message?: string; variables?: unknown } = {}) => ({
  type,
  message: extra.message ?? "m",
  variablesJson: extra.variables === undefined ? null : typeof extra.variables === "string" ? extra.variables : JSON.stringify(extra.variables),
});

describe("notificationTarget (customer and organiser)", () => {
  it("opens the correct form for each event change request", () => {
    const type = "EVENT_CHANGES_REQUESTED";
    expect(notificationTarget(n(type, { variables: { eventId: "ev-1" } }), "organizer"))
      .toBe(PATHS.CREATE_EVENT + "?id=ev-1&review=1");
    expect(notificationTarget(n(type, { variables: { eventId: "ev-1", eventUpdate: true } }), "organizer"))
      .toBe(PATHS.EVENT_MANAGE_EDIT("ev-1") + "?review=1");
  });
  it.each(["EVENT_SALE_SOON", "EVENT_SALE_OPENED"])("opens the event for %s", type => {
    expect(notificationTarget(n(type, { variables: { eventId: "e1" } }), "customer")).toBe(PATHS.EVENT_DETAIL("e1"));
  });

  it("opens the order of a TICKETS_ISSUED notification", () => {
    expect(notificationTarget(n("TICKETS_ISSUED", { variables: { bookingCode: "HALO-1794282228280", eventId: "e1" } }), "customer"))
      .toBe(PATHS.ORDER_DETAIL("HALO-1794282228280"));
    expect(notificationTarget(n("TICKET_ISSUED", { variables: { bookingCode: "HALO-1" } }), "organizer")).toBe(PATHS.ORDER_DETAIL("HALO-1"));
  });

  it("falls back to My tickets without a usable booking code", () => {
    expect(notificationTarget(n("TICKETS_ISSUED"), "customer")).toBe(PATHS.MY_TICKETS);
    expect(notificationTarget(n("TICKETS_ISSUED", { variables: "{not json" }), "customer")).toBe(PATHS.MY_TICKETS);
    expect(notificationTarget(n("TICKETS_ISSUED", { variables: [1, 2] }), "customer")).toBe(PATHS.MY_TICKETS);
    expect(notificationTarget(n("TICKETS_ISSUED", { variables: { bookingCode: 42 } }), "customer")).toBe(PATHS.MY_TICKETS);
  });

  it.each(["../admin", "javascript:alert(1)", "https://evil.example/x", "a/b", "a b", "", "x".repeat(101), "HALO-1?x=1"])(
    "never builds a path from the hostile code %j",
    (code) => {
      expect(notificationTarget(n("TICKETS_ISSUED", { variables: { bookingCode: code } }), "customer")).toBe(PATHS.MY_TICKETS);
    },
  );

  it("ignores a link in the payload", () => {
    expect(notificationTarget(n("TICKETS_ISSUED", { variables: { bookingCode: "HALO-1", link: "https://evil.example" } }), "customer"))
      .toBe(PATHS.ORDER_DETAIL("HALO-1"));
  });

  it("opens the edit page of an approved or rejected event, My events without an id", () => {
    for (const type of ["EVENT_APPROVED", "EVENT_UPDATE_APPROVED", "EVENT_REJECTED"]) {
      expect(notificationTarget(n(type, { variables: { eventId: "ev-1" } }), "organizer")).toBe(PATHS.EVENT_MANAGE_EDIT("ev-1"));
      expect(notificationTarget(n(type), "organizer")).toBe(PATHS.MY_EVENTS);
      expect(notificationTarget(n(type, { variables: { eventId: "../x" } }), "organizer")).toBe(PATHS.MY_EVENTS);
    }
  });

  it("opens finance for payouts and the gift page for a gift invitation", () => {
    expect(notificationTarget(n("PAYOUT_APPROVED"), "organizer")).toBe(PATHS.REPORTS);
    expect(notificationTarget(n("PAYOUT_REQUESTED"), "organizer")).toBe(PATHS.REPORTS);
    const saga = "123e4567-e89b-12d3-a456-426614174000";
    expect(notificationTarget(n("GIFT_INVITATION", { message: `Bạn nhận được vé. Mã lời mời: ${saga}` }), "customer"))
      .toBe(`${PATHS.GIFT_ACCEPT}?sagaId=${saga}`);
    expect(notificationTarget(n("GIFT_INVITATION"), "customer")).toBeNull();
  });

  it("sends resale, gift and ticket notifications to My tickets", () => {
    for (const type of ["RESALE_LISTING_ACTIVATED", "RESALE_LISTING_FAILED", "GIFT_ACCEPTED", "TICKET_TRANSFERRED"]) {
      expect(notificationTarget(n(type), "customer")).toBe(PATHS.MY_TICKETS);
    }
  });

  it("routes blog notifications to the right post or editor and rejects unsafe ids", () => {
    expect(notificationTarget(n("BLOG_APPROVED", { variables: { slug: "aurora-2026", postId: "p-1", deepLink: "https://evil.example" } }), "organizer"))
      .toBe(PATHS.BLOG_DETAIL("aurora-2026"));
    expect(notificationTarget(n("BLOG_APPROVED", { variables: { slug: "../evil" } }), "organizer")).toBe(PATHS.ORGANIZER_POSTS);
    expect(notificationTarget(n("BLOG_REJECTED", { variables: { postId: "post-1" } }), "organizer")).toBe(PATHS.ORGANIZER_POST_EDIT("post-1"));
    expect(notificationTarget(n("BLOG_CHANGES_REQUESTED", { variables: { postId: "post-1", revisionId: "rev-9" } }), "organizer"))
      .toBe(`${PATHS.ORGANIZER_POST_EDIT("post-1")}?revisionId=rev-9`);
    expect(notificationTarget(n("BLOG_CHANGES_REQUESTED", { variables: { postId: "post-1", revisionId: "rev-9" } }), "admin"))
      .toBe(`${PATHS.ADMIN_BLOG_POST_EDIT("post-1")}?revisionId=rev-9`);
    expect(notificationTarget(n("BLOG_UNPUBLISHED", { variables: { postId: "post-2" } }), "organizer")).toBe(PATHS.ORGANIZER_POST_EDIT("post-2"));
    expect(notificationTarget(n("BLOG_REJECTED", { variables: { postId: "a/b" } }), "organizer")).toBe(PATHS.ORGANIZER_POSTS);
  });

  it("does not move anyone for an unknown type (it used to open the organiser's event list)", () => {
    for (const type of ["GENERAL", "SOMETHING_NEW", "", "payment_exception", "NEW_EVENT_APPROVAL"]) {
      expect(notificationTarget(n(type), "customer")).toBeNull();
      expect(notificationTarget(n(type), "organizer")).toBeNull();
    }
  });
});

describe("notificationTarget (admin)", () => {
  it("keeps its own mapping", () => {
    expect(notificationTarget(n("PAYMENT_EXCEPTION"), "admin")).toBe(PATHS.ADMIN_RECONCILIATION);
    expect(notificationTarget(n("NEW_EVENT_APPROVAL"), "admin")).toBe(PATHS.ADMIN_EVENTS_APPROVAL);
    expect(notificationTarget(n("EVENT_UPDATED"), "admin")).toBe(PATHS.ADMIN_EVENTS_APPROVAL);
    expect(notificationTarget(n("PAYOUT_REQUESTED"), "admin")).toBe(PATHS.ADMIN_FINANCE);
  });

  it("opens the exact pending blog revision for BLOG_SUBMITTED and falls back to moderation queue safely", () => {
    expect(notificationTarget(n("BLOG_SUBMITTED", { variables: { revisionId: "rev-123", postId: "post-1", deepLink: "https://evil.example" } }), "admin"))
      .toBe(PATHS.ADMIN_BLOG_MODERATION_DETAIL("rev-123"));
    expect(notificationTarget(n("BLOG_SUBMITTED"), "admin")).toBe(PATHS.ADMIN_BLOG_MODERATION);
    expect(notificationTarget(n("BLOG_SUBMITTED", { variables: { revisionId: "../bad" } }), "admin")).toBe(PATHS.ADMIN_BLOG_MODERATION);
  });

  it("opens a high-risk alert only for admin and refuses an unsafe revision ID", () => {
    const notice = n("BLOG_RISK_HIGH", { variables: { revisionId: "rev-123", deepLink: "/admin/blog/moderation/rev-other" } });
    expect(notificationTarget(notice, "admin")).toBe(PATHS.ADMIN_BLOG_MODERATION_DETAIL("rev-123"));
    expect(notificationTarget(notice, "organizer")).toBeNull();
    expect(notificationTarget(notice, "customer")).toBeNull();
    expect(notificationTarget(n("BLOG_RISK_HIGH", { variables: { revisionId: "../bad" } }), "admin"))
      .toBe(PATHS.ADMIN_BLOG_MODERATION);
  });

  it("links an organizer's approval notice to the approved revision", () => {
    const notice = n("BLOG_APPROVED", { variables: { slug: "aurora-2026", postId: "p-1", revisionId: "rev-123" } });
    expect(notificationTarget(notice, "organizer")).toBe(`${PATHS.ORGANIZER_POST_EDIT("p-1")}?revisionId=rev-123`);
  });

  it("opens the approval of an event an older message names, and stays for anything else", () => {
    expect(notificationTarget(n("OLD", { message: "Sự kiện EV_abc123 cần duyệt" }), "admin")).toBe(`${PATHS.ADMIN_EVENTS_APPROVAL}?eventId=EV_abc123`);
    expect(notificationTarget(n("GENERAL"), "admin")).toBeNull();
    expect(notificationTarget(n("TICKETS_ISSUED", { variables: { bookingCode: "HALO-1" } }), "admin")).toBeNull();
  });
});

describe("isSafeInternalPath and Blog/Interaction role-guarded targets", () => {
  it("validates safe internal paths and rejects traversal or external URLs", () => {
    expect(isSafeInternalPath("/blog/hello?commentId=1#blog-comments")).toBe(true);
    expect(isSafeInternalPath("//evil.example")).toBe(false);
    expect(isSafeInternalPath("https://evil.example")).toBe(false);
    expect(isSafeInternalPath("/blog/../admin")).toBe(false);
    expect(isSafeInternalPath("blog/hello")).toBe(false);
    expect(isSafeInternalPath("/blog\\evil")).toBe(false);
  });

  it("routes blog comment, reply, like, and moderation notifications with item params", () => {
    expect(notificationTarget(n("BLOG_COMMENT_CREATED", { variables: { postSlug: "post-1", commentId: "c-1" } }), "customer"))
      .toBe("/blog/post-1?commentId=c-1#blog-comments");
    expect(notificationTarget(n("BLOG_COMMENT_REPLIED", { variables: { postSlug: "post-1", commentId: "c-1", replyId: "r-1" } }), "organizer"))
      .toBe("/blog/post-1?commentId=c-1&replyId=r-1#blog-comments");
    expect(notificationTarget(n("BLOG_COMMENT_LIKED", { variables: { postSlug: "post-1", commentId: "r-1", parentCommentId: "c-1" } }), "customer"))
      .toBe("/blog/post-1?commentId=c-1&replyId=r-1#blog-comments");
    expect(notificationTarget(n("BLOG_UNPUBLISHED", { variables: { postId: "p-1", revisionId: "rev-2" } }), "organizer"))
      .toBe("/organizer/my-posts/p-1/edit?revisionId=rev-2");
    expect(notificationTarget(n("BLOG_RESTORED", { variables: { slug: "restored-post" } }), "organizer"))
      .toBe("/blog/restored-post");
  });

  it("routes reviews, Q&A, and reports by role and never leaks admin/organizer routes", () => {
    // Khách hàng không bao giờ điều hướng vào /admin/* hoặc /organizer/*
    expect(notificationTarget(n("INTERACTION_REPORT_CREATED", { variables: { reportId: "rep-1" } }), "customer")).toBeNull();
    expect(notificationTarget(n("PAYOUT_APPROVED"), "customer")).toBeNull();
    expect(notificationTarget(n("EVENT_APPROVED", { variables: { eventId: "ev-1" } }), "customer")).toBeNull();
    expect(notificationTarget(n("BLOG_REJECTED", { variables: { postId: "p-1" } }), "customer")).toBeNull();
    expect(notificationTarget(n("BLOG_CHANGES_REQUESTED", { variables: { postId: "p-1" } }), "customer")).toBeNull();
    expect(notificationTarget(n("REVIEW_CREATED", { variables: { eventId: "ev-1", reviewId: "rev-1" } }), "customer"))
      .toBe("/events/ev-1?tab=reviews&reviewId=rev-1");
    expect(notificationTarget(n("REVIEW_REPLIED", { variables: { eventId: "ev-1", reviewId: "rev-1", replyId: "rep-1" } }), "customer"))
      .toBe("/events/ev-1?tab=reviews&reviewId=rev-1&replyId=rep-1");
    expect(notificationTarget(n("REVIEW_HIDDEN", { variables: { eventId: "ev-1", reviewId: "rev-1" } }), "customer"))
      .toBe("/account/reviews?tab=reviewed&reviewId=rev-1&eventId=ev-1");
    expect(notificationTarget(n("REVIEW_ELIGIBLE_REMINDER", { variables: { eventId: "ev-1" } }), "customer"))
      .toBe("/account/reviews?tab=pending&eventId=ev-1");
    expect(notificationTarget(n("EVENT_QUESTION_REPLIED", { variables: { eventId: "ev-1", commentId: "q-1", replyId: "r-1" } }), "customer"))
      .toBe("/events/ev-1?tab=qa&questionId=q-1&replyId=r-1#event-qa-section");

    // Ban tổ chức không bao giờ điều hướng vào /admin/*
    expect(notificationTarget(n("INTERACTION_REPORT_CREATED", { variables: { reportId: "rep-1" } }), "organizer")).toBeNull();
    expect(notificationTarget(n("REVIEW_CREATED", { variables: { eventId: "ev-1", reviewId: "rev-1" } }), "organizer"))
      .toBe("/organizer/events/ev-1/manage/reviews?reviewId=rev-1");
    expect(notificationTarget(n("EVENT_QUESTION_CREATED", { variables: { eventId: "ev-1", commentId: "q-1" } }), "organizer"))
      .toBe("/organizer/events/ev-1/manage/questions?questionId=q-1");

    // Admin điều hướng trang báo cáo kèm đầy đủ tham số truy vấn
    expect(notificationTarget(n("INTERACTION_REPORT_CREATED", { variables: { reportId: "rep-1", targetType: "REVIEW", targetId: "rev-1" } }), "admin"))
      .toBe("/admin/interactions/reports?reportId=rep-1&targetType=REVIEW&targetId=rev-1");
    expect(notificationTarget(n("REPORT_RESOLVED", { variables: { reportId: "rep-2", targetType: "COMMENT", targetId: "c-2" } }), "admin"))
      .toBe("/admin/interactions/reports?reportId=rep-2&targetType=COMMENT&targetId=c-2");
  });
});
