import axiosClient from "@/services/axiosClient";
import type { PageData } from "@/types/eventTransfer";

export type TransferList = "listings" | "gifts" | "issues";
export interface TransferFilters {
  q?: string; organizerId?: string; eventId?: string; status?: string; type?: string;
  severity?: string; ticketType?: string; minPrice?: string; maxPrice?: string;
  from?: string; to?: string; page: number; size: number; sort?: string; direction?: "asc" | "desc";
  recipientVerified?: string;
}
export interface TransferOption { id: string; name: string }
interface TransferOptions { organizers: TransferOption[]; eventOptions: TransferOption[] }
export interface TransferHistory { action: string; at: string; reason?: string | null; actor?: string | null }
interface TransferTicketRow {
  id: string; code: string; eventId?: string | null; eventTitle?: string | null;
  organizerName?: string | null; ticketType?: string | null; ticketIds?: string[];
  status: string; createdAt: string; expiresAt?: string | null; history: TransferHistory[];
  showtime?: string | null; seat?: string | null; ticketStatus?: string | null;
}
export interface TransferListing extends TransferTicketRow {
  seller?: string | null; buyer?: string | null; originalPrice?: number | null; price?: number | null;
  updatedAt?: string | null; feePercent?: number | null; serviceFee?: number | null; netAmount?: number | null;
  transactionId?: string | null; paymentStatus?: string | null; policyVersion?: number | null;
  minPrice?: number | null; maxPrice?: number | null; canRemove: boolean; canPause: boolean;
  sellerVerified?: boolean | null; buyerVerified?: boolean | null;
}
export interface TransferGift extends TransferTicketRow {
  sender?: string | null; recipient?: string | null; completedAt?: string | null;
  requiresEkyc?: boolean | null; recipientVerified?: boolean | null; maxGiftCount?: number | null;
  giftCount?: number | null; canCancel: boolean; ownershipStatus?: string | null;
}
export interface TransferIssue {
  id: string; type: string; title: string; description?: string | null;
  referenceId?: string | null; referenceType?: string | null;
  eventId?: string | null; eventTitle?: string | null; organizerName?: string | null;
  detectedAt: string; severity: string; status: string; history: TransferHistory[]; actionUrl?: string | null;
  canReview?: boolean; canResolve?: boolean; ticketStatus?: string | null; transferStatus?: string | null;
  paymentId?: string | null; paymentStatus?: string | null;
}
export interface TransferRows { listings: TransferListing; gifts: TransferGift; issues: TransferIssue }
export interface TransferListResponse<T> extends TransferOptions {
  page: PageData<T>; counts: Record<string, number>;
  ticketTypeOptions?: TransferOption[];
}
export interface TransferTotals { listings: number; resales: number; gifts: number }
export interface TransferEventRow {
  eventId: string; title: string; organizerName?: string | null;
  resales: number; gifts: number; openIssues: number;
}
export interface TransferOverview extends TransferOptions {
  current: TransferTotals; previous: TransferTotals; openIssues: number;
  timeline: { date: string; resales: number; gifts: number }[];
  events: PageData<TransferEventRow>;
}
export interface TransferPolicyDraft {
  resaleEnabled: boolean; minResalePercent: number; maxResalePercent: number; maxServiceFeePercent: number;
  giftEnabled: boolean; requireGiftEkyc: boolean; maxGiftCount: number;
}
export interface TransferPolicy extends TransferPolicyDraft {
  version: number; updatedAt?: string | null; updatedBy?: string | null;
}
export interface TransferPolicyImpact {
  affectedEvents: number; activeListings?: number; reservedListings?: number; pendingGifts?: number; paymentInProgress?: number;
}
export type TransferAction = "remove" | "pause" | "cancel" | "start" | "resolve";

const base = "/marketplace/admin/transfers";
const policy = "/events/transfer-platform-policy";
const pathFor = (kind: TransferList, id: string) => [base, kind, encodeURIComponent(id)].join("/");
const config = (params: TransferFilters, signal?: AbortSignal) => ({
  params: Object.fromEntries(Object.entries(params).filter(([, value]) => value !== "" && value !== undefined)),
  signal,
});

export const adminTransferApi = {
  overview: (filters: TransferFilters, signal?: AbortSignal) =>
    axiosClient.get<unknown, TransferOverview>(base + "/overview", config(filters, signal)),
  list: <K extends TransferList>(kind: K, filters: TransferFilters, signal?: AbortSignal) =>
    axiosClient.get<unknown, TransferListResponse<TransferRows[K]>>(base + "/" + kind, config(filters, signal)),
  detail: <K extends TransferList>(kind: K, id: string, signal?: AbortSignal) =>
    axiosClient.get<unknown, TransferRows[K]>(pathFor(kind, id), { signal }),
  issueCount: (signal?: AbortSignal) =>
    axiosClient.get<unknown, { openCount: number }>(base + "/issues/count", { signal }),
  act: (kind: TransferList, id: string, action: TransferAction, reason: string) => {
    const review = action === "start" || action === "resolve";
    return axiosClient.post(pathFor(kind, id) + "/" + (review ? "review" : action), {
      reason, ...(review ? { status: action === "start" ? "IN_PROGRESS" : "RESOLVED" } : {}),
    });
  },
  policy: (signal?: AbortSignal) => axiosClient.get<unknown, TransferPolicy>(policy, { signal }),
  impact: (draft: TransferPolicyDraft, expectedVersion: number) =>
    axiosClient.post<unknown, TransferPolicyImpact>(base + "/policy-impact", { ...draft, expectedVersion }),
  save: (draft: TransferPolicyDraft, expectedVersion: number) =>
    axiosClient.put<unknown, TransferPolicy>(policy, { ...draft, expectedVersion }),
};
