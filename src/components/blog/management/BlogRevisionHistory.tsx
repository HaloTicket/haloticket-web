import React, { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, Clock, FileClock, ShieldAlert } from "lucide-react";
import type { BlogAuditEntry, BlogRevision } from "@/types/blog";
import { formatBlogDate } from "@/utils/blogRichText";
import { BlogRevisionStatusPill } from "./BlogStatusBadge";
import { getLocale } from "@/i18n";

const ACTION_LABELS: Record<string, string> = {
  CREATE: "Tạo bài viết",
  SUBMIT: "Gửi kiểm duyệt",
  WITHDRAW: "Rút yêu cầu duyệt",
  APPROVE: "Phê duyệt & xuất bản",
  REJECT: "Từ chối kiểm duyệt",
  REQUEST_CHANGES: "Yêu cầu chỉnh sửa",
  PUBLISH: "Xuất bản trực tiếp",
  UNPUBLISH: "Ngừng công khai",
  ARCHIVE: "Lưu trữ",
  RESTORE: "Khôi phục xuất bản",
  FEATURE: "Đánh dấu nổi bật",
  UNFEATURE: "Bỏ đánh dấu nổi bật",
  DETACH_TERMS: "Gỡ phân loại",
  RISK_QUEUED: "blog.risk.history.queued",
  RISK_STARTED: "blog.risk.history.started",
  RISK_COMPLETED: "blog.risk.history.completed",
  RISK_RECHECKED: "blog.risk.history.rechecked",
  RISK_FAILED: "blog.risk.history.failed",
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Bản nháp",
  PENDING_REVIEW: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Bị từ chối",
  WITHDRAWN: "Đã rút duyệt",
  SUPERSEDED: "Phiên bản cũ",
  PUBLISHED: "Đã xuất bản",
  UNPUBLISHED: "Ngừng công khai",
  ARCHIVED: "Đã lưu trữ",
};

const TECHNICAL_ACTIONS = new Set(["RISK_QUEUED", "RISK_STARTED", "RISK_RECHECKED", "RISK_FAILED"]);
const RECENT_MILESTONE_COUNT = 3;
const RECENT_REVISION_COUNT = 3;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ORGANIZER_ACTIONS = new Set(["CREATE", "SUBMIT", "WITHDRAW"]);
const ADMIN_ACTIONS = new Set([
  "APPROVE",
  "REJECT",
  "REQUEST_CHANGES",
  "PUBLISH",
  "UNPUBLISH",
  "ARCHIVE",
  "RESTORE",
  "FEATURE",
  "UNFEATURE",
  "DETACH_TERMS",
  "RISK_RECHECKED",
  "RISK_QUEUED",
]);

const RISK_PILL_TONE: Record<string, string> = {
  LOW: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300",
  MEDIUM: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300",
  HIGH: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300",
};
const RISK_PILL_NEUTRAL = "border-slate-200 bg-slate-50 text-slate-700 dark:border-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-300";

function formatActor(entry: BlogAuditEntry, t: (key: string) => string): string | null {
  const actor = entry.performedBy?.trim();
  if (!actor) return null;
  if (actor === "system:sesiscan") return t("blog.moderation.history.scanner");
  if (UUID_PATTERN.test(actor)) {
    if (ORGANIZER_ACTIONS.has(entry.action)) return t("Ban tổ chức");
    if (ADMIN_ACTIONS.has(entry.action)) return t("blog.moderation.history.admin");
    return null;
  }
  return actor;
}

function splitAuditHistory(history: BlogAuditEntry[]) {
  const milestones: BlogAuditEntry[] = [];
  const technical: BlogAuditEntry[] = [];
  const revisionsWithScanResult = new Set<string>();
  const newestFirst = [...history].sort(
    (left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt),
  );

  for (const entry of newestFirst) {
    if (TECHNICAL_ACTIONS.has(entry.action)) {
      technical.push(entry);
      continue;
    }
    if (entry.action === "RISK_COMPLETED") {
      const scanKey = entry.revisionId ?? "__post__";
      if (revisionsWithScanResult.has(scanKey)) {
        technical.push(entry);
        continue;
      }
      revisionsWithScanResult.add(scanKey);
    }
    milestones.push(entry);
  }

  return { milestones, technical };
}

