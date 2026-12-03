import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileEdit,
  RefreshCw,
  Settings,
  ShieldAlert,
  UserCheck,
  Wallet,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { PATHS } from "@/routes/paths";
import { getLocale } from "@/i18n";
import {
  formatRelativeTime,
  type AdminActivityKind,
  type AdminRecentActivityItem,
} from "./dashboardUtils";

export interface RecentActivityCardProps {
  items: AdminRecentActivityItem[];
  state: "loading" | "ready" | "error";
  onRetry: () => void;
}

function ActivityIcon({ kind }: { kind: AdminActivityKind }) {
  switch (kind) {
    case "event":
      return (
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
          <CheckCircle2 className="size-3.5" aria-hidden="true" />
        </span>
      );
    case "blog":
      return (
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
          <FileEdit className="size-3.5" aria-hidden="true" />
        </span>
      );
    case "payout":
      return (
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400">
          <Wallet className="size-3.5" aria-hidden="true" />
        </span>
      );
    case "reconciliation":
      return (
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
          <ShieldAlert className="size-3.5" aria-hidden="true" />
        </span>
      );
    case "user":
      return (
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400">
          <UserCheck className="size-3.5" aria-hidden="true" />
        </span>
      );
    case "config":
    default:
      return (
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
          <Settings className="size-3.5" aria-hidden="true" />
        </span>
      );
  }
}

/**
 * Thẻ "Hoạt động gần đây": hiển thị tối đa 5 hành động quản trị thực tế gần nhất
 * (duyệt/từ chối sự kiện, kiểm duyệt bài viết, rút tiền, đối soát đơn hàng, cấu hình, tài khoản).
 */
export function RecentActivityCard({ items, state, onRetry }: RecentActivityCardProps) {
  const { t } = useTranslation();
  const locale = getLocale();
  const visible = items.slice(0, 5);

  return (
    <section
      aria-label={t("Hoạt động gần đây")}
      className="blog-management-panel flex h-full flex-col justify-between space-y-3 p-4 sm:p-5"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-extrabold tracking-tight app-text-main sm:text-base">
            <Clock className="size-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>{t("Hoạt động gần đây")}</span>
          </h2>
          <Link
            to={PATHS.ADMIN_SYSTEM_MONITORING}
            className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline dark:text-blue-400"
          >
            <span>{t("Xem nhật ký quản trị")}</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>

        {state === "loading" && visible.length === 0 ? (
          <div role="status" aria-busy="true" className="space-y-2.5 pt-1">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-9 animate-pulse rounded-lg bg-slate-100 dark:bg-zinc-800/60"
              />
            ))}
          </div>
        ) : state === "error" && visible.length === 0 ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs dark:border-rose-800/70 dark:bg-rose-950/40"
          >
            <span className="font-semibold text-rose-700 dark:text-rose-300">
              {t("Không tải được hoạt động quản trị gần đây.")}
            </span>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-rose-300 px-2.5 py-1 font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-700 dark:text-rose-300"
            >
              <RefreshCw className="size-3" aria-hidden="true" />
              <span>{t("Thử lại")}</span>
            </button>
          </div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed app-border py-8 text-center text-xs app-text-muted">
            <Clock className="size-5 opacity-60" aria-hidden="true" />
            <p className="font-medium">{t("Chưa có hoạt động quản trị gần đây.")}</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-zinc-800/80">
            {visible.map((item) => {
              const relTime = formatRelativeTime(item.isoTime, locale);
              const exactTime = Number.isFinite(item.timestampMs)
                ? new Date(item.timestampMs).toLocaleString(locale)
                : "";
              const content = (
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <ActivityIcon kind={item.kind} />
                    <span className="truncate text-xs font-medium app-text-main">
                      {item.message}
                    </span>
                  </div>
                  {relTime && (
                    <time
                      dateTime={item.isoTime}
                      title={exactTime}
                      className="shrink-0 whitespace-nowrap text-[11px] font-medium app-text-muted tabular-nums"
                    >
                      {relTime}
                    </time>
                  )}
                </div>
              );

              return (
                <li key={item.id} data-testid="recent-activity-item">
                  {item.link ? (
                    <Link
                      to={item.link}
                      className="block rounded-md px-1 transition-colors hover:bg-slate-50 dark:hover:bg-zinc-800/50"
                    >
                      {content}
                    </Link>
                  ) : (
                    <div className="px-1">{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
