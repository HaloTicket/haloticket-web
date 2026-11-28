// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import { CustomerNotificationsPage, OrganizerNotificationsPage } from "@/features/notifications/NotificationsPage";
import { PATHS } from "@/routes/paths";
import type { NotificationItem } from "@/types";

const mockSocketState = {
  notifications: [] as NotificationItem[],
  unreadCount: 0,
  loading: false,
  error: null as string | null,
  readError: null as string | null,
  latestToast: null,
  pendingIds: new Set<string>(),
  markingAll: false,
  markAsRead: vi.fn(),
  markAsUnread: vi.fn(),
  markAllAsRead: vi.fn(),
  removeNotification: vi.fn(),
  clearToast: vi.fn(),
  reload: vi.fn(),
};

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "vi" } }),
}));

vi.mock("@/hooks/useNotificationSocket", () => ({
  useNotificationSocket: () => mockSocketState,
}));

vi.mock("@/services/keycloakSession", () => ({
  getKeycloakSession: () => ({
    isAuthenticated: () => true,
    getCurrentToken: () => null,
  }),
}));

vi.mock("@/services/userApi", () => ({
  getCachedUserProfile: () => ({ id: "u-1", keycloakId: "kc-1", roles: ["USER"] }),
  parseJwt: () => null,
  userApi: { getProfile: vi.fn().mockResolvedValue(null) },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe("NotificationsPage (Customer & Organizer)", () => {
  it("renders the expanded customer notification inbox with search, filters, and order deep link", () => {
    mockSocketState.notifications = [
      {
        id: "n-order",
        userId: "u-1",
        type: "TICKETS_ISSUED",
        title: "Xuất vé thành công",
        message: "Đơn hàng HALO-999 đã sẵn sàng.",
        variablesJson: JSON.stringify({ bookingCode: "HALO-999" }),
        readStatus: false,
        createdAt: new Date().toISOString(),
      },
    ];
    mockSocketState.unreadCount = 1;

    render(
      <MemoryRouter initialEntries={[PATHS.NOTIFICATIONS]}>
        <Routes>
          <Route path={PATHS.NOTIFICATIONS} element={<CustomerNotificationsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Thông báo" })).toBeTruthy();
    expect(screen.getByText("1 chưa đọc")).toBeTruthy();
    expect(screen.getByPlaceholderText("Tìm kiếm...")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Quan trọng" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /^Từ HaloTicket.*Xuất vé thành công/ }));

    const openLink = screen.getByRole("link", { name: /Mở nội dung liên quan/ });
    expect(openLink.getAttribute("href")).toBe(PATHS.ORDER_DETAIL("HALO-999"));
  });

  it("renders the expanded organizer notification inbox using outlet context and links blog notifications", () => {
    const organizerState = {
      ...mockSocketState,
      unreadCount: 1,
      notifications: [
        {
          id: "n-blog-rej",
          userId: "u-1",
          type: "BLOG_REJECTED",
          title: "Bài viết Blog bị từ chối",
          message: "Vui lòng cập nhật lại ảnh bìa.",
          variablesJson: JSON.stringify({ postId: "post-123" }),
          readStatus: false,
          createdAt: new Date().toISOString(),
        },
      ],
    };

    render(
      <MemoryRouter initialEntries={[PATHS.ORGANIZER_NOTIFICATIONS]}>
        <Routes>
          <Route element={<Outlet context={organizerState} />}>
            <Route path={PATHS.ORGANIZER_NOTIFICATIONS} element={<OrganizerNotificationsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Thông báo Ban tổ chức" })).toBeTruthy();
    expect(screen.getByText("1 chưa đọc")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /^Từ HaloTicket.*Bài viết Blog bị từ chối/ }));

    const openLink = screen.getByRole("link", { name: /Mở nội dung liên quan/ });
    expect(openLink.getAttribute("href")).toBe(PATHS.ORGANIZER_POST_EDIT("post-123"));
  });
});
