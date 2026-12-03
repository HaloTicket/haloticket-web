import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown } from "lucide-react";
import { ModerationCard } from "@/features/admin/components/ModerationCard";
import type { EventModerationHistoryEntry } from "@/types";
import type { AiRiskScoreResponse } from "@/types/ai";
import { flagLabel, parseRejectionNotes } from "@/utils/rejectionFeedback";
import {
  buildEventModerationTimeline,
  formatEventDate,
  isUuidString,
  type EventTimelineEntry,
} from "./eventApprovalHelpers";

const RECENT_MILESTONE_COUNT = 3;

const ACTION_LABELS: Record<string, string> = {
  APPROVED: "Phê duyệt sự kiện",
  CHANGES_REQUESTED: "Yêu cầu chỉnh sửa",
  REJECTED: "Từ chối duyệt",
  APPROVAL_REVERTED: "Hoàn tác phê duyệt",
  RISK_COMPLETED: "SesiScan đã chấm",
  RISK_QUEUED: "blog.risk.history.queued",
  RISK_STARTED: "blog.risk.history.started",
  RISK_RECHECKED: "blog.risk.history.rechecked",
  RISK_FAILED: "blog.risk.history.failed",
};

const RISK_PILL_TONE: Record<string, string> = {
  LOW: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300",
  MEDIUM: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300",
  HIGH: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300",
};
const RISK_PILL_NEUTRAL = "border-slate-200 bg-slate-50 text-slate-700 dark:border-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-300";

function formatEventActor(actor: string | null, t: (key: string) => string): string | null {
  const clean = actor?.trim();
  if (!clean) return null;
  if (clean === "system:sesiscan") return t("blog.moderation.history.scanner");
  if (isUuidString(clean)) return t("blog.moderation.history.admin");
  return clean;
}

function formatEntryActionLabel(entry: EventTimelineEntry, t: (key: string) => string): string {
  if (entry.action === "APPROVED" && entry.fromStatus === "UPDATE_PENDING") {
    return t("Phê duyệt cập nhật");
  }
  return t(ACTION_LABELS[entry.action] ?? entry.action);
}

