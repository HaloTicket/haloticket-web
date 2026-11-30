// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { NotificationInbox } from "@/components/notifications/NotificationInbox";
import type { NotificationItem } from "@/types";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: "vi" } }) }));
afterEach(cleanup);

const now = new Date().toISOString();
const older = new Date(Date.now() - 6 * 86400000).toISOString();
const notifications: NotificationItem[] = [
  { id: "shared", userId: "ADMIN", type: "EVENT_UPDATED", title: "Cập nhật sự kiện", message: "Cần xem xét", createdAt: now },
  { id: "personal", userId: "user-1", type: "SYSTEM_ANNOUNCEMENT", title: "Bảo trì", message: "Dòng một\n<strong>Dòng hai</strong>", priority: "URGENT", createdAt: now },
  { id: "organizer", userId: "user-1", type: "ORGANIZER_ANNOUNCEMENT", source: "ORGANIZER", eventTitle: "Vietnam Game Expo", category: "PROMOTION", title: "Giảm giá vé", message: "Ưu đãi", priority: "IMPORTANT", readStatus: true, createdAt: older },
];

function setup(props: Partial<React.ComponentProps<typeof NotificationInbox>> = {}) {
  const handlers = { onMarkAsRead: vi.fn(), onDelete: vi.fn().mockResolvedValue(true), onNotificationClick: vi.fn(), onMarkAllAsRead: vi.fn() };
  render(<MemoryRouter><NotificationInbox compact notifications={notifications} {...handlers} {...props} /></MemoryRouter>);
  return handlers;
}

it("marks a compact announcement read when opening its plain text detail", () => {
  const { onMarkAsRead, onDelete, onNotificationClick } = setup();

  expect(screen.queryByRole("button", { name: "Xóa thông báo" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Đánh dấu đã đọc" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Thao tác: Bảo trì" }));
  expect(screen.getByRole("menuitem", { name: "Đánh dấu đã đọc" })).toBeTruthy();
  fireEvent.click(screen.getByRole("menuitem", { name: "Xóa thông báo" }));
  expect(onDelete).toHaveBeenCalledExactlyOnceWith("personal");
  expect(screen.queryByRole("menu")).toBeNull();

  fireEvent.click(within(screen.getByRole("group", { name: "Bảo trì" })).getByRole("button", { name: /Bảo trì.*Dòng một/ }));
  const detail = screen.getByRole("article", { name: "Chi tiết thông báo" });
  expect(within(detail).getByText("Khẩn cấp")).toBeTruthy();
  expect(detail.textContent).toContain("<strong>Dòng hai</strong>");
  expect(detail.querySelector("strong")).toBeNull();
  expect(onMarkAsRead).toHaveBeenCalledExactlyOnceWith("personal");
  expect(onNotificationClick).not.toHaveBeenCalled();
});

it("marks an unread row on open in the full inbox and skips an already-read row", () => {
  const onMarkAsRead = vi.fn();
  const onMarkAllAsRead = vi.fn();
  const onNotificationClick = vi.fn();
  render(<MemoryRouter><NotificationInbox notifications={notifications} onNotificationClick={onNotificationClick} onMarkAllAsRead={onMarkAllAsRead} onMarkAsRead={onMarkAsRead} /></MemoryRouter>);

  fireEvent.click(screen.getByRole("button", { name: /Bảo trì.*Dòng một/ }));
  expect(screen.getByRole("article", { name: "Chi tiết thông báo" }).textContent).toContain("Bảo trì");
  expect(onMarkAsRead).toHaveBeenCalledExactlyOnceWith("personal");
  expect(onNotificationClick).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole("button", { name: /Giảm giá vé.*Ưu đãi/ }));
  expect(onMarkAsRead).toHaveBeenCalledExactlyOnceWith("personal");

  fireEvent.click(screen.getByRole("button", { name: "Đánh dấu tất cả đã đọc" }));
  expect(onMarkAllAsRead).toHaveBeenCalledTimes(1);
});

it("starts mark-read before opening a compact notification that navigates", () => {
  const { onMarkAsRead, onNotificationClick } = setup();
  fireEvent.click(screen.getByRole("button", { name: /^Từ HaloTicket · Sự kiện\s*Cập nhật sự kiện/ }));

  expect(onMarkAsRead).toHaveBeenCalledExactlyOnceWith("shared");
  expect(onNotificationClick).toHaveBeenCalledExactlyOnceWith(notifications[0]);
  expect(onMarkAsRead.mock.invocationCallOrder[0]).toBeLessThan(onNotificationClick.mock.invocationCallOrder[0]);
});

