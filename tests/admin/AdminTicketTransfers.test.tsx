// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@/i18n";
import AdminTicketTransfers from "@/features/admin/transfers/AdminTicketTransfers";
import { allowedActions, parseTransferPolicy } from "@/features/admin/transfers/transferPresentation";
import type { TransferGift, TransferIssue, TransferListing } from "@/services/adminTransferApi";

const api = vi.hoisted(() => ({
  issueCount: vi.fn(), overview: vi.fn(), list: vi.fn(), detail: vi.fn(),
  act: vi.fn(), policy: vi.fn(), impact: vi.fn(), save: vi.fn(),
}));
vi.mock("@/services/adminTransferApi", () => ({ adminTransferApi: api }));

const options = { organizers: [], eventOptions: [] };
const emptyPage = { content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 };
const totals = { listings: 0, resales: 0, gifts: 0 };
const listing: TransferListing = {
  id: "list-1", code: "RS-1", eventTitle: "Sự kiện thử nghiệm",
  ticketType: "VIP", status: "ACTIVE", createdAt: "2026-12-01T02:00:00Z",
  canPause: true, canRemove: true, history: [],
};
const gift: TransferGift = {
  id: "gift-1", code: "GF-1", status: "PENDING", createdAt: "2026-12-01T02:00:00Z",
  canCancel: true, history: [],
};
const issue: TransferIssue = {
  id: "OWNERSHIP_TRANSFER_FAILED:1", type: "OWNERSHIP_TRANSFER_FAILED", title: "Đã thanh toán nhưng chưa chuyển vé",
  detectedAt: "2026-12-01T02:00:00Z", status: "OPEN", severity: "CRITICAL", canReview: true, canResolve: false,
  actionUrl: "/admin/reconciliation?transferIssue=OWNERSHIP_TRANSFER_FAILED%3A1", history: [],
};
const policy = {
  version: 3, resaleEnabled: true, minResalePercent: 80, maxResalePercent: 120, maxServiceFeePercent: 5,
  giftEnabled: true, requireGiftEkyc: false, maxGiftCount: 3,
};
const renderRoute = (query = "") => {
  const router = createMemoryRouter([{ path: "/admin/market/resale", element: <AdminTicketTransfers /> }], {
    initialEntries: ["/admin/market/resale" + query],
  });
  render(<RouterProvider router={router} />);
  return router;
};
const response = (row: TransferListing | TransferGift | TransferIssue) => ({
  ...options, counts: { ALL: 1, [row.status]: 1 },
  page: { ...emptyPage, content: [row], totalElements: 1, totalPages: 1 },
});

beforeEach(() => {
  vi.resetAllMocks();
  api.issueCount.mockResolvedValue({ openCount: 1 });
  api.overview.mockResolvedValue({ ...options, current: totals, previous: totals, openIssues: 1, timeline: [], events: emptyPage });
  api.list.mockImplementation(async (kind) => response(kind === "issues" ? issue : kind === "gifts" ? gift : listing));
  api.detail.mockImplementation(async (kind) => kind === "issues" ? issue : kind === "gifts" ? gift : listing);
  api.act.mockResolvedValue(undefined);
  api.policy.mockResolvedValue(policy);
  api.impact.mockResolvedValue({ affectedEvents: 2, activeListings: 3, reservedListings: 1, pendingGifts: 4 });
  api.save.mockResolvedValue({ ...policy, maxGiftCount: 2, version: 4 });
});
afterEach(cleanup);

describe("Admin ticket transfers", () => {
  it("uses the active tab URL and gives gifts their own table without financial columns", async () => {
    const router = renderRoute("?tab=gifts&eventId=ev-1");
    expect(screen.getByRole("tab", { name: "Tặng vé" }).getAttribute("aria-selected")).toBe("true");
    expect(await screen.findByText("GF-1")).toBeTruthy();
    expect(api.list).toHaveBeenCalledWith("gifts", expect.objectContaining({ eventId: "ev-1" }), expect.any(AbortSignal));
    expect(screen.queryByRole("columnheader", { name: /Giá đăng bán/ })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Bán lại vé" }));
    expect(await screen.findByText("RS-1")).toBeTruthy();
    expect(router.state.location.search).toBe("?tab=listings&eventId=ev-1");
  });

  it("requires a reason before acting on a listing and refreshes the affected data", async () => {
    renderRoute("?tab=listings");
    fireEvent.click(await screen.findByRole("button", { name: "Xem chi tiết" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(await within(dialog).findByRole("button", { name: "Tạm khóa tin đăng" }));
    const confirmation = await screen.findByRole("alertdialog");
    const confirm = within(confirmation).getByRole("button", { name: "Xác nhận" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(within(confirmation).getByRole("textbox", { name: "Lý do" }), { target: { value: "Kiểm tra vi phạm" } });
    fireEvent.click(confirm);
    await waitFor(() => expect(api.act).toHaveBeenCalledWith("listings", "list-1", "pause", "Kiểm tra vi phạm"));
    await waitFor(() => expect(api.list.mock.calls.length).toBeGreaterThan(1));
  });

  it("links payment issues to the original reconciliation workflow without offering resolution", async () => {
    renderRoute("?tab=issues");
    fireEvent.click(await screen.findByRole("button", { name: "Xem chi tiết" }));
    const dialog = await screen.findByRole("dialog");
    expect((await within(dialog).findByRole("link", { name: "Mở đối soát đơn hàng" })).getAttribute("href")).toBe(issue.actionUrl);
    expect(within(dialog).queryByRole("button", { name: "Đánh dấu đã xử lý" })).toBeNull();
  });

  it("reads policy, previews impact, and writes with the version only after confirmation", async () => {
    renderRoute("?tab=policy");
    const count = await screen.findByRole("spinbutton", { name: /Số lần tặng tối đa/ }) as HTMLInputElement;
    expect(count.value).toBe("3");
    fireEvent.change(count, { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    const confirmation = await screen.findByRole("alertdialog");
    expect(api.impact).toHaveBeenCalledWith(expect.objectContaining({ maxGiftCount: 2 }), 3);
    expect(api.save).not.toHaveBeenCalled();
    expect(within(confirmation).getByText("Sự kiện có cấu hình cần cập nhật")).toBeTruthy();
    fireEvent.click(within(confirmation).getByRole("button", { name: "Xác nhận lưu" }));
    await waitFor(() => expect(api.save).toHaveBeenCalledWith(expect.objectContaining({ maxGiftCount: 2 }), 3));
    expect(await screen.findByText(/Phiên bản 4/)).toBeTruthy();
  });

  it("rejects a reversed range and preserves the configured unlimited sentinel", () => {
    const draft = { ...policy, minResalePercent: "80", maxResalePercent: "120", maxServiceFeePercent: "5", maxGiftCount: "0" };
    expect(parseTransferPolicy(draft)?.maxGiftCount).toBe(0);
    expect(parseTransferPolicy({ ...draft, minResalePercent: "130" })).toBeUndefined();
    expect(parseTransferPolicy({ ...draft, maxServiceFeePercent: "101" })).toBeUndefined();
    expect(parseTransferPolicy({ ...draft, maxGiftCount: "1.5" })).toBeUndefined();
    expect(allowedActions({ ...listing, status: "RESERVED", canPause: false, canRemove: false })).toEqual([]);
  });
});
