// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { createAnnouncement, getAnnouncement } = vi.hoisted(() => ({
  createAnnouncement: vi.fn(),
  getAnnouncement: vi.fn(),
}));
vi.mock("@/services/notificationApi", () => ({ notificationApi: { createAnnouncement, getAnnouncement } }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

import { AdminAnnouncementForm } from "@/features/admin/components/AdminAnnouncementForm";

function confirmSend() {
  fireEvent.click(screen.getByRole("button", { name: "Gửi thông báo" }));
  const dialog = screen.getByRole("alertdialog");
  expect(within(dialog).getByText("Tất cả tài khoản")).toBeTruthy();
  fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận gửi" }));
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe("AdminAnnouncementForm", () => {
  it("replays the same normalized payload with the same request ID and changes it after an edit", async () => {
    createAnnouncement.mockRejectedValue(new Error("offline"));
    render(<AdminAnnouncementForm />);
    fireEvent.change(screen.getByLabelText("Tiêu đề"), { target: { value: "  Bảo trì  " } });
    fireEvent.change(screen.getByLabelText("Nội dung"), { target: { value: "  Vào tối nay  " } });
    fireEvent.click(screen.getByRole("radio", { name: /Quan trọng/ }));

    confirmSend();
    await screen.findByText("Không thể gửi thông báo. Vui lòng thử lại.");
    confirmSend();
    await screen.findByText("Không thể gửi thông báo. Vui lòng thử lại.");
    const first = createAnnouncement.mock.calls[0][0];
    expect(first).toMatchObject({ title: "Bảo trì", message: "Vào tối nay", priority: "IMPORTANT", audience: { kind: "ALL" }, sendEmail: false });
    expect(createAnnouncement.mock.calls[1][0]).toEqual(first);

    fireEvent.change(screen.getByLabelText("Tiêu đề"), { target: { value: "Cập nhật" } });
    confirmSend();
    await screen.findByText("Không thể gửi thông báo. Vui lòng thử lại.");
    expect(createAnnouncement.mock.calls[2][0].requestId).not.toBe(first.requestId);
  });

  it("supports sending notifications with email enabled and displays email progress", async () => {
    createAnnouncement.mockResolvedValue({
      id: "a-email",
      status: "COMPLETED",
      recipientCount: 4,
      deliveredCount: 4,
      sendEmail: true,
      emailDeliveredCount: 3,
      emailFailedCount: 1,
    });
    render(<AdminAnnouncementForm />);
    fireEvent.change(screen.getByLabelText("Tiêu đề"), { target: { value: "Thông báo quan trọng" } });
    fireEvent.change(screen.getByLabelText("Nội dung"), { target: { value: "Vui lòng kiểm tra lịch sự kiện." } });
    fireEvent.click(screen.getByRole("checkbox", { name: /Gửi kèm qua email/ }));

    fireEvent.click(screen.getByRole("button", { name: "Gửi thông báo" }));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("Hộp thư HaloTicket & Email")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận gửi" }));

    await screen.findByText("Hoàn tất với lỗi gửi email");
    expect(createAnnouncement.mock.calls[0][0]).toMatchObject({
      title: "Thông báo quan trọng",
      message: "Vui lòng kiểm tra lịch sự kiện.",
      sendEmail: true,
    });
    expect(screen.getByText(/Số email đã gửi/)).toBeTruthy();
    expect(screen.getByText("3 / 4")).toBeTruthy();
    expect(screen.getByText(/1 không gửi được/)).toBeTruthy();
  });

  it("allows a second send while the first job runs and preserves the next draft when either job finishes", async () => {
    vi.useFakeTimers();
    createAnnouncement
      .mockResolvedValueOnce({ id: "first", status: "QUEUED", recipientCount: 0, deliveredCount: 0, sendEmail: true })
      .mockResolvedValueOnce({ id: "second", status: "QUEUED", recipientCount: 0, deliveredCount: 0 });
    getAnnouncement.mockImplementation(async (id: string) => id === "first"
      ? { id, status: "COMPLETED", recipientCount: 4, deliveredCount: 4, sendEmail: true, emailDeliveredCount: 3, emailFailedCount: 1 }
      : { id, status: "FAILED", recipientCount: 0, deliveredCount: 0, errorCode: "NO_ELIGIBLE_RECIPIENTS" });
    render(<AdminAnnouncementForm />);
    const title = screen.getByLabelText("Tiêu đề");
    const message = screen.getByLabelText("Nội dung");
    fireEvent.change(title, { target: { value: "Thông báo đầu" } });
    fireEvent.change(message, { target: { value: "Nội dung đầu" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /Gửi kèm qua email/ }));
    confirmSend();
    await act(async () => {});
    expect(title).toBeEnabled();
    expect(title).toHaveValue("");
    expect(screen.getByRole("button", { name: "Gửi thông báo" })).toBeEnabled();

    fireEvent.change(title, { target: { value: "Thông báo tiếp theo" } });
    fireEvent.change(message, { target: { value: "Nội dung tiếp theo" } });
    confirmSend();
    await act(async () => {});
    fireEvent.change(title, { target: { value: "Bản nháp mới" } });
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });

    expect(getAnnouncement.mock.calls.map(([id]) => id)).toEqual(expect.arrayContaining(["first", "second"]));
    const first = screen.getByRole("status", { name: "Thông báo đầu" });
    const second = screen.getByRole("status", { name: "Thông báo tiếp theo" });
    expect(within(first).getByText("Hoàn tất với lỗi gửi email")).toBeVisible();
    expect(within(first).getByText(/1 không gửi được/)).toBeVisible();
    expect(within(second).getByText("Gửi thông báo thất bại")).toBeVisible();
    expect(title).toHaveValue("Bản nháp mới");
  });

  it("polls a queued announcement and aborts the active poll on unmount", async () => {
    vi.useFakeTimers();
    createAnnouncement.mockResolvedValue({ id: "a-1", status: "QUEUED", recipientCount: 0, deliveredCount: 0 });
    getAnnouncement.mockImplementation(() => new Promise(() => {}));
    const { unmount } = render(<AdminAnnouncementForm />);
    fireEvent.change(screen.getByLabelText("Tiêu đề"), { target: { value: "Bảo trì" } });
    fireEvent.change(screen.getByLabelText("Nội dung"), { target: { value: "Vào tối nay" } });
    confirmSend();
    await act(async () => {});
    expect(screen.getByText("Đang chờ xử lý")).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(getAnnouncement).toHaveBeenCalledOnce();
    const [id, signal] = getAnnouncement.mock.calls[0];
    expect(id).toBe("a-1");
    expect(signal.aborted).toBe(false);

    unmount();
    expect(signal.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(6000);
    expect(getAnnouncement).toHaveBeenCalledOnce();
  });
});
