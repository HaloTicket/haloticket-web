import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { PATHS } from "@/routes/paths";
import type { NotificationItem } from "@/types";
import { openNotificationFromChrome } from "@/utils/navigateNotificationTarget";
import { resolveNotificationTarget } from "@/utils/notificationTargetResolver";

vi.mock("sonner", () => ({
  toast: {
    info: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("@/utils/notificationTargetResolver", async () => {
  const actual = await vi.importActual<typeof import("@/utils/notificationTargetResolver")>(
    "@/utils/notificationTargetResolver",
  );
  return {
    ...actual,
    resolveNotificationTarget: vi.fn(),
  };
});

const item = (overrides: Partial<NotificationItem>): NotificationItem => ({
  id: "notif-1",
  userId: "u-1",
  type: "GENERAL",
  title: "Notice",
  message: "Body",
  variablesJson: null,
  ...overrides,
});

describe("openNotificationFromChrome", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("navigates immediately for legacy financial and ticket passthrough types without calling resolver", async () => {
    const navigate = vi.fn();

    await openNotificationFromChrome(
      item({ type: "TICKETS_ISSUED", variablesJson: JSON.stringify({ bookingCode: "HALO-77" }) }),
      "customer",
      navigate,
    );
    expect(navigate).toHaveBeenCalledWith(PATHS.ORDER_DETAIL("HALO-77"));
    expect(resolveNotificationTarget).not.toHaveBeenCalled();

    await openNotificationFromChrome(
      item({ type: "PAYOUT_APPROVED" }),
      "organizer",
      navigate,
    );
    expect(navigate).toHaveBeenLastCalledWith(PATHS.REPORTS);
    expect(resolveNotificationTarget).not.toHaveBeenCalled();
  });

  it("routes ok resolved interaction targets directly", async () => {
    const navigate = vi.fn();
    vi.mocked(resolveNotificationTarget).mockResolvedValueOnce({
      status: "ok",
      url: "/blog/demo?commentId=c-1#blog-comments",
    });

    await openNotificationFromChrome(
      item({ id: "n-blog", type: "BLOG_COMMENT_CREATED", variablesJson: JSON.stringify({ postSlug: "demo", commentId: "c-1" }) }),
      "customer",
      navigate,
    );

    expect(resolveNotificationTarget).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith("/blog/demo?commentId=c-1#blog-comments");
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("shows toast.info and navigates to role inbox when target is unavailable", async () => {
    const navigate = vi.fn();
    vi.mocked(resolveNotificationTarget)
      .mockResolvedValueOnce({ status: "unavailable", reason: "Nội dung đã bị xóa." })
      .mockResolvedValueOnce({ status: "unavailable", reason: "Không còn quyền truy cập." })
      .mockResolvedValueOnce({ status: "unavailable", reason: "Báo cáo không còn tồn tại." });

    await openNotificationFromChrome(
      item({ id: "n-cust", type: "REVIEW_REPLIED" }),
      "customer",
      navigate,
    );
    expect(toast.info).toHaveBeenCalledWith("Nội dung đã bị xóa.");
    expect(navigate).toHaveBeenLastCalledWith("/notifications?notificationId=n-cust");

    await openNotificationFromChrome(
      item({ id: "n-org", type: "EVENT_QUESTION_CREATED" }),
      "organizer",
      navigate,
    );
    expect(toast.info).toHaveBeenCalledWith("Không còn quyền truy cập.");
    expect(navigate).toHaveBeenLastCalledWith("/organizer/notifications?notificationId=n-org");

    await openNotificationFromChrome(
      item({ id: "n-adm", type: "INTERACTION_REPORT_CREATED" }),
      "admin",
      navigate,
    );
    expect(toast.info).toHaveBeenCalledWith("Báo cáo không còn tồn tại.");
    expect(navigate).toHaveBeenLastCalledWith("/admin/notifications?notificationId=n-adm");
  });

  it("navigates to role inbox when resolution status is none", async () => {
    const navigate = vi.fn();
    vi.mocked(resolveNotificationTarget).mockResolvedValueOnce({ status: "none" });

    await openNotificationFromChrome(
      item({ id: "n-none", type: "GENERAL" }),
      "customer",
      navigate,
    );

    expect(toast.info).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith("/notifications?notificationId=n-none");
  });
});
