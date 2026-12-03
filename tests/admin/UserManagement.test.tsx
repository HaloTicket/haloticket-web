// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { setLanguage } from "@/i18n";
import UserManagement from "@/features/admin/UserManagement";
import AdminUserDetail from "@/features/admin/UserDetail";
import { adminUserApi } from "@/services/adminUserApi";
import { writeAdminExcel } from "@/utils/adminExcel";
import type { AdminUserListItem } from "@/types";

vi.mock("@/services/adminUserApi", () => ({
  adminUserApi: { getUsers: vi.fn(), getUserDetail: vi.fn(), getStats: vi.fn(), updateUserStatus: vi.fn(), updateUserRoles: vi.fn(), updateUserProfile: vi.fn() },
}));
vi.mock("@/utils/adminExcel", () => ({ writeAdminExcel: vi.fn() }));

const user = (index: number): AdminUserListItem => ({
  id: `id-${index}`,
  fullName: `Tên kiểm thử ${index}`,
  email: `user${index}@example.test`,
  phoneNumber: "0901234567",
  avatarUrl: "",
  gender: "",
  status: index === 2 ? "BANNED" : "ACTIVE",
  roles: index === 1 ? ["STAFF", "ORGANIZER"] : [],
  createdAt: "2026-11-30T16:01:00",
  ekycStatus: "UNVERIFIED",
});