function EventAuditTimeline({
  entries,
  highlightFirst = false,
  showTechnicalDetails = false,
  id,
}: {
  entries: EventTimelineEntry[];
  highlightFirst?: boolean;
  showTechnicalDetails?: boolean;
  id?: string;
}) {
  const { t } = useTranslation();

  return (
    <ol id={id} className="space-y-2.5 border-l-2 border-slate-200 pl-3.5 dark:border-zinc-700">
      {entries.map((entry, index) => {
        const isLatest = highlightFirst && index === 0;
        const timestamp = formatEventDate(entry.decidedAt);
        const actor = formatEventActor(entry.actor, t);
        const riskPillText = [
          entry.riskLevel ? t(`ai.risk.level.${entry.riskLevel}`, { defaultValue: entry.riskLevel }) : null,
          typeof entry.riskScore === "number" ? `${entry.riskScore}/100` : null,
        ].filter(Boolean).join(" ");
        const riskPillTone = entry.riskLevel ? (RISK_PILL_TONE[entry.riskLevel] ?? RISK_PILL_NEUTRAL) : RISK_PILL_NEUTRAL;
        const parsedNotes = entry.notes ? parseRejectionNotes(entry.notes) : null;
        const noteText = parsedNotes?.noteText?.trim();
        const flaggedLabels = (parsedNotes?.flaggedFields ?? []).map((fieldId) => t(flagLabel(fieldId)));

        return (
          <li
            key={entry.id}
            data-latest={isLatest ? "true" : undefined}
            className="relative space-y-0.5 text-xs"
          >
            <span
              aria-hidden="true"
              className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ${isLatest
                ? "border-2 border-blue-600 bg-blue-600 ring-4 ring-blue-100 dark:border-blue-500 dark:bg-blue-500 dark:ring-blue-950/70"
                : "border-2 border-slate-300 bg-white dark:border-zinc-600 dark:bg-zinc-900"
              }`}
            />

            <p className="font-bold app-text-main">{formatEntryActionLabel(entry, t)}</p>

            {timestamp && (
              <time dateTime={entry.decidedAt} className="block text-[11px] tabular-nums app-text-muted">
                {timestamp}
              </time>
            )}

            {actor && (
              <p className="text-[11px] wrap-anywhere app-text-muted">{actor}</p>
            )}

            {showTechnicalDetails && (entry.riskAttempt || entry.errorCode) && (
              <p className="text-[11px] wrap-anywhere app-text-muted">
                {[
                  typeof entry.riskAttempt === "number" ? t("blog.moderation.history.attempt", { attempt: entry.riskAttempt }) : null,
                  entry.errorCode ? t("blog.moderation.history.errorCode", { code: entry.errorCode }) : null,
                ].filter(Boolean).join(" · ")}
              </p>
            )}

            {riskPillText && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] app-text-muted">
                <span>{t("blog.moderation.history.result")}</span>
                <span className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[11px] font-bold tabular-nums ${riskPillTone}`}>
                  {riskPillText}
                </span>
              </div>
            )}

            {entry.reason && (
              <p className="rounded-lg bg-slate-100/80 px-2.5 py-1.5 text-[11px] wrap-anywhere app-text-main dark:bg-zinc-800/80">
                {t("Lý do")}: {entry.reason}
              </p>
            )}

            {(noteText || flaggedLabels.length > 0) && (
              <div className="space-y-0.5 rounded-lg bg-slate-100/60 px-2.5 py-1.5 text-[11px] wrap-anywhere app-text-muted dark:bg-zinc-800/50">
                {noteText && <p className="app-text-main">{noteText}</p>}
                {flaggedLabels.length > 0 && (
                  <p>{t("Mục đánh dấu")}: {flaggedLabels.join(", ")}</p>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export interface EventModerationHistoryProps {
  moderationHistory?: EventModerationHistoryEntry[];
  riskScore: AiRiskScoreResponse | null;
}

/** Thẻ lịch sử kiểm duyệt sự kiện: ưu tiên 3 mốc mới nhất, thu gọn phần cũ và tách riêng nhật ký kỹ thuật nếu có. */
export function EventModerationHistory({ moderationHistory, riskScore }: EventModerationHistoryProps) {
  const { t } = useTranslation();
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const [technicalExpanded, setTechnicalExpanded] = useState(false);

  const { milestones, technical } = buildEventModerationTimeline(moderationHistory, riskScore);
  const shown = expanded ? milestones : milestones.slice(0, RECENT_MILESTONE_COUNT);
  const hiddenCount = milestones.length - RECENT_MILESTONE_COUNT;

  return (
    <ModerationCard
      title={t("Lịch sử kiểm duyệt")}
      headingId={`${id}-heading`}
      headerRight={
        <p className="text-xs font-semibold tabular-nums app-text-muted">
          {t("blog.moderation.history.count", { shown: shown.length, total: milestones.length })}
        </p>
      }
    >
      <div className="space-y-3 p-4">
        {shown.length > 0 ? (
          <EventAuditTimeline entries={shown} highlightFirst id={`${id}-milestones`} />
        ) : (
          <p className="text-xs app-text-muted">{t("blog.moderation.history.empty")}</p>
        )}

        {hiddenCount > 0 && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={`${id}-milestones`}
            onClick={() => setExpanded((prev) => !prev)}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-blue-300 bg-blue-50/20 px-3 py-2 text-xs font-bold text-blue-600 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-500 dark:border-blue-700 dark:bg-blue-950/20 dark:text-blue-300 dark:hover:bg-blue-950/40"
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
              onClick={() => setTechnicalExpanded((prev) => !prev)}
              className="flex min-h-8 w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 text-left text-xs font-semibold app-text-muted hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-500 dark:hover:bg-zinc-800"
            >
              {t("blog.moderation.history.technical", { count: technical.length })}
              <ChevronDown className={`h-3.5 w-3.5 ${technicalExpanded ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
            <div id={`${id}-technical`} hidden={!technicalExpanded} className="mt-3">
              {technicalExpanded && <EventAuditTimeline entries={technical} showTechnicalDetails />}
            </div>
          </div>
        )}
      </div>
    </ModerationCard>
  );
}

export default EventModerationHistory;
