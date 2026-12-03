import {
  FiActivity, FiBarChart2, FiBell, FiCalendar, FiCheckSquare, FiDollarSign, FiFileText,
  FiGrid, FiHome, FiLayout, FiMapPin, FiMessageSquare, FiSettings, FiShield, FiSliders,
  FiRepeat, FiUserCheck, FiUsers, FiZap,
} from "react-icons/fi";
import { LuBuilding2 } from "react-icons/lu";
import type { IconType } from "react-icons";
import { PATHS } from "@/routes/paths";

export type AdminLabel = (vi: string, en: string) => string;
export interface AdminNavItem { path: string; label: string; english: string; icon: IconType; description: string }
export interface AdminNavGroup extends AdminNavItem { id: string; items: AdminNavItem[] }
const P = PATHS;
const item = (path: string, label: string, english: string, icon: IconType, description = ""): AdminNavItem => ({ path, label, english, icon, description });

const overview = item(P.ADMIN_DASHBOARD, "Tổng quan", "Overview", FiHome);
const approval = item(P.ADMIN_EVENTS_APPROVAL, "Kiểm duyệt sự kiện", "Event moderation", FiCheckSquare, "Xem hồ sơ, duyệt hoặc yêu cầu sửa sự kiện.");
const venue = item(P.ADMIN_VENUES_MANAGEMENT, "Quản lý địa điểm", "Venue management", FiMapPin, "Quản lý thông tin, sức chứa và xác minh địa điểm.");
const transfers = item(P.ADMIN_RESALE_TICKETS, "Chuyển nhượng vé", "Ticket transfers", FiRepeat, "Quản lý bán lại vé, tặng vé và chính sách chuyển nhượng.");
const users = item(P.ADMIN_USER_MANAGEMENT, "Quản lý người dùng", "User management", FiUsers);
const organizers = item(P.ADMIN_ORGANIZERS, "Quản lý Ban tổ chức", "Organizer management", LuBuilding2);
const ekyc = item(P.ADMIN_IDENTITY_VERIFICATION, "Duyệt hồ sơ eKYC", "eKYC approval", FiUserCheck);
const finance = item(P.ADMIN_FINANCE, "Quản lý tài chính", "Finance management", FiDollarSign);
const reconciliation = item(P.ADMIN_RECONCILIATION, "Đối soát đơn hàng", "Order reconciliation", FiShield);
const ads = item(P.ADMIN_HOMEPAGE_CONTENT, "Nội dung & Ads", "Content & Advertising", FiLayout, "Quản lý nội dung trang chủ và banner.");
const categories = item(P.ADMIN_EVENT_CATEGORIES, "Danh mục sự kiện", "Event categories", FiGrid, "Thêm, sắp xếp, ẩn hiện các danh mục sự kiện.");
const blog = item(P.ADMIN_BLOG, "Quản lý bài viết", "Post management", FiFileText, "Quản lý nội dung và kiểm duyệt bài viết Blog.");
const interactions = item(P.ADMIN_INTERACTIONS, "Tương tác", "Interactions", FiMessageSquare, "Kiểm duyệt đánh giá, bình luận và xử lý báo cáo vi phạm.");
const reports = item(P.ADMIN_EVENT_REPORTS, "Báo cáo & thống kê", "Reports & statistics", FiBarChart2, "So sánh doanh thu, đơn thanh toán và vé bán theo sự kiện.");
const analysis = item(P.ADMIN_AI_ANALYTICS, "Phân tích & đề xuất AI", "AI analysis & recommendations", FiZap, "Phân tích câu hỏi quản trị và xem gợi ý có nguồn đối chiếu.");
const permissions = item(P.ADMIN_USERS_PERMISSIONS, "Quản lý phân quyền", "Permissions management", FiUserCheck);
const configuration = item(P.ADMIN_CATEGORIES_CONFIG, "Cấu hình hệ thống", "System configuration", FiSliders);
const monitoring = item(P.ADMIN_SYSTEM_MONITORING, "Giám sát hệ thống", "System monitoring", FiActivity);
const notifications = item(P.ADMIN_NOTIFICATIONS, "Thông báo hệ thống", "System notifications", FiBell);
const settings = item(P.ADMIN_SETTINGS, "Cài đặt", "Settings", FiSettings);

export const adminNavGroups: AdminNavGroup[] = [
  { ...overview, id: "overview", items: [overview] },
  { ...item(P.ADMIN_EVENT_MANAGEMENT, "Sự kiện & Vé", "Events & tickets", FiCalendar, "Kiểm duyệt, địa điểm và kết quả tổ chức sự kiện."), id: "events", items: [approval, venue, transfers] },
  { ...item(users.path, "Người dùng & Tổ chức", "Users & organizers", FiUsers), id: "users", items: [users, organizers] },
  { ...item(finance.path, "Tài chính & Giao dịch", "Finance & transactions", FiDollarSign), id: "finance", items: [finance, reconciliation] },
  { ...item(P.ADMIN_CONTENT, "Nội dung & Tương tác", "Content & interactions", FiGrid, "Tổ chức nội dung hiển thị trên nền tảng HaloTicket."), id: "content", items: [ads, categories, blog, interactions] },
  { ...item(P.ADMIN_AI, "Báo cáo & Phân tích", "Reports & analytics", FiBarChart2, "Tra cứu, phân tích và đề xuất dựa trên dữ liệu."), id: "reports", items: [reports, analysis] },
  { ...item(settings.path, "Quản trị hệ thống", "System administration", FiSettings), id: "system", items: [monitoring, notifications, settings] },
];

const additionalPages: Partial<Record<string, AdminNavItem[]>> = {
  users: [ekyc],
  system: [permissions, configuration],
};

function groupPages(group: AdminNavGroup) {
  return [...group.items, ...(additionalPages[group.id] ?? [])];
}

export const adminSearchPages = adminNavGroups.flatMap((group) => groupPages(group).map((item) => ({ group, item })));

export const adminAccountGroups = [
  { label: "Tác vụ quản trị", english: "Admin operations", items: [approval, reports, users, finance, venue] },
  { label: "Cấu hình hệ thống", english: "System configuration", items: [permissions, configuration, monitoring, settings] },
];

export function resolveAdminNavigation(pathname: string) {
  const path = pathname.replace(/\/+$/, "");
  const current = path === P.ADMIN_SYSTEM_SETTINGS ? settings.path : path;
  for (const group of adminNavGroups) {
    const navigation = groupPages(group).find(({ path }) => current === path || current.startsWith(path + "/"));
    if (navigation) {
      const detail = (navigation === approval || navigation === reports) && current !== navigation.path
        ? current.slice(navigation.path.length + 1).split("/")[0] : undefined;
      let eventId = detail;
      if (detail) { try { eventId = decodeURIComponent(detail); } catch { /* Invalid encoded path. */ } }
      return { group, item: navigation, eventId, isGroup: false };
    }
    if (current === group.path) {
      const hubItems = group.id === "events" ? [...group.items, reports] : group.id === "reports" ? [analysis] : group.items;
      return { group: { ...group, items: hubItems }, item: group, eventId: undefined, isGroup: true };
    }
  }
  return null;
}

export type AdminCounts = Partial<Record<string, number>>;
