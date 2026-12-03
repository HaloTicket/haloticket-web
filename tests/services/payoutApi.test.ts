import { afterEach, describe, expect, it, vi } from "vitest";
import axiosClient from "@/services/axiosClient";
import { payoutApi } from "@/services/payoutApi";

vi.mock("@/services/axiosClient", () => ({ default: { get: vi.fn() } }));

afterEach(() => vi.clearAllMocks());

describe("payoutApi organizer detail adapter", () => {
  it("maps backend timeline and payout account snapshot aliases", async () => {
    vi.mocked(axiosClient.get).mockResolvedValue({
      id: "payout-123",
      eventId: "event-1",
      organizerUserId: "organizer-1",
      grossAmount: 1_000_000,
      platformFee: 50_000,
      netAmount: 950_000,
      status: "PENDING",
      createdAt: "2026-10-30T10:00:00Z",
      updatedAt: "2026-10-30T10:00:00Z",
      bankNameSnapshot: "Halo Bank",
      accountHolderSnapshot: "Nguyen Van A",
      maskedAccountNumber: "•••• 1234",
      allowedActions: ["CANCEL"],
      timeline: [
        { at: "2026-10-30T10:00:00Z", reason: "Yêu cầu đã được ghi nhận" },
        { at: "not-a-date", reason: "Bỏ qua bản ghi thiếu thời gian" },
      ],
    });

    const detail = await payoutApi.getOrganizerPayout("payout-123");

    expect(axiosClient.get).toHaveBeenCalledWith("/payouts/organizer/payout-123");
    expect(detail.accountSnapshot).toEqual({ bankName: "Halo Bank", accountHolder: "Nguyen Van A", accountNumberMasked: "•••• 1234" });
    expect(detail.timeline).toEqual([{ status: "", occurredAt: "2026-10-30T10:00:00Z", publicMessage: "Yêu cầu đã được ghi nhận" }]);
  });
});

describe("payoutApi admin records", () => {
  it("resolves older requests by exact event and matching organizer ownership", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce([
      { id: "one", eventId: "event-1", organizerUserId: "owner" },
      { id: "two", eventId: "event-1", organizerUserId: "former-owner" },
      { id: "three", eventId: "event-2", eventName: "New DTO", organizerName: "Canonical name" },
    ]).mockResolvedValueOnce({
      id: "event-1", title: "Event one", organizer: { userId: "owner", name: "Verified owner" },
    });
    const queue = await payoutApi.getAdminPayoutQueue();
    expect(queue[0]).toMatchObject({ eventName: "Event one", organizerName: "Verified owner" });
    expect(queue[1]).toMatchObject({ eventName: "Event one", organizerName: undefined });
    expect(queue[2].organizerName).toBe("Canonical name");
    expect(axiosClient.get).toHaveBeenCalledTimes(2);
    expect(axiosClient.get).toHaveBeenNthCalledWith(2, "/events/event-1");
  });

  it("masks the account snapshot again and preserves unknown verification", async () => {
    vi.mocked(axiosClient.get).mockResolvedValueOnce({
      id: "paid", status: "COMPLETED", eventId: "event-1", organizerUserId: "owner",
      organizerName: "Current DTO", accountSnapshot: { accountNumber: "1234••••5678", bankName: "Bank" },
      timeline: [{ status: "COMPLETED", at: "2026-11-10T20:13:21" }, { status: "BOGUS" }],
    });
    const payout = await payoutApi.getAdminPayout("paid");
    expect(payout.accountSnapshot?.accountNumberMasked).toBe("•••• 5678");
    expect(payout.payoutAccountVerified).toBeUndefined();
    expect(payout.timeline).toEqual([{ status: "COMPLETED", occurredAt: "2026-11-10T20:13:21" }]);
    expect(axiosClient.get).toHaveBeenCalledTimes(1);
  });
});
