import { useEffect, useState } from "react";
import { FileText, Hourglass, Plus, Tag } from "lucide-react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PATHS } from "@/routes/paths";
import "./adminBlog.css";
import { blogManagementApi } from "@/services/blogManagementApi";

const tabs = [
  { path: PATHS.ADMIN_BLOG_POSTS, label: "Bài viết", icon: FileText },
  { path: PATHS.ADMIN_BLOG_MODERATION, label: "Chờ kiểm duyệt", icon: Hourglass },
  { path: PATHS.ADMIN_BLOG_TAXONOMY, label: "Danh mục & Thẻ", icon: Tag },
];

export function AdminBlogLayout() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const activePath = pathname.replace(/\/$/, "");
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    if (activePath !== PATHS.ADMIN_BLOG_TAXONOMY) return;

    let active = true;
    void blogManagementApi.adminGetStats()
      .then(({ pendingReview }) => {
        if (active) setPendingCount(pendingReview);
      })
      .catch(() => {
        if (active) setPendingCount(0);
      });

    return () => { active = false; };
  }, [activePath]);

  const taxonomy = activePath === PATHS.ADMIN_BLOG_TAXONOMY;
  const moderation = activePath === PATHS.ADMIN_BLOG_MODERATION;
  const title = t(taxonomy ? "Danh mục & Thẻ" : moderation ? "Chờ kiểm duyệt" : "Quản lý bài viết");

  return (
    <section className="admin-blog-workspace min-w-0 space-y-3">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold">
          <span className="text-brand-primary">{t("Quản lý nội dung")}</span>
          <span aria-hidden="true" className="app-text-muted">/</span>
          <span>{title}</span>
        </div>
        <div className="space-y-0.5">
          <h1 className="text-2xl leading-tight font-extrabold tracking-tight xl:text-[1.75rem]">{title}</h1>
          <p className="text-sm app-text-muted">
            {taxonomy
              ? t("Quản lý danh mục và thẻ để phân loại và gắn nhãn nội dung bài viết Blog.")
              : moderation ? t("Kiểm duyệt bài viết do Ban tổ chức gửi.") : t("Quản lý nội dung và kiểm duyệt bài viết Blog.")}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b app-border">
        <nav aria-label={t("Quản lý bài viết")} className="flex min-w-0 max-w-full flex-wrap">
          {tabs.map(({ path, label, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              end
              className={({ isActive }) =>
                `inline-flex min-h-10 max-w-full items-center gap-1.5 border-b-2 px-2 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-primary sm:px-4 sm:text-sm ${
                  isActive ? "border-brand-primary text-brand-primary" : "border-transparent app-text-main hover:text-brand-primary"
                }`
              }
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span>{t(label)}</span>
              {path === PATHS.ADMIN_BLOG_MODERATION && pendingCount > 0 && (
                <span className="min-w-5 rounded-full bg-rose-600 px-1.5 py-0.5 text-center text-xs font-bold tabular-nums text-white">
                  {pendingCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {activePath === PATHS.ADMIN_BLOG_POSTS && (
          <Link
            to={PATHS.ADMIN_BLOG_POST_NEW}
            className="mb-1 ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-brand-primary px-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-brand-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            <Plus className="size-4" aria-hidden="true" />
            {t("Thêm bài viết")}
          </Link>
        )}
      </div>

      <Outlet context={setPendingCount} />
    </section>
  );
}