export interface BlogRevisionHistoryProps {
  revisions?: BlogRevision[];
  history: BlogAuditEntry[];
  publishedRevisionId?: string | null;
  latestRevisionId?: string | null;
  versionNumbers?: Readonly<Record<string, number>>;
  compactModeration?: boolean;
  collapsible?: boolean;
}

function AuditTimeline({ history, versionNumbers, compact = false, showTechnicalDetails = false, highlightFirst = false, id }: {
  history: BlogAuditEntry[];
  versionNumbers?: Readonly<Record<string, number>>;
  compact?: boolean;
  showTechnicalDetails?: boolean;
  highlightFirst?: boolean;
  id?: string;
}) {
  const { t } = useTranslation();
  const compactMilestone = compact && !showTechnicalDetails;

  return (
    <ol id={id} className={`border-l-2 pl-3.5 ${compact
      ? compactMilestone
        ? "space-y-2.5 border-slate-200 dark:border-zinc-700"
        : "space-y-3 border-slate-200 dark:border-zinc-700"
      : "space-y-2.5 border-slate-200 dark:border-zinc-700"
    }`}>
      {history.map((entry, index) => {
        const isCurrent = compactMilestone && highlightFirst && index === 0;
        const riskAction = entry.action.startsWith("RISK_");
        const riskEntry = riskAction || Boolean(entry.overrideReason);
        const time = new Date(entry.createdAt);
        const timestamp = (compact || riskEntry) && Number.isFinite(time.getTime())
          ? time.toLocaleString(getLocale(), { dateStyle: "short", timeStyle: "short" })
          : formatBlogDate(entry.createdAt);
        const versionNumber = entry.revisionId ? versionNumbers?.[entry.revisionId] : undefined;
        const version = typeof versionNumber === "number" ? `v${versionNumber}` : null;
        const statusLabel = (status: string) => {
          if (riskAction) return t(`blog.risk.status.${status}`, { defaultValue: status });
          return compact ? t(STATUS_LABELS[status] ?? status) : status;
        };
        const statusChange = [entry.previousStatus, entry.newStatus]
          .filter((status): status is string => Boolean(status))
          .map(statusLabel)
          .join(" → ");
        const riskDetails = [
          entry.riskLevel ? t(`ai.risk.level.${entry.riskLevel}`) : null,
          typeof entry.riskScore === "number" ? `${entry.riskScore}/100` : null,
          entry.rulesetVersion ? t("blog.risk.ruleset", { version: entry.rulesetVersion }) : null,
        ].filter(Boolean).join(" · ");
        const attemptDetails = compact && showTechnicalDetails && [
          typeof entry.riskAttempt === "number" ? t("blog.moderation.history.attempt", { attempt: entry.riskAttempt }) : null,
          entry.errorCode ? t("blog.moderation.history.errorCode", { code: entry.errorCode }) : null,
        ].filter(Boolean).join(" · ");
        const actor = formatActor(entry, t);
        const riskPillText = [
          entry.riskLevel ? t(`ai.risk.level.${entry.riskLevel}`) : null,
          typeof entry.riskScore === "number" ? `${entry.riskScore}/100` : null,
        ].filter(Boolean).join(" ");
        const riskPillTone = entry.riskLevel ? RISK_PILL_TONE[entry.riskLevel] ?? RISK_PILL_NEUTRAL : RISK_PILL_NEUTRAL;

        return (
          <li
            key={entry.id}
            data-current={isCurrent ? "true" : undefined}
            className={`relative text-xs ${compactMilestone ? (isCurrent ? "space-y-1 rounded-xl bg-blue-50/70 px-2.5 py-2 -mr-1.5 dark:bg-blue-950/25" : "space-y-0.5") : "space-y-1"}`}
          >
            <span
              aria-hidden="true"
              className={`absolute -left-[21px] h-2.5 w-2.5 rounded-full ${isCurrent
                ? "top-3 border-2 border-blue-600 bg-blue-600 ring-4 ring-blue-100 dark:border-blue-500 dark:bg-blue-500 dark:ring-blue-950/70"
                : compactMilestone
                  ? "top-1.5 border-2 border-slate-300 bg-white dark:border-zinc-600 dark:bg-zinc-900"
                  : "top-1.5 border-2 border-brand-primary bg-white dark:bg-zinc-900"
              }`}
            />
            {compactMilestone ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <p className="font-bold app-text-main">{t(ACTION_LABELS[entry.action] ?? entry.action)}</p>
                  {isCurrent && (
                    <span className="inline-flex shrink-0 items-center rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-blue-900/60 dark:text-blue-200">
                      {t("blog.moderation.history.current")}
                    </span>
                  )}
                </div>
                {timestamp && <time dateTime={entry.createdAt} className="block text-[11px] tabular-nums app-text-muted">{timestamp}</time>}
                {(entry.revisionId || actor) && (
                  <div className="text-[11px] app-text-muted">
                    <span className="min-w-0 wrap-anywhere">
                      {entry.revisionId && (
                        <span title={!version ? entry.revisionId : undefined}>
                          {!version
                            ? t("blog.moderation.history.unknownRevision")
                            : t("blog.risk.history.revision", { revision: version })}
                        </span>
                      )}
                      {entry.revisionId && actor && " · "}
                      {actor}
                    </span>
                  </div>
                )}
                {riskPillText && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] app-text-muted">
                    <span>{t("blog.moderation.history.result")}</span>
                    <span className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[11px] font-bold tabular-nums ${riskPillTone}`}>
                      {riskPillText}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                  <span className="font-bold app-text-main">{t(ACTION_LABELS[entry.action] ?? entry.action)}</span>
                  {timestamp && <time dateTime={entry.createdAt} className="text-[11px] tabular-nums app-text-muted">{timestamp}</time>}
                </div>
                {statusChange && <p className="text-[11px] app-text-muted">{statusChange}</p>}
                {(compact || riskEntry) && (
                  <div className="space-y-0.5 wrap-anywhere text-[11px] app-text-muted">
                    {entry.revisionId && (
                      <p title={compact && !version ? entry.revisionId : undefined}>
                        {compact && !version
                          ? t("blog.moderation.history.unknownRevision")
                          : t("blog.risk.history.revision", { revision: version ?? entry.revisionId })}
                      </p>
                    )}
                    {riskDetails && <p>{riskDetails}</p>}
                    {attemptDetails && <p>{attemptDetails}</p>}
                    {compact && actor && <p>{t("blog.moderation.history.actor", { actor })}</p>}
                  </div>
                )}
              </>
            )}
            {entry.reason && (
              <p className="rounded-lg bg-slate-100/80 px-2.5 py-1.5 text-[11px] wrap-anywhere app-text-main dark:bg-zinc-800/80">
                {t("Lý do")}: {entry.reason}
              </p>
            )}
            {entry.overrideReason && (
              <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] wrap-anywhere text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                <span className="block font-bold">{t("blog.risk.overrideReason")}</span>
                {entry.overrideReason}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function CompactModerationHistory({ history, versionNumbers }: Pick<BlogRevisionHistoryProps, "history" | "versionNumbers">) {
  const { t } = useTranslation();
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const [technicalExpanded, setTechnicalExpanded] = useState(false);
  const { milestones, technical } = splitAuditHistory(history);
  const shown = expanded ? milestones : milestones.slice(0, RECENT_MILESTONE_COUNT);
  const hiddenCount = milestones.length - RECENT_MILESTONE_COUNT;

  return (
    <section aria-labelledby={`${id}-heading`} className="overflow-hidden rounded-2xl border app-border app-bg-card shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100/80 bg-[#EEF4FC] px-4 py-3 dark:border-blue-900/40 dark:bg-blue-950/30">
        <h4 id={`${id}-heading`} className="text-sm font-extrabold app-text-main">
          {t("Lịch sử kiểm duyệt")}
        </h4>
        <p className="text-xs font-semibold tabular-nums app-text-muted">
          {t("blog.moderation.history.count", { shown: shown.length, total: milestones.length })}
        </p>
      </header>
      <div className="space-y-3 p-4">
        {shown.length > 0 ? (
          <AuditTimeline history={shown} versionNumbers={versionNumbers} compact showTechnicalDetails={false} highlightFirst id={`${id}-milestones`} />
        ) : (
          <p className="text-xs app-text-muted">{t("blog.moderation.history.empty")}</p>
        )}
        {hiddenCount > 0 && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={`${id}-milestones`}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-blue-300 bg-blue-50/20 px-3 py-2 text-xs font-bold text-blue-600 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-500 dark:border-blue-700 dark:bg-blue-950/20 dark:text-blue-300 dark:hover:bg-blue-950/40"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? t("blog.moderation.history.collapse") : t("blog.moderation.history.viewAll", { count: hiddenCount })}
            <ChevronDown className={`h-3.5 w-3.5 ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
        )}
        {technical.length > 0 && (
          <div className="border-t app-border pt-2">
            <button
              type="button"
              aria-expanded={technicalExpanded}
              aria-controls={`${id}-technical`}
              className="flex min-h-8 w-full items-center justify-between gap-2 rounded-md px-2 text-left text-xs font-semibold app-text-muted hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-500 dark:hover:bg-zinc-800"
              onClick={() => setTechnicalExpanded(!technicalExpanded)}
            >
              {t("blog.moderation.history.technical", { count: technical.length })}
              <ChevronDown className={`h-3.5 w-3.5 ${technicalExpanded ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
            <div id={`${id}-technical`} hidden={!technicalExpanded} className="mt-3">
              {technicalExpanded && <AuditTimeline history={technical} versionNumbers={versionNumbers} compact showTechnicalDetails />}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function CollapsibleRevisionsCard({
  revisions,
  publishedRevisionId,
  latestRevisionId,
}: Pick<BlogRevisionHistoryProps, "publishedRevisionId" | "latestRevisionId"> & { revisions: BlogRevision[] }) {
  const { t } = useTranslation();
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const sorted = [...revisions].sort((a, b) => b.versionNumber - a.versionNumber);
  const shown = expanded ? sorted : sorted.slice(0, RECENT_REVISION_COUNT);
  const hiddenCount = sorted.length - RECENT_REVISION_COUNT;

  return (
    <section aria-labelledby={`${id}-heading`} className="overflow-hidden rounded-2xl border app-border app-bg-card shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100/80 bg-[#EEF4FC] px-4 py-3 dark:border-blue-900/40 dark:bg-blue-950/30">
        <h4 id={`${id}-heading`} className="text-sm font-extrabold app-text-main">
          {t("Các phiên bản nội dung")}
        </h4>
        <p className="text-xs font-semibold tabular-nums app-text-muted">
          {t("blog.moderation.revisions.count", { shown: shown.length, total: sorted.length })}
        </p>
      </header>
      <div className="space-y-3 p-4">
        <ul id={`${id}-list`} className="space-y-2">
          {shown.map((rev, index) => {
            const isPublished = rev.id === publishedRevisionId;
            const isCurrent = index === 0 || rev.id === latestRevisionId;
            return (
              <li
                key={rev.id}
                data-current={isCurrent ? "true" : undefined}
                className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                  isCurrent
                    ? "border-blue-300 bg-blue-50/70 dark:border-blue-700/70 dark:bg-blue-950/25"
                    : "app-border app-bg-card"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 font-bold app-text-main">
                    <span>v{rev.versionNumber}</span>
                    {isCurrent && (
                      <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-blue-900/60 dark:text-blue-200">
                        {t("blog.moderation.history.current")}
                      </span>
                    )}
                    {isPublished && (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        {t("Đang công khai")}
                      </span>
                    )}
                  </div>
                  <BlogRevisionStatusPill status={rev.status} />
                </div>
                <div className="line-clamp-1 font-medium app-text-main">{rev.title}</div>
                {rev.updatedAt && (
                  <div className="text-[11px] app-text-muted">
                    {t("Cập nhật: {{date}}", { date: formatBlogDate(rev.updatedAt) })}
                  </div>
                )}
                {rev.rejectionReason && (
                  <div className="flex items-start gap-1.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/30 p-2 text-[11px] text-rose-700 dark:text-rose-300">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{rev.rejectionReason}</span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {hiddenCount > 0 && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={`${id}-list`}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-blue-300 bg-blue-50/20 px-3 py-2 text-xs font-bold text-blue-600 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-500 dark:border-blue-700 dark:bg-blue-950/20 dark:text-blue-300 dark:hover:bg-blue-950/40"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? t("blog.moderation.revisions.collapse") : t("blog.moderation.revisions.viewAll", { count: hiddenCount })}
            <ChevronDown className={`h-3.5 w-3.5 ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}

/** Hiển thị danh sách phiên bản bài viết và lịch sử kiểm duyệt / thay đổi trạng thái. */
export const BlogRevisionHistory: React.FC<BlogRevisionHistoryProps> = ({
  revisions = [],
  history,
  publishedRevisionId,
  latestRevisionId,
  versionNumbers,
  compactModeration = false,
  collapsible = false,
}) => {
  const { t } = useTranslation();

  return (
    <div className="space-y-4">
      {revisions.length > 0 && (
        collapsible ? (
          <CollapsibleRevisionsCard
            revisions={revisions}
            publishedRevisionId={publishedRevisionId}
            latestRevisionId={latestRevisionId}
          />
        ) : (
          <div className="space-y-2.5">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider app-text-muted">
              <FileClock className="h-3.5 w-3.5 text-brand-primary" aria-hidden="true" />
              <span>{t("Các phiên bản nội dung")}</span>
            </h4>
            <ul className="space-y-2">
              {revisions.map((rev) => {
                const isPublished = rev.id === publishedRevisionId;
                const isLatest = rev.id === latestRevisionId;
                return (
                  <li
                    key={rev.id}
                    className="rounded-xl border app-border app-bg-card p-3 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 font-bold app-text-main">
                        <span>v{rev.versionNumber}</span>
                        {isPublished && (
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            {t("Đang công khai")}
                          </span>
                        )}
                        {isLatest && (
                          <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 dark:text-blue-300">
                            {t("Mới nhất")}
                          </span>
                        )}
                      </div>
                      <BlogRevisionStatusPill status={rev.status} />
                    </div>
                    <div className="line-clamp-1 font-medium app-text-main">{rev.title}</div>
                    {rev.updatedAt && (
                      <div className="text-[11px] app-text-muted">
                        {t("Cập nhật: {{date}}", { date: formatBlogDate(rev.updatedAt) })}
                      </div>
                    )}
                    {rev.rejectionReason && (
                      <div className="flex items-start gap-1.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/30 p-2 text-[11px] text-rose-700 dark:text-rose-300">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{rev.rejectionReason}</span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )
      )}

      {compactModeration || collapsible ? (
        <CompactModerationHistory history={history} versionNumbers={versionNumbers} />
      ) : (
        <div className="space-y-2.5">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider app-text-muted">
            <Clock className="h-3.5 w-3.5 text-brand-primary" aria-hidden="true" />
            <span>{t("Lịch sử kiểm duyệt")}</span>
          </h4>
          {history.length === 0 ? (
            <p className="rounded-xl border border-dashed app-border p-3 text-xs app-text-muted">
              {t("Chưa có lịch sử kiểm duyệt.")}
            </p>
          ) : (
            <AuditTimeline history={history} versionNumbers={versionNumbers} />
          )}
        </div>
      )}
    </div>
  );
};

export default BlogRevisionHistory;
