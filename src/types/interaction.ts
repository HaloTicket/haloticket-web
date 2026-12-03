import type { EventApiData } from "./event";
import type { BlogPostSummary } from "./blog";
import type { AiRiskScoreResponse, RiskLevel } from "./ai";

export interface PageResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface MediaItemDto {
  objectKey: string;
  type: string;
  url: string | null;
}

export interface MediaInputDto {
  objectKey: string;
  type?: string;
}

export interface ReviewReplyDto {
  id: string;
  reviewId: string;
  organizerId: string;
  organizerName: string;
  organizerLogo?: string | null;
  organizerVerified: boolean;
  content: string;
  status: "PUBLISHED" | "HIDDEN" | "DELETED" | string;
  createdAt: string;
  updatedAt?: string | null;
}

export interface PublicReviewItem {
  id: string;
  eventId: string;
  eventTitle: string;
  eventThumbnail?: string | null;
  organizerId?: string | null;
  organizerName?: string | null;
  reviewerName: string;
  reviewerAvatar?: string | null;
  attendanceVerified: boolean;
  rating: number;
  content?: string | null;
  media: MediaItemDto[];
  status: "PUBLISHED" | "HIDDEN" | "DELETED" | string;
  helpfulCount: number;
  viewerMarkedHelpful: boolean;
  reply?: ReviewReplyDto | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface MyReviewItem {
  id: string;
  eventId: string;
  eventTitle: string;
  eventThumbnail?: string | null;
  organizerId?: string | null;
  organizerName?: string | null;
  organizerSlug?: string | null;
  attendanceVerified: boolean;
  verifiedAt?: string | null;
  rating: number;
  content?: string | null;
  media: MediaItemDto[];
  status: "PUBLISHED" | "HIDDEN" | "DELETED" | string;
  hiddenReason?: string | null;
  helpfulCount: number;
  reply?: ReviewReplyDto | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface RatingSummaryDto {
  targetType: "EVENT" | "ORGANIZER" | string;
  targetId: string;
  totalReviews: number;
  ratingSum: number;
  averageRating: number | null;
  distribution: Record<string, number>;
  positiveReviews: number;
  positiveRate: number | null;
  updatedAt?: string | null;
}

export interface ReviewEligibilityResponse {
  eligible: boolean;
  reasonCode: string;
  existingReviewId?: string | null;
  canEdit: boolean;
  eligibleAt?: string | null;
  attendanceVerified: boolean;
}

export interface EligibleEventItem {
  eventId: string;
  eventTitle: string;
  eventThumbnail?: string | null;
  organizerId?: string | null;
  organizerName?: string | null;
  attendedAt?: string | null;
  eligibleAt?: string | null;
  attendanceVerified: boolean;
}

export interface CreateReviewRequest {
  rating: number;
  content?: string;
  media?: MediaInputDto[];
}

export interface UpdateReviewRequest {
  rating: number;
  content?: string;
  media?: MediaInputDto[];
}

export interface HelpfulStatusResponse {
  reviewId: string;
  helpfulCount: number;
  helpful: boolean;
}

export type CommentTargetType = "BLOG_POST" | "EVENT";
export type CommentAuthorType = "USER" | "ORGANIZER" | "ADMIN";

export interface CommentItem {
  id: string;
  targetType: CommentTargetType | string;
  targetId: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string | null;
  authorType: CommentAuthorType | string;
  organizerId?: string | null;
  organizerName?: string | null;
  organizerVerified: boolean;
  parentId?: string | null;
  rootId?: string | null;
  content: string;
  status: "PUBLISHED" | "HIDDEN" | "DELETED" | string;
  replyCount: number;
  likeCount?: number;
  viewerLiked?: boolean;
  replies: CommentItem[];
  createdAt: string;
  updatedAt?: string | null;
}

export type BlogCommentSort = "newest" | "oldest";

export interface CreateCommentRequest {
  targetType: CommentTargetType;
  targetId: string;
  parentId?: string;
  content: string;
}

export type ReportTargetType = "REVIEW" | "REVIEW_REPLY" | "COMMENT";
export type ReportReason =
  | "SPAM"
  | "ABUSIVE_LANGUAGE"
  | "INAPPROPRIATE_CONTENT"
  | "PERSONAL_INFORMATION"
  | "FAKE_REVIEW"
  | "IRRELEVANT"
  | "OTHER";

export interface CreateReportRequest {
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  description?: string;
}

export interface ReportItem {
  id: string;
  targetType: ReportTargetType | string;
  targetId: string;
  targetVersion: number;
  reporterId: string;
  reporterName: string;
  reason: ReportReason | string;
  description?: string | null;
  status: "PENDING" | "RESOLVED" | "DISMISSED" | string;
  targetSnippet?: string | null;
  targetStatus?: string | null;
  pendingGroupCount: number;
  resolvedBy?: string | null;
  resolvedAt?: string | null;
  resolutionAction?: string | null;
  resolutionNote?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  risk?: InteractionRiskAssessment | null;
}

export type CreatorProfileKind = "ARTIST" | "ORGANIZER";

export interface CreatorDirectoryItem {
  id: string;
  slug?: string | null;
  name: string;
  logo?: string | null;
  coverImage?: string | null;
  verificationStatus?: string | null;
  profileKind?: CreatorProfileKind;
}

export interface OrganizerPublicProfile {
  id: string;
  slug?: string | null;
  name: string;
  logo?: string | null;
  coverImage?: string | null;
  description?: string | null;
  contactInformation?: string | null;
  verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "REJECTED" | string;
  status: string;
  joinedYear?: number | null;
  createdAt?: string | null;
  totalEvents: number;
  upcomingEvents: number;
  pastEvents: number;
  profileKind?: CreatorProfileKind;
}

export type OrganizerPublicEventsPage = PageResult<EventApiData>;
export type OrganizerPublicPostsPage = PageResult<BlogPostSummary>;

export interface MyOrganizationItem {
  profileKind?: CreatorProfileKind;
  id: string;
  slug?: string | null;
  name: string;
  logo?: string | null;
  coverImage?: string | null;
  description?: string | null;
  contactInformation?: string | null;
  verificationStatus: string;
  status: string;
  role: "OWNER" | "ADMIN" | "MANAGER" | "STAFF" | string;
  permissions: string[];
  manageableEventCount: number;
  createdAt?: string | null;
}

export interface OrganizerMemberItem {
  id: string;
  organizerId: string;
  userId: string;
  name?: string | null;
  email?: string | null;
  role: "OWNER" | "ADMIN" | "MANAGER" | "STAFF" | string;
  membershipStatus: "ACTIVE" | "INVITED" | "SUSPENDED" | "REVOKED" | string;
  invitedBy?: string | null;
  joinedAt?: string | null;
  createdAt?: string | null;
}

export interface OrganizerInvitationItem {
  id: string;
  organizerId: string;
  organizerName: string;
  email: string;
  role: string;
  invitedBy?: string | null;
  sentAt: string;
  expiresAt: string;
  status: "PENDING" | "ACCEPTED" | "DECLINED" | "EXPIRED" | "CANCELLED";
  message?: string | null;
}

export interface OrganizerReviewItem {
  id: string;
  eventId: string;
  eventTitle: string;
  eventThumbnail?: string | null;
  organizerId?: string | null;
  organizerName?: string | null;
  reviewerName: string;
  attendanceVerified: boolean;
  rating: number;
  content?: string | null;
  media: MediaItemDto[];
  status: "PUBLISHED" | "HIDDEN" | "DELETED" | string;
  helpfulCount: number;
  pendingReportCount: number;
  replied: boolean;
  reply?: ReviewReplyDto | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface OrganizerReviewSummaryDto {
  totalReviews: number;
  averageRating: number | null;
  repliedCount: number;
  unrepliedCount: number;
  replyRate: number;
}

export interface AdminInteractionSummaryDto {
  totalReviews: number;
  publishedReviews: number;
  reportedReviews: number;
  hiddenReviews: number;
  totalComments: number;
  publishedComments: number;
  reportedComments: number;
  hiddenComments: number;
  pendingReports: number;
}

export type InteractionRiskFilter = RiskLevel | "UNSCORED" | "INCOMPLETE";
export type InteractionRiskStatus = "QUEUED" | "RUNNING" | "COMPLETE" | "FAILED" | "STALE";
export type InteractionAlertReviewStatus = "PENDING" | "REVIEWED";

export interface InteractionRiskAssessment extends Partial<Omit<AiRiskScoreResponse, "risk_level" | "risk_score" | "assessed_at">> {
  id: string;
  status: InteractionRiskStatus;
  risk_level?: RiskLevel | null;
  risk_score?: number | null;
  assessed_at?: string | null;
  errorCode?: string | null;
  alertStatus?: InteractionAlertReviewStatus | null;
  reviewedAt?: string | null;
}

export interface AdminReviewItem {
  id: string;
  eventId: string;
  eventTitle: string;
  organizerId?: string | null;
  organizerName?: string | null;
  userId: string;
  reviewerName: string;
  rating: number;
  content?: string | null;
  media: MediaItemDto[];
  status: "PUBLISHED" | "HIDDEN" | "DELETED" | string;
  pendingReportCount: number;
  helpfulCount: number;
  hasReply: boolean;
  risk?: InteractionRiskAssessment | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface AdminCommentItem {
  id: string;
  targetType: CommentTargetType | string;
  targetId: string;
  targetTitle: string | null;
  targetSlug?: string | null;
  targetOrganizerName?: string | null;
  targetAuthorName?: string | null;
  authorId: string;
  authorName: string;
  authorType: CommentAuthorType | string;
  content: string;
  status: "PUBLISHED" | "HIDDEN" | "DELETED" | string;
  pendingReportCount: number;
  replyCount: number;
  risk?: InteractionRiskAssessment | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface ModerationLogItem {
  id: string;
  targetType: string;
  targetId: string;
  actorId: string;
  action: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  reason?: string | null;
  riskId?: string | null;
  riskScore?: number | null;
  riskLevel?: RiskLevel | null;
  createdAt: string;
}

export interface ReviewRevisionItem {
  id: string;
  version: number;
  rating: number;
  content?: string | null;
  media: MediaItemDto[];
  editedBy?: string | null;
  createdAt: string;
}

export interface AdminInteractionDetail {
  targetType: ReportTargetType | string;
  targetId: string;
  status: string;
  hiddenReason?: string | null;
  content?: string | null;
  rating?: number | null;
  authorId?: string | null;
  authorName?: string | null;
  eventId?: string | null;
  eventTitle?: string | null;
  organizerId?: string | null;
  organizerName?: string | null;
  attendanceVerified: boolean;
  media: MediaItemDto[];
  reply?: ReviewReplyDto | null;
  risk?: InteractionRiskAssessment | null;
  replyRisk?: InteractionRiskAssessment | null;
  reports: ReportItem[];
  revisions: ReviewRevisionItem[];
  auditLogs: ModerationLogItem[];
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ReviewMediaUploadResponse {
  objectKey: string;
  type: string;
  url: string;
  width?: number | null;
  height?: number | null;
}

export interface PresignReviewMediaResponse {
  objectKey: string;
  uploadUrl: string;
  publicUrl: string;
  requiredHeaders: Record<string, string>;
  expiresInSeconds: number;
}
