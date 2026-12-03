import { useTranslation } from "react-i18next";
import React, { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { FileWarning, MessageCircle, Star } from "lucide-react";
import { PATHS } from "@/routes/paths";
import { interactionApi } from "@/services/interactionApi";
import type { AdminInteractionSummaryDto } from "@/types/interaction";
import "@/components/blog/management/blogManagement.css";

const TABS = [
  { path: PATHS.ADMIN_INTERACTIONS_REVIEWS, label: "Đánh giá", icon: Star },
  { path: PATHS.ADMIN_INTERACTIONS_COMMENTS, label: "Bình luận & hỏi đáp", icon: MessageCircle },
  { path: PATHS.ADMIN_INTERACTIONS_REPORTS, label: "Báo cáo vi phạm", icon: FileWarning },
] as const;

export const AdminInteractionsLayout: React.FC = () => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const activePath = pathname.replace(/\/$/, "");
  const [summary, setSummary] = useState<AdminInteractionSummaryDto | null>(null);

  const refreshSummary = useCallback(() => {
    void interactionApi
      .adminGetInteractionSummary()
      .then((res) => setSummary(res))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      try {
        const res = await interactionApi.adminGetInteractionSummary();
        if (active) setSummary(res);
      } catch {
        // Bỏ qua lỗi tóm tắt nền
      }
    });
    return () => {
      active = false;
    };
  }, [activePath]);

  const isComments = activePath === PATHS.ADMIN_INTERACTIONS_COMMENTS;
  const isReports = activePath === PATHS.ADMIN_INTERACTIONS_REPORTS;
  const title = isReports
    ? t("Báo cáo vi phạm")
    : isComments
    ? t("Kiểm duyệt bình luận & hỏi đáp")
    : t("Kiểm duyệt đánh giá sự kiện");
  const subtitle = isReports
    ? t("Xem xét các báo cáo vi phạm theo cơ chế hậu kiểm và ghi nhật ký xử lý.")
    : isComments
    ? t("Theo dõi và xử lý bình luận bài viết Blog cùng hỏi đáp sự kiện.")
    : t("Quản lý đánh giá hậu kiểm từ người tham gia; quản trị viên chỉ ẩn hoặc khôi phục nội dung, không sửa điểm sao.");

  const pendingReports = summary?.pendingReports ?? 0;

  return (
    <section className="min-w-0 space-y-4 [container-type:inline-size]">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="text-blue-600 dark:text-blue-400">{t("Quản lý nội dung")}</span>
          <span aria-hidden="true" className="app-text-muted">/</span>
          <span>{t("Tương tác")}</span>
        </div>
        <div className="space-y-0.5">
          <h1 className="blog-management-page-title">{title}</h1>
          <p className="text-sm app-text-muted">{subtitle}</p>
        </div>
      </div>

      <div className="border-b app-border">
        <nav aria-label={t("Quản lý tương tác")} className="flex flex-wrap gap-1">
          {TABS.map(({ path, label, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              end
              data-blog-page-tab=""
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t(label)}</span>
              {path === PATHS.ADMIN_INTERACTIONS_REPORTS && pendingReports > 0 && (
                <span className="min-w-5 rounded-full bg-rose-600 px-1.5 py-0.5 text-center text-[11px] font-bold tabular-nums text-white">
                  {pendingReports}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      <div key={activePath} className="admin-tab-panel-transition">
        <Outlet context={{ summary, refreshSummary }} />
      </div>
    </section>
  );
};

export default AdminInteractionsLayout;
