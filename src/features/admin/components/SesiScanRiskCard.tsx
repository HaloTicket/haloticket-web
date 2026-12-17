import { useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, Info, RefreshCw, ShieldCheck } from "lucide-react";
import { RiskBadge } from "@/features/admin/components/RiskBadge";
import { getLocale } from "@/i18n";
import type { AiRiskScoreResponse, RiskEvidence, RiskReasonItem } from "@/types/ai";
import type { BlogRiskStatus } from "@/types/blog";

type SesiScanStatus = BlogRiskStatus | "STALE";

export type SesiScanAssessment = Omit<Partial<AiRiskScoreResponse>, "risk_level" | "risk_score" | "assessed_at"> & {
  revisionId?: string;
  status?: SesiScanStatus;
  risk_level?: string | null;
  risk_score?: number | null;
  assessed_at?: string | null;
};

export interface SesiScanRiskCardProps {
  domain: "blog" | "event" | "interaction";
  title?: string;
  assessment?: SesiScanAssessment | null;
  status: SesiScanStatus;
  loading: boolean;
  refreshing: boolean;
  refreshDisabled?: boolean;
  error?: boolean;
  errorMessage?: string | null;
  onRefresh?: () => void;
  renderEvidence?: (piece: RiskEvidence) => ReactNode;
}

const POINT_PILL_TONE: Record<string, string> = {
  BLOCK: "bg-rose-100/80 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  HIGH: "bg-rose-100/80 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  MEDIUM: "bg-amber-100/80 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
  LOW: "bg-emerald-100/80 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
};
const POINT_PILL_NEUTRAL = "bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300";

function signedPoints(points: number) {
  return points < 0 ? `−${Math.abs(points)}` : `+${points}`;
}

function isUnavailable(item: RiskReasonItem) {
  return item.status === "not_assessed" || item.code.startsWith("UNAVAILABLE:");
}