it("never offers deletion for the shared admin notification and marks it read from the menu", () => {
  const { onMarkAsRead } = setup();
  fireEvent.click(screen.getByRole("button", { name: "Thao tác: Cập nhật sự kiện" }));
  expect(screen.queryByRole("menuitem", { name: "Xóa thông báo" })).toBeNull();
  fireEvent.click(screen.getByRole("menuitem", { name: "Đánh dấu đã đọc" }));
  expect(onMarkAsRead).toHaveBeenCalledExactlyOnceWith("shared");
});

it("closes the item menu with Escape without closing the surrounding panel and restores focus", () => {
  const outer = vi.fn();
  render(<div onKeyDown={outer}><MemoryRouter><NotificationInbox compact notifications={notifications} onNotificationClick={vi.fn()} onMarkAllAsRead={vi.fn()} onMarkAsRead={vi.fn()} /></MemoryRouter></div>);
  const trigger = screen.getByRole("button", { name: "Thao tác: Bảo trì" });
  fireEvent.click(trigger);
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  fireEvent.keyDown(screen.getByRole("menuitem", { name: "Đánh dấu đã đọc" }), { key: "Escape" });
  expect(screen.queryByRole("menu")).toBeNull();
  expect(document.activeElement).toBe(trigger);
  expect(outer).not.toHaveBeenCalled();
});