async function setup() {
  await setLanguage("vi");
  vi.mocked(adminUserApi.getStats).mockResolvedValue({ total: 102, byRole: { STAFF: 3, ORGANIZER: 4 }, byStatus: {} });
  render(<MemoryRouter><UserManagement /></MemoryRouter>);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("shares current search, role, status, date range and ordering across pagination and all Excel pages", async () => {
  const records = Array.from({ length: 102 }, (_, index) => user(index + 1));
  vi.mocked(adminUserApi.getUsers).mockImplementation(async ({ page = 1, size = 10 }) => ({
    content: records.slice((page - 1) * size, page * size),
    totalElements: records.length,
    totalPages: Math.ceil(records.length / size),
    size,
    number: page - 1,
  }));
  await setup();
  const first = await screen.findByRole("row", { name: /Tên kiểm thử 1 ID:/ });
  expect(within(first).getByText("Nhân viên")).toBeVisible();
  expect(within(first).getByText("Ban tổ chức")).toBeVisible();
  const banned = screen.getByRole("row", { name: /Tên kiểm thử 2 ID:/ });
  expect(within(banned).getByText("Bị cấm")).toBeVisible();
  expect(within(banned).queryByText("Khách hàng")).not.toBeInTheDocument();

  const table = screen.getByRole<HTMLTableElement>("table");
  fireEvent.keyDown(table.querySelector('[data-resize-col="Người dùng"]')!, { key: "ArrowRight" });
  const width = table.querySelectorAll("col")[1].style.width;
  expect(width).not.toBe("");

  const search = screen.getByRole("searchbox");
  fireEvent.change(search, { target: { value: "user" } });
  fireEvent.keyDown(search, { key: "Enter" });
  fireEvent.change(screen.getByRole("combobox", { name: "Trạng thái" }), { target: { value: "ACTIVE" } });
  fireEvent.click(screen.getByRole("button", { name: "Nhân viên 3" }));
  fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
  fireEvent.change(screen.getByLabelText("Tham gia từ ngày"), { target: { value: "2026-11-01" } });
  fireEvent.change(screen.getByLabelText("Tham gia đến ngày"), { target: { value: "2026-11-30" } });
  fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
  const sorted = within(table).getByRole("button", { name: "Người dùng" });
  fireEvent.click(sorted);
  expect(sorted.closest("th")).toHaveAttribute("aria-sort", "ascending");
  const params = { query: "user", status: "ACTIVE", role: "STAFF", fromDate: "2026-11-01", toDate: "2026-11-30", sort: "name" };
  await waitFor(() => expect(adminUserApi.getUsers).toHaveBeenLastCalledWith({ ...params, page: 1, size: 10 }));

  fireEvent.click(await screen.findByRole("button", { name: "Trang sau" }));
  await screen.findByText("Tên kiểm thử 11");
  expect(table.tBodies[0].rows[0].cells[0]).toHaveTextContent("11");
  expect(table.querySelectorAll("col")[1].style.width).toBe(width);
  expect(adminUserApi.getUsers).toHaveBeenLastCalledWith({ ...params, page: 2, size: 10 });
  expect(screen.queryByRole("button", { name: "5" })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Xuất Excel" }));
  await waitFor(() => expect(writeAdminExcel).toHaveBeenCalledOnce());
  expect(adminUserApi.getUsers).toHaveBeenCalledWith({ ...params, page: 1, size: 100 });
  expect(adminUserApi.getUsers).toHaveBeenCalledWith({ ...params, page: 2, size: 100 });
  expect(vi.mocked(writeAdminExcel).mock.calls[0][0]).toHaveLength(103);

  fireEvent.click(screen.getByRole("button", { name: "Đặt lại" }));
  await waitFor(() => expect(adminUserApi.getUsers).toHaveBeenLastCalledWith({
    query: undefined, status: undefined, role: undefined, fromDate: undefined, toDate: undefined, sort: "newest", page: 1, size: 10,
  }));
  expect(screen.getByRole("button", { name: "Bộ lọc" })).toHaveAttribute("aria-expanded", "false");
});

it("keeps headers during errors and requires confirmation before locking", async () => {
  vi.mocked(adminUserApi.getUsers).mockRejectedValueOnce(new Error("Unavailable")).mockResolvedValue({
    content: [user(1)], totalElements: 1, totalPages: 1, size: 10, number: 0,
  });
  vi.mocked(adminUserApi.updateUserStatus).mockResolvedValue();
  await setup();
  expect(await screen.findByRole("alert")).toHaveTextContent("Lỗi tải danh sách người dùng.");
  expect(screen.getByRole("columnheader", { name: "STT" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  const more = await screen.findByRole("button", { name: "Thao tác khác" });
  fireEvent.click(more);
  const menu = document.getElementById(more.getAttribute("popoverTarget")!)!;
  fireEvent.click(within(menu).getByText("Khóa", { selector: "button" }));
  expect(adminUserApi.updateUserStatus).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Khóa tài khoản" }));
  await waitFor(() => expect(adminUserApi.updateUserStatus).toHaveBeenCalledWith("id-1", "INACTIVE", undefined));
});

it("shows loading and an empty result inside the shared table", async () => {
  let finish!: (response: Awaited<ReturnType<typeof adminUserApi.getUsers>>) => void;
  vi.mocked(adminUserApi.getUsers).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  await setup();
  expect(screen.getByRole("status")).toHaveTextContent("Đang tải");
  expect(screen.getByRole("columnheader", { name: "STT" })).toBeVisible();
  finish({ content: [], totalElements: 0, totalPages: 0, size: 10, number: 0 });
  expect(await screen.findByText("Không tìm thấy người dùng nào phù hợp.")).toBeVisible();
  expect(screen.getByRole("button", { name: "Xuất Excel" })).toBeDisabled();
});

it("keeps the existing role editor and confirms changes before sending them", async () => {
  vi.mocked(adminUserApi.getUsers).mockResolvedValue({
    content: [user(1)], totalElements: 1, totalPages: 1, size: 10, number: 0,
  });
  vi.mocked(adminUserApi.updateUserRoles).mockResolvedValue();
  await setup();
  fireEvent.click(await screen.findByRole("button", { name: "Phân quyền" }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Khách hàng/ }));
  fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
  expect(adminUserApi.updateUserRoles).not.toHaveBeenCalled();
  const confirm = screen.getByRole("alertdialog", { name: "Xác nhận đổi vai trò?" });
  fireEvent.click(within(confirm).getByRole("button", { name: "Lưu thay đổi" }));
  await waitFor(() => expect(adminUserApi.updateUserRoles).toHaveBeenCalledWith("id-1", ["STAFF", "ORGANIZER", "CUSTOMER"]));
});

it("puts edit in the more menu and refreshes after saving the changed profile fields", async () => {
  const record = { ...user(1), avatarUrl: "https://example.test/avatar.png" };
  vi.mocked(adminUserApi.getUsers)
    .mockResolvedValueOnce({ content: [record], totalElements: 1, totalPages: 1, size: 10, number: 0 })
    .mockResolvedValue({ content: [{ ...record, fullName: "Tên đã sửa" }], totalElements: 1, totalPages: 1, size: 10, number: 0 });
  vi.mocked(adminUserApi.updateUserProfile).mockResolvedValue();
  await setup();

  const row = await screen.findByRole("row", { name: /Tên kiểm thử 1 ID:/ });
  expect(within(row).queryByRole("img")).not.toBeInTheDocument();
  expect(row.querySelector("img")).toBeNull();
  expect(within(row).getByRole("link", { name: "Chi tiết" })).toBeVisible();
  expect(within(row).getByRole("button", { name: "Phân quyền" })).toBeVisible();

  const more = within(row).getByRole("button", { name: "Thao tác khác" });
  const menu = document.getElementById(more.getAttribute("popoverTarget")!)!;
  fireEvent.click(more);
  fireEvent.click(within(menu).getByText("Sửa thông tin", { selector: "button" }));
  const dialog = screen.getByRole("dialog", { name: "Sửa thông tin người dùng" });
  expect(dialog).toHaveTextContent(record.email);
  expect(within(dialog).getByRole("button", { name: "Lưu thay đổi" })).toBeDisabled();

  fireEvent.change(within(dialog).getByRole("textbox", { name: "Họ và tên" }), { target: { value: "Tên đã sửa" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Lưu thay đổi" }));
  await screen.findByText("Tên đã sửa");
  expect(adminUserApi.updateUserProfile).toHaveBeenCalledWith("id-1", { fullName: "Tên đã sửa" });
});

it("highlights the Lock Account button in red on the user detail page", async () => {
  await setLanguage("vi");
  vi.mocked(adminUserApi.getUserDetail).mockResolvedValueOnce({
    ...user(1),
    keycloakId: "kc-1",
    ekycStatus: "APPROVED",
    roles: ["CUSTOMER"],
    lastLoginAt: "2026-12-02T23:32:00",
    ekycDocumentType: "ID_CARD",
    ekycDocumentNumber: "********3822",
    ekycLegalName: "Tên kiểm thử 1",
    ekycBirthDate: "2004-05-14",
    ekycAddress: "An Giang",
    ekycFrontImageUrl: "",
    ekycBackImageUrl: "",
    ekycFaceVideoUrl: "",
    bankName: "",
    bankAccountName: "",
    bankAccountNumber: "",
    bankBranch: "",
    businessType: "",
    taxName: "",
    taxCode: "",
    taxAddress: "",
    ekycApprovedAt: "2026-09-11T10:07:02",
  });

  render(
    <MemoryRouter initialEntries={["/admin/users/id-1"]}>
      <Routes>
        <Route path="/admin/users/:userId" element={<AdminUserDetail />} />
      </Routes>
    </MemoryRouter>,
  );

  const lockButton = await screen.findByRole("button", { name: "Khóa tài khoản" });
  expect(lockButton.className).toContain("bg-rose-600");
  expect(lockButton.className).toContain("text-white");
});
