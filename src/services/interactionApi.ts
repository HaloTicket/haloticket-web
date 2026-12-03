import axios from "axios";
import axiosClient from "./axiosClient";
import type {
  AdminCommentItem,
  AdminInteractionDetail,
  AdminInteractionSummaryDto,
  AdminReviewItem,
  BlogCommentSort,
  CommentItem,
  CreateCommentRequest,
  CreateReportRequest,
  CreateReviewRequest,
  EligibleEventItem,
  HelpfulStatusResponse,
  InteractionRiskAssessment,
  InteractionRiskFilter,
  ModerationLogItem,
  MyReviewItem,
  OrganizerReviewItem,
  OrganizerReviewSummaryDto,
  PageResult,
  PresignReviewMediaResponse,
  PublicReviewItem,
  RatingSummaryDto,
  ReportItem,
  ReviewEligibilityResponse,
  ReviewMediaUploadResponse,
  ReviewReplyDto,
  UpdateReviewRequest,
} from "@/types/interaction";

const INTERACTION_ERROR_MESSAGES: Record<string, string> = {
  UNAUTHENTICATED: "Vui lòng đăng nhập để thực hiện thao tác này.",
  TICKET_NOT_CHECKED_IN: "Bạn cần check-in tham gia sự kiện trước khi gửi đánh giá.",
  EVENT_NOT_ENDED: "Bạn chỉ có thể đánh giá sau khi sự kiện hoặc suất diễn bạn tham dự đã kết thúc.",
  EVENT_CANCELLED: "Không thể đánh giá sự kiện đã bị hủy.",
  CONFLICT_OF_INTEREST: "Thành viên Ban tổ chức hoặc nhân sự sự kiện không thể tự đánh giá sự kiện này.",
  REVIEW_ALREADY_EXISTS: "Bạn đã gửi đánh giá cho sự kiện này rồi.",
  ATTENDANCE_VERIFICATION_UNAVAILABLE: "Hệ thống đang xác minh dữ liệu tham dự, vui lòng thử lại sau ít phút.",
  ALREADY_REPORTED: "Bạn đã báo cáo nội dung này trước đó và báo cáo đang chờ xử lý.",
  REPORT_ALREADY_EXISTS: "Bạn đã báo cáo nội dung này trước đó và báo cáo đang chờ xử lý.",
  CONTENT_TOO_LONG: "Nội dung vượt quá 2.000 ký tự cho phép.",
  CONTENT_REQUIRED: "Vui lòng nhập nội dung trước khi gửi.",
  INVALID_RATING: "Vui lòng chọn số sao đánh giá từ 1 đến 5.",
  INVALID_REVIEW_MEDIA: "Tối đa 5 ảnh hợp lệ (JPG, PNG, WebP tối đa 5 MB) cho mỗi đánh giá.",
  MEDIA_ACCESS_DENIED: "Bạn không có quyền sử dụng tệp ảnh này.",
  MEDIA_NOT_OWNED: "Tệp ảnh chưa được xác thực tải lên từ tài khoản của bạn.",
  RATE_LIMIT_EXCEEDED: "Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.",
};

export function getInteractionErrorMessage(error: unknown, fallback = "Đã có lỗi xảy ra. Vui lòng thử lại."): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { code?: string; message?: string } | undefined;
    if (data?.code && INTERACTION_ERROR_MESSAGES[data.code]) {
      return INTERACTION_ERROR_MESSAGES[data.code];
    }
    if (data?.message && data.message.trim()) {
      return data.message;
    }
  } else if (error && typeof error === "object") {
    const maybe = error as { response?: { data?: { code?: string; message?: string } }; message?: string };
    const code = maybe.response?.data?.code;
    if (code && INTERACTION_ERROR_MESSAGES[code]) {
      return INTERACTION_ERROR_MESSAGES[code];
    }
    if (maybe.response?.data?.message) {
      return maybe.response.data.message;
    }
    if (maybe.message) {
      return maybe.message;
    }
  }
  return fallback;
}

export interface ReviewQueryParams {
  eventId?: string;
  rating?: number;
  hasMedia?: boolean;
  sortBy?: "newest" | "helpful" | "highest" | "lowest";
  focusId?: string;
  page?: number;
  pageSize?: number;
}

export interface OrganizerReviewQueryParams {
  organizerId?: string;
  eventId?: string;
  rating?: number;
  replyStatus?: "REPLIED" | "UNREPLIED";
  keyword?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: string;
  sortDirection?: "ASC" | "DESC";
  focusId?: string;
  page?: number;
  pageSize?: number;
}

