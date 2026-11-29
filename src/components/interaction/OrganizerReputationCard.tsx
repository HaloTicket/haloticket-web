import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FaStar } from "react-icons/fa";
import { FiArrowRight, FiCalendar, FiCheckCircle, FiUsers } from "react-icons/fi";
import { organizerProfileApi } from "@/services/organizerProfileApi";
import { interactionApi } from "@/services/interactionApi";
import { PATHS } from "@/routes/paths";
import type { EventOrganizerInfo } from "@/types/event";
import type { OrganizerPublicProfile, RatingSummaryDto } from "@/types/interaction";

interface OrganizerReputationCardProps {
  organizerIdOrSlug?: string | null;
  fallbackOrganizer?: EventOrganizerInfo | null;
  fallbackAuthor?: string;
}

const DEFAULT_AVATAR =
  "https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=160&q=80";

export const OrganizerReputationCard: React.FC<OrganizerReputationCardProps> = ({
  organizerIdOrSlug,
  fallbackOrganizer,
  fallbackAuthor,
}) => {
  const { t: translate } = useTranslation();
  const [profile, setProfile] = useState<OrganizerPublicProfile | null>(null);
  const [summary, setSummary] = useState<RatingSummaryDto | null>(null);

  useEffect(() => {
    const key = organizerIdOrSlug?.trim();
    if (!key) return;
    let active = true;

    Promise.allSettled([
      organizerProfileApi.getPublicProfile(key),
      interactionApi.getOrganizerRatingSummary(key),
    ]).then(([profileRes, summaryRes]) => {
      if (!active) return;
      if (profileRes.status === "fulfilled") {
        setProfile(profileRes.value);
      }
      if (summaryRes.status === "fulfilled") {
        setSummary(summaryRes.value);
      }
    });

    return () => {
      active = false;
    };
  }, [organizerIdOrSlug]);

  const name =
    profile?.name ||
    fallbackOrganizer?.name ||
    fallbackAuthor ||
    translate("Ban Tổ Chức Sự Kiện");
  const avatar = profile?.logo || fallbackOrganizer?.avatar || DEFAULT_AVATAR;
  const description =
    profile?.description ||
    fallbackOrganizer?.description ||
    translate(
      "Đơn vị tổ chức sự kiện uy tín, chuyên nghiệp với nhiều chương trình biểu diễn nghệ thuật và giải trí chất lượng cao.",
    );
  const isVerified =
    (profile?.verificationStatus || fallbackOrganizer?.verificationStatus) === "VERIFIED";
  const targetSlug = profile?.slug || profile?.id || fallbackOrganizer?.slug || fallbackOrganizer?.id || organizerIdOrSlug;
  const totalReviews = summary?.totalReviews ?? 0;
  const averageRating = summary?.averageRating ?? null;
  const positiveRate = summary?.positiveRate ?? null;
  const joinedYear = profile?.joinedYear ?? fallbackOrganizer?.joinedYear ?? null;

  return (
    <div id="organizer-section" className="mb-8 scroll-mt-24">
      <h2 className="text-xl md:text-2xl font-extrabold app-text-main flex items-center gap-2 mb-3 tracking-tight">
        <FiUsers className="w-5 h-5 app-text-brand" />
        <span>{translate("Ban tổ chức")}</span>
      </h2>

      <div className="app-bg-card border app-border rounded-3xl p-5 md:p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl overflow-hidden border app-border shrink-0 bg-slate-100 dark:bg-slate-800 shadow-xs">
              <img src={avatar} alt={name} className="w-full h-full object-cover" />
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-extrabold text-base md:text-lg app-text-main truncate">
                  {name}
                </h3>
                {isVerified && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900">
                    <FiCheckCircle className="w-3 h-3" />
                    {translate("Đã xác minh")}
                  </span>
                )}
              </div>

              <p className="text-xs md:text-sm app-text-muted leading-relaxed line-clamp-2">
                {description}
              </p>

              <p className="text-[11px] font-medium app-text-muted">
                {translate("Đánh giá Ban tổ chức (tổng hợp từ các sự kiện đã tổ chức)")}
              </p>
            </div>
          </div>

          {targetSlug && (
            <Link
              to={PATHS.ORGANIZER_PROFILE(targetSlug)}
              className="inline-flex items-center justify-center gap-1.5 shrink-0 px-4 py-2.5 rounded-xl border app-border bg-slate-50 dark:bg-slate-800/80 hover:border-blue-500/50 text-xs sm:text-sm font-bold text-blue-600 dark:text-blue-400 transition-colors"
            >
              <span>{translate("Xem hồ sơ Ban tổ chức")}</span>
              <FiArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t app-border">
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 px-3.5 py-2.5 border app-border">
            <p className="text-[11px] font-semibold app-text-muted">
              {translate("Điểm trung bình BTC")}
            </p>
            {totalReviews > 0 && averageRating !== null ? (
              <div className="mt-1 flex items-center gap-1.5">
                <FaStar className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="text-sm sm:text-base font-extrabold app-text-main">
                  {averageRating.toFixed(1)}
                </span>
                <span className="text-xs app-text-muted">({totalReviews} đánh giá)</span>
              </div>
            ) : (
              <p className="mt-1 text-xs sm:text-sm font-bold app-text-main">
                {translate("Chưa có đánh giá")}
              </p>
            )}
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 px-3.5 py-2.5 border app-border">
            <p className="text-[11px] font-semibold app-text-muted">
              {translate("Sự kiện đã tổ chức")}
            </p>
            <p className="mt-1 text-sm sm:text-base font-extrabold app-text-main">
              {profile ? profile.totalEvents : "—"}
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 px-3.5 py-2.5 border app-border">
            <p className="text-[11px] font-semibold app-text-muted">
              {translate("Đánh giá tích cực")}
            </p>
            <p className="mt-1 text-sm sm:text-base font-extrabold text-emerald-600 dark:text-emerald-400">
              {positiveRate !== null ? `${positiveRate.toFixed(0)}%` : "—"}
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 px-3.5 py-2.5 border app-border">
            <p className="text-[11px] font-semibold app-text-muted">
              {translate("Tham gia từ")}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-sm sm:text-base font-extrabold app-text-main">
              <FiCalendar className="w-3.5 h-3.5 text-blue-500 shrink-0" />
              <span>{joinedYear ?? "—"}</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrganizerReputationCard;
