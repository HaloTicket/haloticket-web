import React, { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { FaStar } from "react-icons/fa";
import { FiCalendar, FiCamera, FiCheckCircle, FiMail } from "react-icons/fi";
import { toast } from "sonner";
import { organizerProfileApi } from "@/services/organizerProfileApi";
import { getInteractionErrorMessage, interactionApi } from "@/services/interactionApi";
import { getKeycloakSession } from "@/services/keycloakSession";
import { PATHS } from "@/routes/paths";
import EventCard from "@/components/common/EventCard";
import { BlogPostCard } from "@/components/blog";
import { TablePagination } from "@/components/common/TablePagination";
import { ReportModal, ReviewCard, ReviewSummaryPanel } from "@/components/interaction";
import type { EventApiData } from "@/types";
import type { BlogPostSummary } from "@/types/blog";
import { CreatorFollowButton } from "./CreatorFollowButton";
import type {
  OrganizerPublicProfile,
  PublicReviewItem,
  RatingSummaryDto,
  ReportTargetType,
} from "@/types/interaction";

type ProfileTab = "about" | "events" | "reviews" | "posts";
type EventScope = "all" | "upcoming" | "past";
type SortOption = "newest" | "helpful" | "highest" | "lowest";

function parseTab(raw: string | null): ProfileTab {
  if (raw === "events" || raw === "reviews" || raw === "posts") return raw;
  return "about";
}

export const OrganizerPublicProfilePage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = getKeycloakSession().isAuthenticated();

  const activeTab = parseTab(searchParams.get("tab"));

  const [profile, setProfile] = useState<OrganizerPublicProfile | null>(null);
  const [summary, setSummary] = useState<RatingSummaryDto | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Events tab state
  const [eventScope, setEventScope] = useState<EventScope>("all");
  const [eventPage, setEventPage] = useState(0);
  const [events, setEvents] = useState<EventApiData[]>([]);
  const [eventFilterOptions, setEventFilterOptions] = useState<EventApiData[]>([]);
  const [eventTotalItems, setEventTotalItems] = useState(0);
  const [eventTotalPages, setEventTotalPages] = useState(0);
  const [loadingEvents, setLoadingEvents] = useState(false);

  // Reviews tab state
  const [selectedEventId, setSelectedEventId] = useState("");
  const [ratingFilter, setRatingFilter] = useState<number | null>(null);
  const [hasMediaOnly, setHasMediaOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [reviewPage, setReviewPage] = useState(0);
  const [reviews, setReviews] = useState<PublicReviewItem[]>([]);
  const [reviewTotalItems, setReviewTotalItems] = useState(0);
  const [reviewTotalPages, setReviewTotalPages] = useState(0);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [helpfulBusyId, setHelpfulBusyId] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    targetType: ReportTargetType;
    targetId: string;
    preview?: string;
  } | null>(null);

  // Posts tab state
  const [postPage, setPostPage] = useState(0);
  const [posts, setPosts] = useState<BlogPostSummary[]>([]);
  const [postTotalItems, setPostTotalItems] = useState(0);
  const [postTotalPages, setPostTotalPages] = useState(0);
  const [loadingPosts, setLoadingPosts] = useState(false);

  const loadHeaderData = useCallback(async () => {
    if (!slug) return;
    setLoadingProfile(true);
    setProfileError(null);
    try {
      const [profileRes, summaryRes, eventsRes] = await Promise.all([
        organizerProfileApi.getPublicProfile(slug),
        interactionApi.getOrganizerRatingSummary(slug),
        organizerProfileApi.getPublicEvents(slug, "all", 0, 50),
      ]);
      setProfile(profileRes);
      setSummary(summaryRes);
      setEventFilterOptions(eventsRes?.items ?? []);
    } catch (err) {
      setProfileError(getInteractionErrorMessage(err, "Không tìm thấy hồ sơ Ban tổ chức."));
      setProfile(null);
    } finally {
      setLoadingProfile(false);
    }
  }, [slug]);

  useEffect(() => {
    window.scrollTo(0, 0);
    void Promise.resolve().then(() => loadHeaderData());
  }, [loadHeaderData]);

  useEffect(() => {
    if (!slug || activeTab !== "events") return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setLoadingEvents(true);
      try {
        const res = await organizerProfileApi.getPublicEvents(slug, eventScope, eventPage, 12);
        if (!active) return;
        setEvents(res?.items ?? []);
        setEventTotalItems(res?.totalItems ?? 0);
        setEventTotalPages(res?.totalPages ?? 0);
      } finally {
        if (active) setLoadingEvents(false);
      }
    });
    return () => {
      active = false;
    };
  }, [activeTab, eventPage, eventScope, slug]);

  useEffect(() => {
    if (!slug || activeTab !== "reviews") return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setLoadingReviews(true);
      try {
        const res = await interactionApi.getOrganizerReviews(slug, {
          eventId: selectedEventId || undefined,
          rating: ratingFilter ?? undefined,
          hasMedia: hasMediaOnly || undefined,
          sortBy,
          page: reviewPage,
          pageSize: 10,
        });
        if (!active) return;
        setReviews(res?.items ?? []);
        setReviewTotalItems(res?.totalItems ?? 0);
        setReviewTotalPages(res?.totalPages ?? 0);
      } finally {
        if (active) setLoadingReviews(false);
      }
    });
    return () => {
      active = false;
    };
  }, [activeTab, hasMediaOnly, ratingFilter, reviewPage, selectedEventId, slug, sortBy]);

  useEffect(() => {
    if (!slug || activeTab !== "posts") return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setLoadingPosts(true);
      try {
        const res = await organizerProfileApi.getPublicPosts(slug, postPage, 9);
        if (!active) return;
        setPosts(res?.items ?? []);
        setPostTotalItems(res?.totalItems ?? 0);
        setPostTotalPages(res?.totalPages ?? 0);
      } finally {
        if (active) setLoadingPosts(false);
      }
    });
    return () => {
      active = false;
    };
  }, [activeTab, postPage, slug]);

  const setTab = (next: ProfileTab) => {
    setSearchParams(next === "about" ? {} : { tab: next });
  };

  const handleToggleHelpful = async (review: PublicReviewItem) => {
    if (!isAuthenticated) {
      sessionStorage.setItem("haloticket_auth_redirect", location.pathname + location.search);
      navigate(PATHS.LOGIN);
      return;
    }
    if (helpfulBusyId) return;
    setHelpfulBusyId(review.id);
    try {
      const res = review.viewerMarkedHelpful
        ? await interactionApi.unmarkReviewHelpful(review.id)
        : await interactionApi.markReviewHelpful(review.id);
      setReviews((prev) =>
        prev.map((item) =>
          item.id === review.id
            ? { ...item, helpfulCount: res.helpfulCount, viewerMarkedHelpful: res.helpful }
            : item,
        ),
      );
    } catch (err) {
      toast.error(getInteractionErrorMessage(err, "Không thể cập nhật lượt hữu ích."));
    } finally {
      setHelpfulBusyId(null);
    }
  };

  if (loadingProfile) {
    return (
      <div className="min-h-[420px] flex items-center justify-center p-8 app-text-muted text-sm">
        Đang tải hồ sơ Ban tổ chức...
      </div>
    );
  }

  if (profileError || !profile) {
    return (
      <div className="min-h-[420px] flex flex-col items-center justify-center p-8 text-center space-y-3">
        <h1 className="text-xl font-extrabold app-text-main">Không tìm thấy Ban tổ chức</h1>
        <p className="text-sm app-text-muted">{profileError}</p>
        <button
          type="button"
          onClick={() => navigate(PATHS.EVENTS)}
          className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
        >
          Quay lại trang sự kiện
        </button>
      </div>
    );
  }

  const averageRating = summary?.averageRating ?? null;
  const totalReviews = summary?.totalReviews ?? 0;
  const positiveRate = summary?.positiveRate ?? null;
  const isArtist = profile.profileKind === "ARTIST";
  const profileLabel = isArtist ? "Nghệ sĩ" : "Ban tổ chức";

  return (
    <div className="min-h-screen app-bg-page app-text-main pb-20">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-6 space-y-6">
        {/* Hero Cover & BTC Identity */}
        <section className="rounded-3xl border app-border app-bg-card overflow-hidden shadow-sm">
          <div className={`w-full bg-gradient-to-r from-blue-500/20 via-blue-500/10 to-transparent ${profile.coverImage ? "h-32 sm:h-44" : "h-14 sm:h-20"}`}>
            {profile.coverImage && (
              <img
                src={profile.coverImage}
                alt={profile.name}
                className="w-full h-full object-cover"
              />
            )}
          </div>

          <div className="relative px-5 sm:px-8 pb-5">
            <div className="-mt-6 space-y-5 sm:-mt-8">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                <div className="flex min-w-0 items-end gap-4">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border-4 border-white dark:border-slate-900 bg-slate-100 dark:bg-slate-800 overflow-hidden shadow-lg shrink-0 flex items-center justify-center text-2xl font-black app-text-brand">
                  {profile.logo ? (
                    <img
                      src={profile.logo}
                      alt={profile.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{profile.name[0]?.toUpperCase() || "B"}</span>
                  )}
                </div>

                <div className="min-w-0 pb-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="break-words text-xl sm:text-2xl font-black app-text-main">
                      {profile.name}
                    </h1>
                    {profile.verificationStatus === "VERIFIED" && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900">
                        <FiCheckCircle className="w-3.5 h-3.5" />
                        Đã xác minh
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm app-text-muted mt-0.5">
                    {isArtist ? "Nghệ sĩ" : "Tổng hợp từ các sự kiện đã tổ chức trên HaloTicket"}
                  </p>
                </div>
                </div>
                <CreatorFollowButton key={`${profile.id}:${isAuthenticated}`} profileId={profile.id} authenticated={isAuthenticated} />
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-4 border-t app-border pt-4 sm:grid-cols-4 sm:gap-6">
                <div>
                  <dt className="text-xs font-semibold app-text-muted">{isArtist ? "Đánh giá nghệ sĩ" : "Đánh giá BTC"}</dt>
                  {totalReviews > 0 && averageRating !== null ? (
                    <dd className="mt-1 flex flex-wrap items-center gap-1 text-sm font-black app-text-main">
                      <FaStar className="w-3.5 h-3.5 text-amber-400" />
                      <span>{averageRating.toFixed(1)}</span>
                      <span className="text-[11px] font-normal app-text-muted">
                        ({totalReviews})
                      </span>
                    </dd>
                  ) : (
                    <dd className="mt-1 text-sm font-bold app-text-main">Chưa có đánh giá</dd>
                  )}
                </div>

                <div>
                  <dt className="text-xs font-semibold app-text-muted">Sự kiện công khai</dt>
                  <dd className="mt-1 text-sm font-black app-text-main">
                    {profile.totalEvents}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-semibold app-text-muted">Đánh giá tích cực</dt>
                  <dd className="mt-1 text-sm font-black text-emerald-600 dark:text-emerald-400">
                    {positiveRate !== null ? `${positiveRate.toFixed(0)}%` : "—"}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-semibold app-text-muted">Tham gia từ</dt>
                  <dd className="mt-1 text-sm font-black app-text-main">
                    {profile.joinedYear ?? "—"}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="px-5 sm:px-8 border-t app-border flex items-center gap-6 overflow-x-auto" role="tablist">
            {(
              [
                { id: "about", label: "Giới thiệu" },
                { id: "events", label: `Sự kiện (${profile.totalEvents})` },
                { id: "reviews", label: `Đánh giá (${totalReviews})` },
                { id: "posts", label: "Bài viết" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setTab(tab.id)}
                className={`relative py-3.5 text-sm font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                  activeTab === tab.id
                    ? "text-blue-600 dark:text-blue-400"
                    : "app-text-muted hover:app-text-main"
                }`}
              >
                {tab.label}
                {activeTab === tab.id && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-full" />
                )}
              </button>
            ))}
          </div>
        </section>

        {/* Tab 1: Giới thiệu */}
        {activeTab === "about" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 rounded-2xl border app-border app-bg-card p-6 space-y-4">
              <h2 className="text-lg font-extrabold app-text-main">Giới thiệu {profileLabel}</h2>
              <p className="text-sm app-text-sub leading-relaxed whitespace-pre-line">
                {profile.description ||
                  "Ban tổ chức chưa cập nhật phần giới thiệu chi tiết."}
              </p>
            </div>
            <div className="lg:col-span-4 rounded-2xl border app-border app-bg-card p-6 space-y-4">
              <h2 className="text-lg font-extrabold app-text-main">Thông tin liên hệ & Hoạt động</h2>
              <div className="space-y-3 text-sm app-text-sub">
                <div className="flex items-start gap-2.5">
                  <FiMail className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
                  <span>{profile.contactInformation || "Chưa công khai thông tin liên hệ."}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <FiCalendar className="w-4 h-4 text-blue-500 shrink-0" />
                  <span>
                    {profile.upcomingEvents} sắp diễn ra · {profile.pastEvents} đã kết thúc
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Sự kiện */}
        {activeTab === "events" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all", label: "Tất cả" },
                  { id: "upcoming", label: "Sắp diễn ra" },
                  { id: "past", label: "Đã kết thúc" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setEventScope(item.id);
                    setEventPage(0);
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-colors ${
                    eventScope === item.id
                      ? "bg-blue-600 border-blue-600 text-white"
                      : "app-border app-text-sub hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {loadingEvents ? (
              <div className="rounded-2xl border app-border app-bg-card p-10 text-center text-sm app-text-muted">
                Đang tải danh sách sự kiện...
              </div>
            ) : events.length === 0 ? (
              <div className="rounded-2xl border app-border app-bg-card p-10 text-center text-sm app-text-muted">
                Không có sự kiện nào trong mục này.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {events.map((ev) => (
                  <EventCard key={ev.id} event={ev} />
                ))}
              </div>
            )}

            {eventTotalPages > 1 && (
              <div className="flex justify-center">
                <TablePagination
                  currentPage={eventPage + 1}
                  totalPages={eventTotalPages}
                  totalItems={eventTotalItems}
                  pageSize={12}
                  onPageChange={(next) => setEventPage(Math.max(0, next - 1))}
                  onPageSizeChange={() => {}}
                />
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Đánh giá */}
        {activeTab === "reviews" && (
          <div className="space-y-5">
            <ReviewSummaryPanel
              summary={summary}
              activeRating={ratingFilter}
              onSelectRating={(next) => {
                setRatingFilter(next);
                setReviewPage(0);
              }}
              subtitle="Điểm tổng hợp từ toàn bộ đánh giá hợp lệ thuộc các sự kiện của Ban tổ chức."
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Lọc theo sự kiện"
                  value={selectedEventId}
                  onChange={(e) => {
                    setSelectedEventId(e.target.value);
                    setReviewPage(0);
                  }}
                  className="rounded-xl border app-border app-bg-card px-3 py-1.5 text-xs font-bold app-text-main"
                >
                  <option value="">Tất cả sự kiện</option>
                  {eventFilterOptions.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title}
                    </option>
                  ))}
                </select>

                {[5, 4, 3, 2, 1].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => {
                      setRatingFilter(ratingFilter === star ? null : star);
                      setReviewPage(0);
                    }}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                      ratingFilter === star
                        ? "bg-blue-600 border-blue-600 text-white"
                        : "app-border app-text-sub hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    {star} ★
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    setHasMediaOnly((prev) => !prev);
                    setReviewPage(0);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                    hasMediaOnly
                      ? "bg-blue-600 border-blue-600 text-white"
                      : "app-border app-text-sub hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <FiCamera className="w-3.5 h-3.5" />
                  <span>Có hình ảnh</span>
                </button>
              </div>

              <select
                aria-label="Sắp xếp đánh giá BTC"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as SortOption);
                  setReviewPage(0);
                }}
                className="rounded-xl border app-border app-bg-card px-3 py-1.5 text-xs font-bold app-text-main"
              >
                <option value="newest">Mới nhất</option>
                <option value="helpful">Hữu ích nhất</option>
                <option value="highest">Sao cao nhất</option>
                <option value="lowest">Sao thấp nhất</option>
              </select>
            </div>

            {loadingReviews ? (
              <div className="rounded-2xl border app-border app-bg-card p-10 text-center text-sm app-text-muted">
                Đang tải đánh giá...
              </div>
            ) : reviews.length === 0 ? (
              <div className="rounded-2xl border app-border app-bg-card p-10 text-center text-sm app-text-muted">
                Chưa có đánh giá nào khớp bộ lọc.
              </div>
            ) : (
              <div className="space-y-4">
                {reviews.map((rev) => (
                  <ReviewCard
                    key={rev.id}
                    review={rev}
                    showEventLink
                    helpfulBusy={helpfulBusyId === rev.id}
                    onToggleHelpful={(item) => void handleToggleHelpful(item)}
                    onReport={(targetType, targetId, preview) => {
                      if (!isAuthenticated) {
                        sessionStorage.setItem(
                          "haloticket_auth_redirect",
                          location.pathname + location.search,
                        );
                        navigate(PATHS.LOGIN);
                        return;
                      }
                      setReportTarget({ targetType, targetId, preview });
                    }}
                  />
                ))}
              </div>
            )}

            {reviewTotalPages > 1 && (
              <div className="flex justify-center">
                <TablePagination
                  currentPage={reviewPage + 1}
                  totalPages={reviewTotalPages}
                  totalItems={reviewTotalItems}
                  pageSize={10}
                  onPageChange={(next) => setReviewPage(Math.max(0, next - 1))}
                  onPageSizeChange={() => {}}
                />
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Bài viết */}
        {activeTab === "posts" && (
          <div className="space-y-5">
            {loadingPosts ? (
              <div className="rounded-2xl border app-border app-bg-card p-10 text-center text-sm app-text-muted">
                Đang tải bài viết...
              </div>
            ) : posts.length === 0 ? (
              <div className="rounded-2xl border app-border app-bg-card p-10 text-center text-sm app-text-muted">
                Ban tổ chức chưa có bài viết công khai nào.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {posts.map((post) => (
                  <BlogPostCard key={post.id} post={post} showExcerpt />
                ))}
              </div>
            )}

            {postTotalPages > 1 && (
              <div className="flex justify-center">
                <TablePagination
                  currentPage={postPage + 1}
                  totalPages={postTotalPages}
                  totalItems={postTotalItems}
                  pageSize={9}
                  onPageChange={(next) => setPostPage(Math.max(0, next - 1))}
                  onPageSizeChange={() => {}}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {reportTarget && (
        <ReportModal
          open
          targetType={reportTarget.targetType}
          targetId={reportTarget.targetId}
          targetPreview={reportTarget.preview}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
};

export default OrganizerPublicProfilePage;
