// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import AdminUserDetail from "@/features/admin/UserDetail";
import { setLanguage } from "@/i18n";
import { adminUserApi } from "@/services/adminUserApi";
import type { AdminUserDetailResponse } from "@/types";

vi.mock("@/services/adminUserApi", () => ({
  adminUserApi: { getUserDetail: vi.fn(), updateUserStatus: vi.fn(), updateUserProfile: vi.fn() },
}));

const user: AdminUserDetailResponse = {
  id: "user-1",
  keycloakId: "external-1",
  email: "user@example.test",
  fullName: "Người dùng kiểm thử",
  phoneNumber: "",
  avatarUrl: "",
  gender: "",
  status: "BANNED",
  roles: ["STAFF", "ORGANIZER"],
  createdAt: "2026-11-30T10:00:00",
  lastLoginAt: "",
  ekycStatus: "APPROVED",
  ekycDocumentType: "CCCD",
  ekycDocumentNumber: "",
  ekycLegalName: "Tên trên giấy tờ",
  ekycBirthDate: "",
  ekycAddress: "",
  ekycFrontImageUrl: "",
  ekycBackImageUrl: "",
  ekycFaceVideoUrl: "",
  ekycApprovedAt: "2026-12-01T15:30:00",
  bankName: "",
  bankBranch: "",
  bankAccountName: "",
  bankAccountNumber: "",
  businessType: "",
  taxName: "Đơn vị có thông tin thuế",
  taxCode: "",
  taxAddress: "",
};

async function setup(record = user) {
  await setLanguage("vi");
  vi.mocked(adminUserApi.getUserDetail).mockResolvedValue(record);
  render(
    <MemoryRouter initialEntries={["/users/external-1"]}>
      <Routes><Route path="/users/:userId" element={<AdminUserDetail />} /></Routes>
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { name: record.fullName });
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it("renders the actual account status, approved eKYC, roles, and available tax information", async () => {
  await setup();
  expect(screen.getByText("user-1")).toBeVisible();
  expect(screen.getByText("external-1")).toBeVisible();
  expect(screen.getByText("Bị cấm")).toBeVisible();
  expect(screen.getByText("Đã xác minh KYC")).toBeVisible();
  expect(screen.getByText("Tên trên giấy tờ")).toBeVisible();
  expect(screen.getByText("Nhân viên")).toBeVisible();
  expect(screen.getByText("Ban tổ chức")).toBeVisible();
  expect(screen.getByText("Đơn vị có thông tin thuế")).toBeVisible();
  expect(screen.queryByText("Khác")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Mở khóa" }));
  expect(adminUserApi.updateUserStatus).not.toHaveBeenCalled();
  const confirm = screen.getByRole("alertdialog", { name: "Mở khóa" });
  fireEvent.click(within(confirm).getByRole("button", { name: "Mở khóa" }));
  await waitFor(() => expect(adminUserApi.updateUserStatus).toHaveBeenCalledWith("user-1", "ACTIVE"));
});

it("prefills roles and status, asks for confirmation, and refreshes after a combined save", async () => {
  await setup({ ...user, status: "ACTIVE", ekycStatus: "REQUIRES_UPDATE" });
  expect(screen.getByText("KYC cần bổ sung")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Sửa thông tin" }));
  const dialog = screen.getByRole("dialog", { name: "Sửa thông tin người dùng" });
  const status = within(dialog).getByRole("combobox", { name: "Trạng thái" });
  expect(status).toHaveValue("ACTIVE");
  fireEvent.click(within(dialog).getByText("Nhân viên, Ban tổ chức"));
  expect(within(dialog).getByRole("checkbox", { name: "Nhân viên" })).toBeChecked();
  fireEvent.click(within(dialog).getByRole("checkbox", { name: "Khách hàng" }));
  fireEvent.change(status, { target: { value: "BANNED" } });
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Họ và tên" }), { target: { value: "Tên đã sửa" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Lưu thay đổi" }));
  expect(adminUserApi.updateUserProfile).not.toHaveBeenCalled();

  const confirm = screen.getByRole("alertdialog", { name: "Xác nhận thay đổi tài khoản?" });
  expect(confirm).toHaveTextContent("Hoạt động → Bị cấm");
  fireEvent.change(within(confirm).getByRole("textbox", { name: "Lý do (không bắt buộc)" }), { target: { value: "Lý do kiểm thử" } });
  vi.mocked(adminUserApi.getUserDetail).mockResolvedValue({ ...user, fullName: "Tên đã sửa", roles: [...user.roles, "CUSTOMER"] });
  fireEvent.click(within(confirm).getByRole("button", { name: "Lưu thay đổi" }));
  expect(await screen.findByRole("heading", { name: "Tên đã sửa" })).toBeVisible();
  expect(adminUserApi.updateUserProfile).toHaveBeenCalledWith("user-1", {
    fullName: "Tên đã sửa", roles: ["STAFF", "ORGANIZER", "CUSTOMER"], status: "BANNED", reason: "Lý do kiểm thử",
  });
});