export function SesiScanRiskCard({
  domain,
  title,
  assessment,
  status,
  loading,
  refreshing,
  refreshDisabled = false,
  error = false,
  errorMessage,
  onRefresh,
  renderEvidence,
}: SesiScanRiskCardProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const isEvent = domain === "event";
  const isInteraction = domain === "interaction";
  const busy = loading || refreshing || (!error && (status === "QUEUED" || status === "RUNNING"));
  const refreshLabel = error ? t("Thử lại") : isInteraction ? t("Quét lại") : t("ai.risk.rescore");
  const [detailsOpen, setDetailsOpen] = useState(!isInteraction);
  const detailsPanelId = useId();

  const coverage = assessment?.coverage;
  const items = assessment?.reason_items ?? [];
  const rulesUnavailable = coverage?.rules === false || items.some((item) => item.code === "RULES_UNAVAILABLE");
  const eventUnavailable = isEvent && (error || rulesUnavailable) && !busy;

  const rawScore = typeof assessment?.risk_score === "number" && Number.isFinite(assessment.risk_score)
    ? assessment.risk_score
    : null;
  const score = eventUnavailable ? null : rawScore;

  const timestamp = assessment?.assessed_at;
  const date = timestamp ? new Date(timestamp) : null;
  const time = date && Number.isFinite(date.getTime())
    ? date.toLocaleString(getLocale(), { dateStyle: "short", timeStyle: "short" })
    : null;

  const signals = coverage?.signals;
  const ai = coverage?.ai ?? assessment?.ai_layer;
  const findings = items.filter((item) => !isUnavailable(item));
  const scoredFindings = findings.filter((item) => item.weight !== 0);
  const legacyReasons = items.length === 0 ? assessment?.reasons ?? [] : [];
  const rawChecks = assessment?.evaluated_checks ?? (isInteraction ? coverage?.evaluated_checks : undefined);
  const hasEvaluatedChecks = Array.isArray(rawChecks);
  const findingCodes = new Set(findings.map((item) => item.code.toLowerCase()));
  const evaluatedChecks = (rawChecks ?? []).filter(
    (check) => !findingCodes.has(check.code.toLowerCase()),
  );
  const scoredEvaluatedChecks = evaluatedChecks.filter(
    (check) => check.status !== "not_applicable" && typeof check.weight === "number" && Number.isFinite(check.weight) && check.weight !== 0,
  );
  const pointsUnit = t("blog.risk.card.pointsUnit");
  const formatPoints = (points: number) => `${signedPoints(points)} ${pointsUnit}`;

  const missingSignals = [...new Set([
    ...(signals?.missing ?? []),
    ...items.filter((item) => item.layer === "SIGNAL" && isUnavailable(item)).map((item) => item.code),
  ].map((code) => code.replace(/^UNAVAILABLE:/, "")))];
  const showBreakdown = score !== null || (isInteraction && (
    findings.length > 0 || evaluatedChecks.length > 0 || legacyReasons.length > 0 || missingSignals.length > 0 || rulesUnavailable
  ));

  const checkLabel = (code: string, message?: string) => {
    const clean = code.replace(/^UNAVAILABLE:/, "").toLowerCase();
    if (isInteraction) return message?.trim() || clean.replace(/_/g, " ");
    if (isEvent) {
      return t(`ai.risk.finding.${clean}`, {
        defaultValue: t(`ai.risk.signal.${clean}`, {
          defaultValue: message?.trim() || t("blog.risk.finding.unknown"),
        }),
      });
    }
    return t(`blog.risk.finding.${clean}`, {
      defaultValue: message?.trim() || t("blog.risk.finding.unknown"),
    });
  };

  const signalLabel = (code: string) => {
    const clean = code.replace(/^UNAVAILABLE:/, "");
    if (isInteraction) return clean.replace(/_/g, " ");
    if (isEvent) {
      return t(`ai.risk.signal.${clean}`, { defaultValue: "" })
        || t(`ai.risk.finding.${clean.toLowerCase()}`, { defaultValue: "" })
        || clean.replace(/_/g, " ");
    }
    return t(`blog.risk.signal.${clean}`, { defaultValue: "" })
      || t(`blog.risk.finding.${clean.toLowerCase()}`, { defaultValue: "" })
      || clean.replace(/_/g, " ");
  };

  const findingName = (item: RiskReasonItem) => checkLabel(item.code, item.message);
  const strongestFindings = [...new Set(findings
    .filter((item) => item.weight > 0)
    .sort((a, b) => b.weight - a.weight)
    .map(findingName))].slice(0, 2);

  const hasAssessedLayers =
    coverage?.rules
    || Boolean(signals?.assessed)
    || ai === "ran"
    || evaluatedChecks.some((check) => check.status === "assessed");
  const hasStructuredBreakdown = Boolean(assessment?.reason_items || hasEvaluatedChecks || coverage);
  let conclusion = t("blog.risk.card.noBreakdown");
  if (strongestFindings.length > 0) {
    conclusion = t("blog.risk.card.findings", { findings: strongestFindings.join(", ") });
  } else if (score === 0 && hasAssessedLayers && hasStructuredBreakdown && legacyReasons.length === 0) {
    conclusion = t(findings.length > 0 ? "blog.risk.card.noPoints" : "ai.risk.noReasons");
  }

  // Trọng số đã áp dụng giới hạn theo nhóm. Backend có thể điều chỉnh tổng theo chính sách và miền điểm.
  const findingsTotal = findings.reduce((total, item) => total + item.weight, 0);
  const evaluatedTotal = evaluatedChecks.reduce(
    (total, check) => total + (check.status === "assessed" && typeof check.weight === "number" && Number.isFinite(check.weight) ? check.weight : 0),
    0,
  );
  const adjustment = !isInteraction && score !== null && hasStructuredBreakdown && legacyReasons.length === 0
    ? score - (findingsTotal + evaluatedTotal)
    : 0;

  const hasScoredBreakdown =
    scoredFindings.length > 0
    || scoredEvaluatedChecks.length > 0
    || legacyReasons.length > 0
    || adjustment !== 0;

  const hasCleanRuleLayer = coverage
    ? coverage.rules === true
    : evaluatedChecks.some((check) => check.layer === "RULE" && check.status === "assessed");
  const hasCleanSignalLayer = signals
    ? signals.assessed > 0
    : evaluatedChecks.some((check) => check.layer === "SIGNAL" && check.status === "assessed");
  const cleanSignalLabel = signals
    ? `${t("ai.risk.layer.SIGNAL")} (${signals.assessed}/${signals.total})`
    : t("ai.risk.layer.SIGNAL");
  const hasCleanAiLayer = ai === "ran";

  const assessedCleanLayers = !isInteraction && !hasScoredBreakdown
    ? [
        hasCleanRuleLayer ? { key: "RULE", label: t("ai.risk.layer.RULE") } : null,
        hasCleanSignalLayer ? { key: "SIGNAL", label: cleanSignalLabel } : null,
        hasCleanAiLayer ? { key: "AI", label: t("ai.risk.layer.AI") } : null,
      ].filter((layer): layer is { key: string; label: string } => layer !== null)
    : [];

  const statusLabel = loading
    ? t(isEvent ? "ai.risk.analyzing" : "blog.risk.loading")
    : refreshing && status !== "QUEUED"
      ? t("blog.risk.status.RUNNING")
      : status === "STALE" ? t("Kết quả đã cũ") : t(`blog.risk.status.${status}`);

  const rulesetLabel = assessment?.ruleset_version
    ? isEvent && /^[0-9.]+$/.test(assessment.ruleset_version.trim())
      ? t("ai.risk.ruleset", { version: assessment.ruleset_version })
      : t("blog.risk.ruleset", { version: assessment.ruleset_version })
    : null;

  const metadata = [
    !isInteraction && signals && t("blog.risk.card.coverage", { assessed: signals.assessed, total: signals.total }),
    t("blog.risk.footerStatus", { status: statusLabel }),
    [
      rulesetLabel,
      (assessment?.stored || assessment?.cached || Boolean(time)) && t("blog.risk.stored"),
    ].filter(Boolean).join(" · "),
  ].filter(Boolean).join(" | ");

  const aiTruncated = ai === "ran" && coverage?.ai_meta?.text_truncated;
  const aiDetailMessage = ai === "failed"
    ? t("blog.risk.aiFailed")
    : ai === "skipped"
      ? t("blog.risk.aiSkipped")
      : ai && ai !== "ran"
        ? t("blog.risk.aiUnavailable")
        : null;

  const isLegacyWithoutBreakdown =
    !hasEvaluatedChecks
    && !coverage
    && findings.length === 0
    && legacyReasons.length === 0
    && adjustment === 0;

  return (
    <section
      aria-labelledby={headingId}
      aria-busy={busy}
      className="min-w-0 overflow-hidden rounded-2xl border app-border app-bg-card text-sm shadow-sm"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100/80 bg-[#EEF4FC] px-4 py-2.5 dark:border-blue-900/40 dark:bg-blue-950/30">
        <h2 id={headingId} className="flex min-w-0 items-center gap-2 font-extrabold app-text-main">
          <ShieldCheck className="size-4 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <span>{title ?? t(isInteraction ? "Kết quả phân tích SesiScan" : "blog.risk.card.title")}</span>
        </h2>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {time && timestamp && (
            <time dateTime={timestamp} className="text-xs app-text-muted">
              {t("blog.risk.assessedAt", { time })}
            </time>
          )}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={busy || refreshDisabled}
              className="inline-flex min-h-7 cursor-pointer items-center gap-1.5 rounded-full border border-blue-200 app-bg-card px-3 text-xs font-semibold text-blue-600 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:cursor-default disabled:opacity-60 dark:border-blue-800 dark:text-blue-300 dark:hover:bg-blue-900/50"
            >
              <RefreshCw className={`size-3 ${busy ? "motion-safe:animate-spin" : ""}`} aria-hidden="true" />
              {refreshLabel}
            </button>
          )}
        </div>
      </header>

      {eventUnavailable ? (
        <div role="alert" className="space-y-2 px-4 py-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <RiskBadge assessment={null} />
            <span className="font-bold app-text-main">{t("ai.risk.cannot")}</span>
          </div>
          <p className="app-text-muted">
            {rulesUnavailable ? t("ai.risk.rulesUnavailable") : (errorMessage ?? t("blog.risk.loadFailed"))}
          </p>
        </div>
      ) : (
        <div className={showBreakdown ? "grid grid-cols-1 gap-4 px-4 py-3.5 sm:grid-cols-2" : "px-4 py-3.5"}>
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold app-text-main">{t("blog.risk.card.score")}</p>
              <RiskBadge assessment={score !== null ? assessment : null} showScore scoreSuffix={isInteraction ? undefined : "/100"} preserveIncompleteColor={isInteraction} />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap justify-between gap-x-2 text-xs app-text-main">
                <p className="font-bold">{t("blog.risk.card.analysisStatus")}</p>
                <p role="status" className="font-semibold">{statusLabel}</p>
              </div>
              {error && <p role="alert" className="text-xs text-amber-800 dark:text-amber-300">{errorMessage ?? t("blog.risk.loadFailed")}</p>}
              {score !== null && (busy || status !== "COMPLETE" || error) && (
                <p className="text-xs app-text-muted">{t("blog.risk.previousResult")}</p>
              )}
              {assessment?.complete === false && (isInteraction || assessment.risk_level !== "LOW") && (
                <p className="text-xs app-text-muted">{t("blog.risk.partial")}</p>
              )}
            </div>
            {isInteraction && (coverage || ai) && (
              <dl className="space-y-1 text-xs app-text-muted">
                {typeof coverage?.rules === "boolean" && (
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <dt>{t("ai.risk.layer.RULE")}</dt>
                    <dd>{t(coverage.rules ? "blog.risk.check.assessed" : "ai.risk.notAssessed")}</dd>
                  </div>
                )}
                {signals && (
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <dt>{t("ai.risk.layer.SIGNAL")}</dt>
                    <dd>{t("blog.risk.card.coverage", { assessed: signals.assessed, total: signals.total })}</dd>
                  </div>
                )}
                {ai && (
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <dt>{t("ai.risk.layer.AI")}</dt>
                    <dd>{t(`ai.risk.aiStatus.${ai}`, { defaultValue: t("ai.risk.aiStatus.unavailable") })}</dd>
                  </div>
                )}
              </dl>
            )}
            {ai && (ai !== "ran" || aiTruncated) && (
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold app-text-muted">{t("blog.risk.aiTitle")}</p>
                {aiDetailMessage && (
                  <p className={ai === "failed" ? "text-amber-700 dark:text-amber-300" : "app-text-main"}>
                    {aiDetailMessage}
                  </p>
                )}
                {aiTruncated && (
                  <p className="app-text-muted">{t(isEvent ? "ai.risk.aiTruncated" : "blog.risk.aiTruncated")}</p>
                )}
              </div>
            )}
            {isEvent && coverage?.ai_meta?.verify === "ran" && (coverage.ai_meta.verify_removed ?? []).length > 0 && (
              <p data-testid="risk-verify-removed" className="text-xs app-text-muted">
                {t("ai.risk.verifyRemoved", { count: coverage.ai_meta.verify_removed?.length ?? 0 })}
              </p>
            )}
            {isEvent && coverage?.ai_meta?.verify === "failed" && (
              <p data-testid="risk-verify-failed" className="text-xs app-text-muted">
                {t("ai.risk.verifyFailed")}
              </p>
            )}
            {isEvent && (coverage?.ai_overlap_dropped ?? 0) > 0 && (
              <p data-testid="risk-overlap-dropped" className="text-xs app-text-muted">
                {t("ai.risk.overlapDropped", { count: coverage?.ai_overlap_dropped ?? 0 })}
              </p>
            )}
            {(score !== null || (isInteraction && strongestFindings.length > 0)) && (
              <div className="space-y-1.5 text-xs">
                <p className="font-bold app-text-main">{t("blog.risk.card.summary")}</p>
                <p className={`rounded-xl border px-3 py-2.5 leading-relaxed app-text-main ${strongestFindings.length
                  ? "border-amber-100 bg-amber-50/90 dark:border-amber-900/40 dark:bg-amber-950/30"
                  : "border-slate-100 bg-slate-50/80 dark:border-zinc-800 dark:bg-zinc-900/50"}`}>
                  {conclusion}
                </p>
              </div>
            )}
          </div>

          {showBreakdown && (
            <div className="min-w-0 space-y-2 border-t border-slate-100 pt-3 dark:border-zinc-800 sm:border-t-0 sm:pt-0">
              <h3 className="text-xs font-bold app-text-main">
                <button
                  type="button"
                  aria-expanded={detailsOpen}
                  aria-controls={detailsPanelId}
                  onClick={() => setDetailsOpen((open) => !open)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded py-0.5 text-left hover:text-blue-600 focus-visible:outline-2 focus-visible:outline-blue-500 dark:hover:text-blue-400"
                >
                  <span>{t("blog.risk.card.details")}</span>
                  <ChevronDown
                    className={`size-4 shrink-0 app-text-muted transition-transform duration-150 ${detailsOpen ? "rotate-180" : ""}`}
                    aria-hidden="true"
                  />
                </button>
              </h3>
              <div id={detailsPanelId} hidden={!detailsOpen} className="space-y-2">
                {(scoredFindings.length > 0 || scoredEvaluatedChecks.length > 0 || assessedCleanLayers.length > 0 || adjustment !== 0) && (
                  <ul key={assessment?.revisionId ?? assessment?.event_id ?? assessment?.assessment_id} className="space-y-1.5 text-xs">
                    {scoredFindings.map((item, index) => {
                      const name = findingName(item);
                      const evidence = item.evidence ?? [];
                      const hasEvidence = evidence.length > 0;
                      const explanation = item.message?.trim() && item.message.trim() !== name ? item.message.trim() : null;
                      const severity = item.severity ?? assessment?.risk_level ?? "";
                      const pointTone = item.weight > 0 ? POINT_PILL_TONE[severity] ?? POINT_PILL_TONE.MEDIUM : POINT_PILL_NEUTRAL;
                      const iconTone = item.weight > 0
                        ? severity === "HIGH" || severity === "BLOCK"
                          ? "text-rose-500 dark:text-rose-400"
                          : "text-amber-500 dark:text-amber-400"
                        : "text-blue-500 dark:text-blue-400";
                      const points = (
                        <span className={`inline-flex min-w-10 shrink-0 whitespace-nowrap items-center justify-center rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${pointTone}`}>
                          {formatPoints(item.weight)}
                        </span>
                      );
                      const headerRow = (
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <Info className={`size-3.5 shrink-0 ${iconTone}`} aria-hidden="true" />
                            <span className="min-w-0 flex-1 break-words font-semibold app-text-main">{name}</span>
                            {points}
                            {hasEvidence && (
                              <ChevronDown className="size-3.5 shrink-0 app-text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
                            )}
                          </span>
                          {(explanation || item.capped) && (
                            <span className="mt-0.5 block space-y-0.5 pl-5.5 text-xs font-normal app-text-muted">
                              {explanation && <span className="block break-words">{explanation}</span>}
                              {item.capped && <span className="block">{t("ai.risk.capped")}</span>}
                            </span>
                          )}
                        </span>
                      );
                      return (
                        <li key={`${item.layer}-${item.code}-${index}`} className="py-1">
                          {hasEvidence ? (
                            <details className="group">
                              <summary
                                title={t("ai.risk.evidence")}
                                className="flex cursor-pointer list-none items-start gap-2 rounded focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-500 [&::-webkit-details-marker]:hidden"
                              >
                                {headerRow}
                              </summary>
                              <div className="mt-1.5 ml-5.5 space-y-1 rounded-lg bg-slate-50/90 px-2.5 py-2 app-text-muted dark:bg-zinc-900/60">
                                <p className="font-semibold">{t("ai.risk.evidence")} · {t(`ai.risk.layer.${item.layer}`)}</p>
                                <ul className="space-y-1" aria-label={t("ai.risk.evidence")}>
                                  {evidence.map((piece, pieceIndex) => (
                                    <li key={pieceIndex} className="break-words">
                                      {renderEvidence?.(piece) ?? (
                                        <q className="rounded bg-amber-100/70 px-1 text-slate-900 dark:bg-amber-400/20 dark:text-amber-100">
                                          {piece.text}
                                        </q>
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            </details>
                          ) : (
                            <div className="flex items-start gap-2 app-text-main">{headerRow}</div>
                          )}
                        </li>
                      );
                    })}
                    {scoredEvaluatedChecks.map((check, index) => (
                      <li key={`${check.layer}-${check.code}-${index}`} className="flex items-center justify-between gap-2 py-1 app-text-main">
                        <span className="flex min-w-0 flex-1 items-center gap-2">
                          <Info className="size-3.5 shrink-0 text-blue-500 dark:text-blue-400" aria-hidden="true" />
                          <span className="min-w-0 flex-1 break-words">{checkLabel(check.code, check.message)}</span>
                        </span>
                        <span className={`inline-flex min-w-10 shrink-0 whitespace-nowrap items-center justify-center rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${POINT_PILL_NEUTRAL}`}>
                          {formatPoints(check.weight ?? 0)}
                        </span>
                      </li>
                    ))}
                    {assessedCleanLayers.map((layer) => (
                      <li key={`clean-${layer.key}`} className="flex items-center justify-between gap-2 py-1 app-text-main">
                        <span className="flex min-w-0 flex-1 items-center gap-2">
                          <Info className="size-3.5 shrink-0 text-blue-500 dark:text-blue-400" aria-hidden="true" />
                          <span className="min-w-0 flex-1 break-words">{layer.label}</span>
                        </span>
                        <span className={`inline-flex min-w-10 shrink-0 whitespace-nowrap items-center justify-center rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${POINT_PILL_NEUTRAL}`}>
                          {formatPoints(0)}
                        </span>
                      </li>
                    ))}
                    {adjustment !== 0 && (
                      <li className="flex items-center justify-between gap-2 py-1 app-text-muted">
                        <span className="flex min-w-0 flex-1 items-center gap-2">
                          <Info className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                          <span className="min-w-0 flex-1 break-words">{t("blog.risk.card.adjustment")}</span>
                        </span>
                        <span className={`inline-flex min-w-10 shrink-0 whitespace-nowrap items-center justify-center rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${POINT_PILL_NEUTRAL}`}>
                          {formatPoints(adjustment)}
                        </span>
                      </li>
                    )}
                  </ul>
                )}
                {legacyReasons.length > 0 && (
                  <ul className="list-inside list-disc text-xs app-text-muted">
                    {legacyReasons.map((reason, index) => <li key={index}>{reason}</li>)}
                  </ul>
                )}
                {isLegacyWithoutBreakdown && (
                  <p className="text-xs app-text-muted">
                    {t(onRefresh ? "blog.risk.card.legacyNoChecks" : "blog.risk.card.legacyNoChecksReadonly")}
                  </p>
                )}
                {rulesUnavailable && <p className="text-xs app-text-muted">{t("blog.risk.card.rulesUnavailable")}</p>}
                {missingSignals.length > 0 && (
                  <p className="text-xs app-text-muted">
                    {t("blog.risk.missingSignals", {
                      signals: missingSignals.map(signalLabel).join(", "),
                    })}
                  </p>
                )}
                {score !== null && (
                  <div className="flex items-baseline justify-between gap-2 border-t border-slate-100 pt-2 text-xs font-bold app-text-main dark:border-zinc-800">
                    <span>{t("blog.risk.card.total")}</span>
                    <span className="shrink-0 tabular-nums">
                      <span>{score}</span>
                      {!isInteraction && <span className="font-medium app-text-muted">/100</span>}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <footer className="text-xs app-text-muted">
        {metadata && (
          <div className="flex items-start gap-2 border-t border-slate-100 px-4 py-2.5 dark:border-zinc-800">
            <Info className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <div className="space-y-0.5">
              <p>{metadata}</p>
              {time && <p>{t("blog.risk.footerAt", { time })}</p>}
            </div>
          </div>
        )}
        <p className="border-t border-slate-100 px-4 py-2 dark:border-zinc-800">{t("blog.risk.advisory")}</p>
      </footer>
    </section>
  );
}

export default SesiScanRiskCard;
