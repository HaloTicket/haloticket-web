import { describe, expect, it } from "vitest";
import { adminNotificationTarget } from "@/utils/adminNotificationTarget";
import { PATHS } from "@/routes/paths";
import type { NotificationItem } from "@/types";

const item = (type: string, variablesJson?: string): NotificationItem => ({ id: "n1", userId: "ADMIN", type, title: "t", message: "m", variablesJson });

describe("adminNotificationTarget", () => {
  it("opens the reconciliation page for a payment that needs a person", () => {
    expect(adminNotificationTarget(item("PAYMENT_EXCEPTION"))).toBe(PATHS.ADMIN_RECONCILIATION);
  });
  it("keeps the event approval target for event notifications", () => {
    expect(adminNotificationTarget(item("NEW_EVENT_APPROVAL"))).toBe(PATHS.ADMIN_EVENTS_APPROVAL);
    expect(adminNotificationTarget(item("EVENT_UPDATED"))).toBe(PATHS.ADMIN_EVENTS_APPROVAL);
  });
  it("routes BLOG_SUBMITTED directly to the pending blog moderation detail", () => {
    expect(adminNotificationTarget(item("BLOG_SUBMITTED", JSON.stringify({ revisionId: "28eefd84-30d6-49a8-bfc9-78d116d1f3bc" }))))
      .toBe(PATHS.ADMIN_BLOG_MODERATION_DETAIL("28eefd84-30d6-49a8-bfc9-78d116d1f3bc"));
    expect(adminNotificationTarget(item("BLOG_SUBMITTED"))).toBe(PATHS.ADMIN_BLOG_MODERATION);
  });
  it("has no target for other types (they stay in the inbox)", () => {
    expect(adminNotificationTarget(item("GENERAL"))).toBeNull();
    expect(adminNotificationTarget(item("payment_exception"))).toBeNull();
  });
  it("keeps announcement text in the inbox even when it contains an event reference", () => {
    expect(adminNotificationTarget({ ...item("SYSTEM_ANNOUNCEMENT"), message: "Cập nhật EV_MUA_HE" })).toBeNull();
  });
});