function buildOrganizerReviewQuery(params: OrganizerReviewQueryParams = {}): string {
  const query = new URLSearchParams();
  if (params.organizerId) query.set("organizerId", params.organizerId);
  if (params.eventId) query.set("eventId", params.eventId);
  if (params.rating) query.set("rating", String(params.rating));
  if (params.replyStatus) query.set("replyStatus", params.replyStatus);
  if (params.keyword?.trim()) query.set("keyword", params.keyword.trim());
  if (params.dateFrom) query.set("dateFrom", params.dateFrom);
  if (params.dateTo) query.set("dateTo", params.dateTo);
  if (params.sortBy) query.set("sortBy", params.sortBy);
  if (params.sortDirection) query.set("sortDirection", params.sortDirection);
  if (params.focusId?.trim()) query.set("focusId", params.focusId.trim());
  query.set("page", String(params.page ?? 0));
  query.set("pageSize", String(params.pageSize ?? 10));
  return query.toString();
}

export const interactionApi = {
  getEventReviews: async (eventId: string, params: ReviewQueryParams = {}): Promise<PageResult<PublicReviewItem>> => {
    const query = new URLSearchParams();
    if (params.rating) query.set("rating", String(params.rating));
    if (params.hasMedia) query.set("hasMedia", "true");
    if (params.sortBy) query.set("sortBy", params.sortBy);
    if (params.focusId?.trim()) query.set("focusId", params.focusId.trim());
    query.set("page", String(params.page ?? 0));
    query.set("pageSize", String(params.pageSize ?? 10));
    const response = await axiosClient.get(`/events/${encodeURIComponent(eventId)}/reviews?${query.toString()}`);
    return response as unknown as PageResult<PublicReviewItem>;
  },

  getEventRatingSummary: async (eventId: string): Promise<RatingSummaryDto> => {
    const response = await axiosClient.get(`/events/${encodeURIComponent(eventId)}/rating-summary`);
    return response as unknown as RatingSummaryDto;
  },

  getEventReviewEligibility: async (eventId: string): Promise<ReviewEligibilityResponse> => {
    const response = await axiosClient.get(`/events/${encodeURIComponent(eventId)}/review-eligibility`);
    return response as unknown as ReviewEligibilityResponse;
  },

  createReview: async (eventId: string, payload: CreateReviewRequest): Promise<MyReviewItem> => {
    const response = await axiosClient.post(`/events/${encodeURIComponent(eventId)}/reviews`, payload);
    return response as unknown as MyReviewItem;
  },

  updateReview: async (reviewId: string, payload: UpdateReviewRequest): Promise<MyReviewItem> => {
    const response = await axiosClient.patch(`/reviews/${encodeURIComponent(reviewId)}`, payload);
    return response as unknown as MyReviewItem;
  },

  deleteReview: async (reviewId: string): Promise<void> => {
    await axiosClient.delete(`/reviews/${encodeURIComponent(reviewId)}`);
  },

  markReviewHelpful: async (reviewId: string): Promise<HelpfulStatusResponse> => {
    const response = await axiosClient.post(`/reviews/${encodeURIComponent(reviewId)}/helpful`);
    return response as unknown as HelpfulStatusResponse;
  },

  unmarkReviewHelpful: async (reviewId: string): Promise<HelpfulStatusResponse> => {
    const response = await axiosClient.delete(`/reviews/${encodeURIComponent(reviewId)}/helpful`);
    return response as unknown as HelpfulStatusResponse;
  },

  getMyReviews: async (page = 0, pageSize = 10, focusId?: string): Promise<PageResult<MyReviewItem>> => {
    const query = new URLSearchParams();
    query.set("page", String(page));
    query.set("pageSize", String(pageSize));
    if (focusId?.trim()) query.set("focusId", focusId.trim());
    const response = await axiosClient.get(`/me/reviews?${query.toString()}`);
    return response as unknown as PageResult<MyReviewItem>;
  },

  getEligibleEvents: async (): Promise<EligibleEventItem[]> => {
    const response = await axiosClient.get("/me/reviews/eligible-events");
    return Array.isArray(response) ? (response as EligibleEventItem[]) : [];
  },

  getOrganizerRatingSummary: async (idOrSlug: string): Promise<RatingSummaryDto> => {
    const response = await axiosClient.get(`/organizers/${encodeURIComponent(idOrSlug)}/rating-summary`);
    return response as unknown as RatingSummaryDto;
  },

  getOrganizerReviews: async (idOrSlug: string, params: ReviewQueryParams = {}): Promise<PageResult<PublicReviewItem>> => {
    const query = new URLSearchParams();
    if (params.eventId) query.set("eventId", params.eventId);
    if (params.rating) query.set("rating", String(params.rating));
    if (params.hasMedia) query.set("hasMedia", "true");
    if (params.sortBy) query.set("sortBy", params.sortBy);
    if (params.focusId?.trim()) query.set("focusId", params.focusId.trim());
    query.set("page", String(params.page ?? 0));
    query.set("pageSize", String(params.pageSize ?? 10));
    const response = await axiosClient.get(`/organizers/${encodeURIComponent(idOrSlug)}/reviews?${query.toString()}`);
    return response as unknown as PageResult<PublicReviewItem>;
  },

  getEventQuestions: async (
    eventId: string,
    params: { keyword?: string; page?: number; pageSize?: number; focusId?: string } = {},
  ): Promise<PageResult<CommentItem>> => {
    const query = new URLSearchParams();
    if (params.keyword?.trim()) query.set("keyword", params.keyword.trim());
    if (params.focusId?.trim()) query.set("focusId", params.focusId.trim());
    query.set("page", String(params.page ?? 0));
    query.set("pageSize", String(params.pageSize ?? 10));
    const response = await axiosClient.get(`/events/${encodeURIComponent(eventId)}/questions?${query.toString()}`);
    return response as unknown as PageResult<CommentItem>;
  },

  getBlogComments: async (
    postId: string, page = 0, pageSize = 10, sortBy: BlogCommentSort = "newest", focusId?: string,
  ): Promise<PageResult<CommentItem>> => {
    const query = new URLSearchParams();
    query.set("page", String(page));
    query.set("pageSize", String(pageSize));
    query.set("sortBy", sortBy);
    if (focusId?.trim()) query.set("focusId", focusId.trim());
    const response = await axiosClient.get(
      `/blog/posts/${encodeURIComponent(postId)}/comments?${query.toString()}`,
    );
    return response as unknown as PageResult<CommentItem>;
  },

  createComment: async (payload: CreateCommentRequest): Promise<CommentItem> => {
    const response = await axiosClient.post("/comments", payload);
    return response as unknown as CommentItem;
  },

  updateComment: async (commentId: string, content: string): Promise<CommentItem> => {
    const response = await axiosClient.patch(`/comments/${encodeURIComponent(commentId)}`, { content });
    return response as unknown as CommentItem;
  },

  deleteComment: async (commentId: string): Promise<void> => {
    await axiosClient.delete(`/comments/${encodeURIComponent(commentId)}`);
  },

  setBlogCommentLike: async (commentId: string, liked: boolean): Promise<{ likeCount: number; liked: boolean }> => {
    const url = `/comments/${encodeURIComponent(commentId)}/like`;
    const response = liked ? await axiosClient.put(url) : await axiosClient.delete(url);
    return response as unknown as { likeCount: number; liked: boolean };
  },

  createReport: async (payload: CreateReportRequest): Promise<ReportItem> => {
    const response = await axiosClient.post("/interactions/reports", payload);
    return response as unknown as ReportItem;
  },

  getOrganizerScopedReviews: async (
    params: OrganizerReviewQueryParams = {},
  ): Promise<PageResult<OrganizerReviewItem>> => {
    const response = await axiosClient.get(`/organizer/reviews?${buildOrganizerReviewQuery(params)}`);
    return response as unknown as PageResult<OrganizerReviewItem>;
  },

  getOrganizerReviewSummary: async (
    params: { organizerId?: string; eventId?: string } = {},
  ): Promise<OrganizerReviewSummaryDto> => {
    const query = new URLSearchParams();
    if (params.organizerId) query.set("organizerId", params.organizerId);
    if (params.eventId) query.set("eventId", params.eventId);
    const qs = query.toString();
    const response = await axiosClient.get(qs ? `/organizer/reviews/summary?${qs}` : "/organizer/reviews/summary");
    return response as unknown as OrganizerReviewSummaryDto;
  },

  getOrganizerEventReviews: async (
    eventId: string,
    params: OrganizerReviewQueryParams = {},
  ): Promise<PageResult<OrganizerReviewItem>> => {
    const response = await axiosClient.get(
      `/organizer/events/${encodeURIComponent(eventId)}/reviews?${buildOrganizerReviewQuery(params)}`,
    );
    return response as unknown as PageResult<OrganizerReviewItem>;
  },

  getOrganizerEventQuestions: async (
    eventId: string,
    params: { keyword?: string; answered?: boolean; dateFrom?: string; dateTo?: string; focusId?: string; page?: number; pageSize?: number } = {},
  ): Promise<PageResult<CommentItem>> => {
    const query = new URLSearchParams();
    if (params.keyword?.trim()) query.set("keyword", params.keyword.trim());
    if (params.answered !== undefined) query.set("answered", String(params.answered));
    if (params.dateFrom) query.set("dateFrom", params.dateFrom);
    if (params.dateTo) query.set("dateTo", params.dateTo);
    if (params.focusId?.trim()) query.set("focusId", params.focusId.trim());
    query.set("page", String(params.page ?? 0));
    query.set("pageSize", String(params.pageSize ?? 10));
    const response = await axiosClient.get(
      `/organizer/events/${encodeURIComponent(eventId)}/questions?${query.toString()}`,
    );
    return response as unknown as PageResult<CommentItem>;
  },

  createReviewReply: async (reviewId: string, content: string): Promise<ReviewReplyDto> => {
    const response = await axiosClient.post(
      `/organizer/reviews/${encodeURIComponent(reviewId)}/reply`,
      { content },
    );
    return response as unknown as ReviewReplyDto;
  },

  updateReviewReply: async (reviewId: string, content: string): Promise<ReviewReplyDto> => {
    const response = await axiosClient.patch(
      `/organizer/reviews/${encodeURIComponent(reviewId)}/reply`,
      { content },
    );
    return response as unknown as ReviewReplyDto;
  },

  deleteReviewReply: async (reviewId: string): Promise<void> => {
    await axiosClient.delete(`/organizer/reviews/${encodeURIComponent(reviewId)}/reply`);
  },

  replyToEventQuestion: async (questionId: string, content: string): Promise<CommentItem> => {
    const response = await axiosClient.post(
      `/organizer/questions/${encodeURIComponent(questionId)}/reply`,
      { content },
    );
    return response as unknown as CommentItem;
  },

  adminListReviews: async (params: {
    keyword?: string;
    organizerId?: string;
    eventId?: string;
    rating?: number;
    status?: string;
    reportedOnly?: boolean;
    dateFrom?: string;
    dateTo?: string;
    risk?: InteractionRiskFilter;
    sortBy?: "createdAt" | "rating" | "riskScore";
    sortDirection?: "ASC" | "DESC";
    page?: number;
    pageSize?: number;
  } = {}): Promise<PageResult<AdminReviewItem>> => {
    const query = new URLSearchParams();
    if (params.keyword?.trim()) query.set("keyword", params.keyword.trim());
    if (params.organizerId) query.set("organizerId", params.organizerId);
    if (params.eventId) query.set("eventId", params.eventId);
    if (params.rating) query.set("rating", String(params.rating));
    if (params.status) query.set("status", params.status);
    if (params.reportedOnly) query.set("reportedOnly", "true");
    if (params.dateFrom) query.set("dateFrom", params.dateFrom);
    if (params.dateTo) query.set("dateTo", params.dateTo);
    if (params.risk) query.set("risk", params.risk);
    if (params.sortBy) query.set("sortBy", params.sortBy);
    if (params.sortDirection) query.set("sortDirection", params.sortDirection);
    query.set("page", String(params.page ?? 0));
    query.set("pageSize", String(params.pageSize ?? 10));
    const response = await axiosClient.get(`/admin/interactions/reviews?${query.toString()}`);
    return response as unknown as PageResult<AdminReviewItem>;
  },

  adminListComments: async (params: {
    keyword?: string;
    targetType?: string;
    status?: string;
    reportedOnly?: boolean;
    dateFrom?: string;
    dateTo?: string;
    risk?: InteractionRiskFilter;
    sortBy?: "createdAt" | "riskScore";
    sortDirection?: "ASC" | "DESC";
    page?: number;
    pageSize?: number;
  } = {}): Promise<PageResult<AdminCommentItem>> => {
    const query = new URLSearchParams();
    if (params.keyword?.trim()) query.set("keyword", params.keyword.trim());
    if (params.targetType) query.set("targetType", params.targetType);
    if (params.status) query.set("status", params.status);
    if (params.reportedOnly) query.set("reportedOnly", "true");
    if (params.dateFrom) query.set("dateFrom", params.dateFrom);
    if (params.dateTo) query.set("dateTo", params.dateTo);
    if (params.risk) query.set("risk", params.risk);
    if (params.sortBy) query.set("sortBy", params.sortBy);
    if (params.sortDirection) query.set("sortDirection", params.sortDirection);
    query.set("page", String(params.page ?? 0));
    query.set("pageSize", String(params.pageSize ?? 10));
    const response = await axiosClient.get(`/admin/interactions/comments?${query.toString()}`);
    return response as unknown as PageResult<AdminCommentItem>;
  },

  adminListReports: async (params: {
    status?: string;
    targetType?: string;
    keyword?: string;
    dateFrom?: string;
    dateTo?: string;
    grouped?: boolean;
    risk?: InteractionRiskFilter;
    sortBy?: "createdAt" | "riskScore";
    sortDirection?: "ASC" | "DESC";
    page?: number;
    pageSize?: number;
  } = {}): Promise<PageResult<ReportItem>> => {
    const query = new URLSearchParams();
    if (params.status) query.set("status", params.status);
    if (params.targetType) query.set("targetType", params.targetType);
    if (params.keyword) query.set("keyword", params.keyword);
    if (params.dateFrom) query.set("dateFrom", params.dateFrom);
    if (params.dateTo) query.set("dateTo", params.dateTo);
    query.set("grouped", String(params.grouped ?? true));
    if (params.risk) query.set("risk", params.risk);
    if (params.sortBy) query.set("sortBy", params.sortBy);
    if (params.sortDirection) query.set("sortDirection", params.sortDirection);
    query.set("page", String(params.page ?? 0));
    query.set("pageSize", String(params.pageSize ?? 10));
    const response = await axiosClient.get(`/admin/interactions/reports?${query.toString()}`);
    return response as unknown as PageResult<ReportItem>;
  },

  adminRescanInteractionRisk: async (type: string, id: string): Promise<InteractionRiskAssessment> => {
    const response = await axiosClient.post(
      `/admin/interactions/${encodeURIComponent(type)}/${encodeURIComponent(id)}/risk/rescan`,
    );
    return response as unknown as InteractionRiskAssessment;
  },

  adminReviewRiskAlert: async (type: string, id: string, assessmentId: string): Promise<InteractionRiskAssessment> => {
    const response = await axiosClient.patch(
      `/admin/interactions/${encodeURIComponent(type)}/${encodeURIComponent(id)}/risk/${encodeURIComponent(assessmentId)}/review`,
    );
    return response as unknown as InteractionRiskAssessment;
  },

  adminGetInteractionSummary: async (): Promise<AdminInteractionSummaryDto> => {
    const response = await axiosClient.get("/admin/interactions/summary");
    return response as unknown as AdminInteractionSummaryDto;
  },

  adminGetInteractionDetail: async (type: string, id: string): Promise<AdminInteractionDetail> => {
    const response = await axiosClient.get(
      `/admin/interactions/${encodeURIComponent(type)}/${encodeURIComponent(id)}`,
    );
    return response as unknown as AdminInteractionDetail;
  },

  adminHideInteraction: async (type: string, id: string, reason: string): Promise<AdminInteractionDetail> => {
    const response = await axiosClient.patch(
      `/admin/interactions/${encodeURIComponent(type)}/${encodeURIComponent(id)}/hide`,
      { reason },
    );
    return response as unknown as AdminInteractionDetail;
  },

  adminRestoreInteraction: async (type: string, id: string, reason: string): Promise<AdminInteractionDetail> => {
    const response = await axiosClient.patch(
      `/admin/interactions/${encodeURIComponent(type)}/${encodeURIComponent(id)}/restore`,
      { reason },
    );
    return response as unknown as AdminInteractionDetail;
  },

  adminResolveReport: async (
    reportId: string,
    payload: { action: "HIDE_CONTENT" | "DISMISS"; note: string; resolveAllForTarget?: boolean },
  ): Promise<ReportItem> => {
    const response = await axiosClient.post(
      `/admin/reports/${encodeURIComponent(reportId)}/resolve`,
      payload,
    );
    return response as unknown as ReportItem;
  },

  adminGetAuditLogs: async (type: string, id: string): Promise<ModerationLogItem[]> => {
    const response = await axiosClient.get(
      `/admin/interactions/${encodeURIComponent(type)}/${encodeURIComponent(id)}/audit-logs`,
    );
    return Array.isArray(response) ? (response as ModerationLogItem[]) : [];
  },

  presignReviewImage: async (
    contentType: string,
    contentLength: number,
  ): Promise<PresignReviewMediaResponse> => {
    const response = await axiosClient.post("/reviews/media/presign", {
      contentType,
      contentLength,
    });
    return response as unknown as PresignReviewMediaResponse;
  },

  uploadReviewImage: async (file: File): Promise<ReviewMediaUploadResponse> => {
    const formData = new FormData();
    formData.append("file", file);
    const response = await axiosClient.post("/reviews/media/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return response as unknown as ReviewMediaUploadResponse;
  },
};
