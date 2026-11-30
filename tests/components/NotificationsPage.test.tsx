// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import { CustomerNotificationsPage, OrganizerNotificationsPage } from "@/features/notifications/NotificationsPage";
import AdminNotifications from "@/features/admin/AdminNotifications";
import { PATHS } from "@/routes/paths";
import { notificationApi } from "@/services/notificationApi";
import { organizerProfileApi } from "@/services/organizerProfileApi";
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
  initReactI18next: { type: "3rdParty", init: () => {} },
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

vi.mock("@/services/notificationApi", () => ({
  notificationApi: {
    getUserNotificationsPage: vi.fn().mockRejectedValue(new Error("fallback")),
    listModeration: vi.fn().mockResolvedValue({ items: [], total: 0 }),
    markNotificationAsRead: vi.fn().mockResolvedValue({}),
    markNotificationAsUnread: vi.fn().mockResolvedValue({}),
    markAllNotificationsAsRead: vi.fn().mockResolvedValue([]),
    deleteNotification: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock("@/services/organizerProfileApi", () => ({
  organizerProfileApi: {
    getMyOrganizations: vi.fn().mockResolvedValue([]),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe("NotificationsPage (Customer & Organizer)", () => {
  it("renders the expanded customer notification inbox with search, filters, and order deep link", async () => {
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
    expect(screen.getByRole("button", { name: "Chưa đọc (1)" })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Tìm thông báo" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Quan trọng" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /^(Chưa đọc\s*)?Xuất vé thành công/ }));

    const openLink = await screen.findByRole("link", { name: /Mở nội dung liên quan/ });
    expect(openLink.getAttribute("href")).toBe(PATHS.ORDER_DETAIL("HALO-999"));
  });

  it("renders the expanded organizer notification inbox using outlet context and links blog notifications", async () => {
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
    expect(screen.getByRole("button", { name: "Chưa đọc (1)" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /^(Chưa đọc\s*)?Bài viết Blog bị từ chối/ }));

    const openLink = await screen.findByRole("link", { name: /Mở nội dung liên quan/ });
    expect(openLink.getAttribute("href")).toBe(PATHS.ORGANIZER_POST_EDIT("post-123"));
  });

  it("uses server /page filtering, category counts, and organizer options when available", async () => {
    vi.mocked(organizerProfileApi.getMyOrganizations).mockResolvedValueOnce([
      {
        id: "org-1",
        slug: "genzania",
        name: "GenZania Studio",
        verificationStatus: "VERIFIED",
        status: "ACTIVE",
        role: "OWNER",
        permissions: [],
        manageableEventCount: 2,
      },
    ]);
    vi.mocked(notificationApi.getUserNotificationsPage).mockResolvedValue({
      items: [
        {
          id: "srv-1",
          userId: "kc-1",
          type: "REVIEW_CREATED",
          inboxCategory: "INTERACTION",
          organizerId: "org-1",
          organizerName: "GenZania Studio",
          title: "Đánh giá mới từ server",
          message: "Khách đã đánh giá 5 sao",
          readStatus: false,
          createdAt: new Date().toISOString(),
        },
      ],
      page: 0,
      size: 20,
      total: 1,
      totalPages: 1,
      unreadCount: 3,
      countsByCategory: { INTERACTION: 1 },
    });

    const organizerState = {
      ...mockSocketState,
      notifications: [],
      unreadCount: 0,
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

    await waitFor(() => {
      expect(screen.getByText("Đánh giá mới từ server")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Chưa đọc (3)" })).toBeTruthy();
    });

    const orgSelect = await screen.findByRole("combobox", { name: "Ban tổ chức" });
    expect(within(orgSelect).getByText("GenZania Studio")).toBeTruthy();

    fireEvent.change(orgSelect, { target: { value: "org-1" } });
    await waitFor(() => {
      expect(vi.mocked(notificationApi.getUserNotificationsPage)).toHaveBeenLastCalledWith(
        "kc-1",
        expect.objectContaining({ channel: "ALL", organizerId: "org-1" }),
        expect.anything(),
      );
    });
  });

  it("AdminNotifications loads personal and shared ADMIN inbox together via includeAdmin=true", async () => {
    vi.mocked(notificationApi.getUserNotificationsPage).mockResolvedValueOnce({
      items: [
        {
          id: "adm-personal-1",
          userId: "kc-1",
          type: "INTERACTION_REPORT_CREATED",
          inboxCategory: "INTERACTION",
          title: "Báo cáo bình luận mới",
          message: "Có báo cáo chờ xử lý",
          readStatus: false,
          createdAt: new Date().toISOString(),
        },
        {
          id: "adm-shared-1",
          userId: "ADMIN",
          type: "NEW_EVENT_APPROVAL",
          inboxCategory: "EVENT",
          title: "Sự kiện mới chờ duyệt",
          message: "EV_123 đang chờ duyệt",
          readStatus: false,
          createdAt: new Date().toISOString(),
        },
      ],
      page: 0,
      size: 20,
      total: 2,
      totalPages: 1,
      unreadCount: 2,
      countsByCategory: { INTERACTION: 1, EVENT: 1 },
    });

    render(
      <MemoryRouter initialEntries={[PATHS.ADMIN_NOTIFICATIONS]}>
        <Routes>
          <Route element={<Outlet context={mockSocketState} />}>
            <Route path={PATHS.ADMIN_NOTIFICATIONS} element={<AdminNotifications />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Báo cáo bình luận mới")).toBeTruthy();
      expect(screen.getByText("Sự kiện mới chờ duyệt")).toBeTruthy();
    });

    expect(vi.mocked(notificationApi.getUserNotificationsPage)).toHaveBeenCalledWith(
      "kc-1",
      expect.objectContaining({ channel: "PUBLIC", includeAdmin: true }),
      expect.anything(),
    );
  });
});