it("groups by day, labels the source and promotions, and filters Important to include Urgent", () => {
  setup();
  expect(screen.getByRole("heading", { name: "Hôm nay" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Trước đó" })).toBeTruthy();
  expect(screen.getByText("Từ BTC · Vietnam Game Expo")).toBeTruthy();
  expect(screen.getByText("Quảng bá & ưu đãi")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Quan trọng" }));
  expect(screen.getByText("Bảo trì")).toBeTruthy();
  expect(screen.getByText("Giảm giá vé")).toBeTruthy();
  expect(screen.queryByText("Cập nhật sự kiện")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: /Chưa đọc/ }));
  expect(screen.queryByText("Giảm giá vé")).toBeNull();
});

it("treats a notification without a source as HaloTicket", () => {
  setup();
  expect(screen.getByText("Từ HaloTicket · Sự kiện")).toBeTruthy();
});

it("shows the Internal badge and organizer source consistently for staff visibility and INTERNAL category", () => {
  const staffNotifications: NotificationItem[] = [
    {
      id: "staff-vis",
      userId: "user-1",
      type: "ORGANIZER_ANNOUNCEMENT",
      source: "ORGANIZER",
      eventTitle: "GenZania",
      category: "EVENT_UPDATE",
      visibility: "STAFF",
      title: "Phân công cổng A",
      message: "Có mặt trước 17:00",
      createdAt: now,
    },
    {
      id: "staff-cat",
      userId: "user-1",
      type: "ORGANIZER_ANNOUNCEMENT",
      eventTitle: "GenZania",
      category: "INTERNAL",
      title: "Họp nội bộ",
      message: "Phòng điều hành",
      createdAt: now,
    },
  ];
  setup({ notifications: staffNotifications });
  expect(screen.getAllByText("Nội bộ")).toHaveLength(2);
  expect(screen.getAllByText("Từ BTC · GenZania")).toHaveLength(2);
});

describe("NotificationInbox enhanced filters, grouped badges, moderation notes, pagination, and unavailable target fallback", () => {
  it("filters by inbox category chips and organizer dropdown, and resets filters", () => {
    const rich: NotificationItem[] = [
      {
        id: "blog-1",
        userId: "u1",
        type: "BLOG_COMMENT_LIKED",
        inboxCategory: "BLOG",
        organizerId: "org-1",
        organizerName: "Moonlight",
        aggregatedCount: 3,
        title: "3 người thích bình luận",
        message: "Bài viết hậu trường",
        variablesJson: JSON.stringify({ reason: "Nội dung đã được duyệt bổ sung" }),
        createdAt: now,
      },
      {
        id: "fin-1",
        userId: "u1",
        type: "PAYOUT_APPROVED",
        inboxCategory: "FINANCE",
        organizerId: "org-2",
        organizerName: "Sunrise",
        title: "Đã duyệt rút tiền",
        message: "Khoản chi trả đã chuyển",
        createdAt: now,
      },
    ];

    render(
      <MemoryRouter>
        <NotificationInbox
          notifications={rich}
          organizers={[
            { id: "org-1", name: "Moonlight" },
            { id: "org-2", name: "Sunrise" },
          ]}
          onNotificationClick={vi.fn()}
          onMarkAllAsRead={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("×3")).toBeTruthy();

    fireEvent.change(screen.getByRole("combobox", { name: "Danh mục thông báo" }), { target: { value: "FINANCE" } });
    expect(screen.getByText("Đã duyệt rút tiền")).toBeTruthy();
    expect(screen.queryByText("3 người thích bình luận")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Đặt lại" }));
    expect(screen.getByText("3 người thích bình luận")).toBeTruthy();

    fireEvent.change(screen.getByRole("combobox", { name: "Ban tổ chức" }), { target: { value: "org-1" } });
    expect(screen.getByText("3 người thích bình luận")).toBeTruthy();
    expect(screen.queryByText("Đã duyệt rút tiền")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /3 người thích bình luận/ }));
    const detail = screen.getByRole("article", { name: "Chi tiết thông báo" });
    expect(within(detail).getByText("Lý do kiểm duyệt")).toBeTruthy();
    expect(within(detail).getByText("Nội dung đã được duyệt bổ sung")).toBeTruthy();
    expect(within(detail).getByRole("button", { name: "Quay lại danh sách" })).toBeTruthy();
  });

  it("shows review metadata and distinct view and reply actions for an organizer", async () => {
    const url = "/organizer/events/event-1/manage/reviews?reviewId=review-1";
    const item: NotificationItem = {
      id: "n-review", userId: "u1", type: "REVIEW_CREATED",
      title: "Có đánh giá mới cho sự kiện", message: "Khách đã gửi đánh giá.",
    };
    render(
      <MemoryRouter initialEntries={["/organizer/notifications?notificationId=n-review"]}>
        <NotificationInbox
          role="organizer" notifications={[item]}
          onNotificationClick={vi.fn()} onMarkAllAsRead={vi.fn()}
          getTarget={() => url}
          resolveTarget={async () => ({ status: "ok", url, detail: {
            actorName: "Nguyễn Đức Anh", eventTitle: "Halo Music Fest", rating: 5, reviewContent: "Âm thanh rất tốt.",
          } })}
        />
      </MemoryRouter>,
    );
    const reply = await screen.findByRole("link", { name: "Phản hồi đánh giá" });
    expect(reply.getAttribute("href")).toBe(`${url}&reply=1`);
    expect(screen.getByRole("link", { name: "Xem chi tiết đánh giá" }).getAttribute("href")).toBe(url);
    expect(screen.getByText("Nguyễn Đức Anh")).toBeTruthy();
    expect(screen.getByText("Âm thanh rất tốt.")).toBeTruthy();
  });

  it("shows human-readable unavailable notice when resolveTarget resolves unavailable and emits server pagination queries", async () => {
    const onQueryChange = vi.fn();
    const resolveTarget = vi.fn().mockResolvedValue({
      status: "unavailable",
      reason: "Bài viết Blog này đã bị gỡ hoặc không còn khả dụng.",
    });

    const items: NotificationItem[] = [
      {
        id: "n-gone",
        userId: "u1",
        type: "BLOG_APPROVED",
        title: "Bài viết đã duyệt",
        message: "Xem ngay",
        variablesJson: JSON.stringify({ slug: "deleted-post" }),
        createdAt: now,
      },
    ];

    render(
      <MemoryRouter>
        <NotificationInbox
          notifications={items}
          onNotificationClick={vi.fn()}
          onMarkAllAsRead={vi.fn()}
          getTarget={() => "/blog/deleted-post"}
          resolveTarget={resolveTarget}
          serverPagination={{
            page: 0,
            totalPages: 3,
            total: 42,
            unreadCount: 5,
            countsByCategory: { BLOG: 10 },
            onQueryChange,
          }}
        />
      </MemoryRouter>,
    );

    const pagination = screen.getByRole("navigation", { name: "Phân trang" });
    expect(pagination.textContent).toContain("1 / 3");
    expect(screen.getByText("42")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Trang tiếp" }));
    expect(onQueryChange).toHaveBeenCalledWith({
      status: "all",
      category: "ALL",
      organizerId: "",
      q: "",
      page: 1,
    });

    fireEvent.click(screen.getByRole("button", { name: /Bài viết đã duyệt/ }));
    await waitFor(() => {
      expect(screen.getByText("Bài viết Blog này đã bị gỡ hoặc không còn khả dụng.")).toBeTruthy();
    });
    expect(screen.queryByRole("link", { name: /Mở nội dung liên quan/ })).toBeNull();
  });
});
