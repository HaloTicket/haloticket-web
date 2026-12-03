import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import { FiRefreshCw, FiShield } from "react-icons/fi";
import { getLocale } from "@/i18n";
import type { AiRiskScoreResponse, RiskEvidence, RiskLayer, RiskReasonItem } from "@/types/ai";
import { RiskBadge } from "./RiskBadge";

/** Props của bảng lý do rủi ro: kết quả đánh giá, hàm chấm lại và cờ đang chấm lại. */
interface RiskReasonsPanelProps {
  assessment?: (Omit<Partial<AiRiskScoreResponse>, "risk_level" | "risk_score" | "assessed_at"> & {
    risk_level?: string | null;
    risk_score?: number | null;
    assessed_at?: string | null;
  }) | null;
  onRefresh?: () => void;
  refreshing?: boolean;
  variant?: "blog";
  refreshLabel?: string;
  status?: ReactNode;
  renderEvidence?: (piece: RiskEvidence) => ReactNode;
}

const LAYERS: RiskLayer[] = ["RULE", "SIGNAL", "AI"];

/** Định dạng thời điểm đánh giá; thiếu hoặc sai thì trả về `null`. */
function formatTime(value?: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString(getLocale(), { dateStyle: "short", timeStyle: "short" }) : null;
}

/** Bảng "Vì sao": mọi lý do của đánh giá được nhóm theo tầng, kèm bằng chứng trích dẫn, độ phủ và nút chấm lại. */
export function RiskReasonsPanel({ assessment, onRefresh, refreshing = false, variant, refreshLabel, status, renderEvidence }: RiskReasonsPanelProps) {
  const { t } = useTranslation();
  const blog = variant === "blog";
  const items: RiskReasonItem[] = assessment?.reason_items ?? [];
  const coverage = assessment?.coverage;
  const signals = coverage?.signals;
  const rulesDown = coverage ? coverage.rules === false : false;
  const time = formatTime(assessment?.assessed_at);
  const hasFindings = items.some((item) => item.status !== "not_assessed");

  // Hợp đồng cũ chỉ có chuỗi thuần; hiển thị chúng khi máy chủ không gửi mục có cấu trúc.
  const legacyReasons = items.length === 0 ? assessment?.reasons ?? [] : [];

  return (
    <section aria-label={t(blog ? "ai.risk.title" : "ai.risk.why")} aria-busy={refreshing} className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex flex-wrap items-center gap-2 text-sm font-bold app-text-main">
          <FiShield className="h-4 w-4 text-blue-500" aria-hidden="true" />
          <span>{t("ai.risk.title")}</span>
          {assessment && <RiskBadge assessment={assessment} showScore />}
        </h4>
        {onRefresh && <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          title={refreshLabel ?? t("ai.risk.rescoreTitle")}
          className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border app-border app-bg-card px-2.5 py-1 text-[11px] font-bold text-blue-600 transition-colors hover:bg-blue-50 disabled:opacity-50 dark:text-blue-400 dark:hover:bg-blue-950/40"
        >
          <FiRefreshCw className={`h-3 w-3 ${refreshing ? "motion-safe:animate-spin" : ""}`} aria-hidden="true" />
          <span>{refreshLabel ?? t("ai.risk.rescore")}</span>
        </button>}
      </div>

      {status}
      {assessment && <>
        <h5 className="text-[11px] font-extrabold uppercase tracking-wider app-text-muted">{t("ai.risk.why")}</h5>

      {rulesDown && <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-2 font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">{t("ai.risk.rulesUnavailable")}</p>}

      {!hasFindings && legacyReasons.length === 0 && !rulesDown && <p className="app-text-muted">{t("ai.risk.noReasons")}</p>}

      {legacyReasons.length > 0 && (
        <ul className="list-inside list-disc space-y-0.5 app-text-muted">
          {legacyReasons.map((reason, index) => <li key={index}>{reason}</li>)}
        </ul>
      )}

      {LAYERS.map((layer) => {
        const group = items.filter((item) => item.layer === layer);
        const blogAi = blog && layer === "AI";
        const blogSignals = blog && layer === "SIGNAL";
        if (group.length === 0 && !blogAi && !blogSignals) return null;
        return (
          <div key={layer} data-layer={layer} className="space-y-1.5">
            <p className="font-bold app-text-main">{t(blogAi ? "blog.risk.aiTitle" : `ai.risk.layer.${layer}`)}</p>
            {blogAi && coverage?.ai === "ran" && coverage.ai_meta?.text_truncated && (
              <p className="app-text-muted">{t("blog.risk.aiTruncated")}</p>
            )}
            {group.length === 0 && <p className="app-text-muted">
              {t(blogAi ? coverage?.ai === "ran" ? "blog.risk.aiClear" : "blog.risk.aiUnavailable" : "blog.risk.signalsClear")}
            </p>}
            {group.length > 0 && <ul className="space-y-1.5">
              {group.map((item) => {
                const muted = item.status === "not_assessed";
                const name = blog && !muted ? t(`blog.risk.finding.${item.code.toLowerCase()}`, { defaultValue: "" }) : "";
                return (
                  <li key={`${item.code}-${item.message}`} className={`rounded-lg border app-border p-2 ${muted ? "bg-slate-50 opacity-75 dark:bg-slate-900/40" : "app-bg-card"}`}>
                    {name && <p className="font-semibold app-text-main">{name}</p>}
                    <p className={muted || name ? "app-text-muted" : "font-semibold app-text-main"}>
                      {muted && !blog ? `${t("ai.risk.notAssessed")}: ${item.code.replace(/^UNAVAILABLE:/, "")}` : item.message}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] app-text-muted">
                      {item.code}
                      {!muted && item.weight > 0 ? ` · +${item.weight}` : ""}
                      {!muted && item.capped ? ` · ${t("ai.risk.capped")}` : ""}
                    </p>
                    {!muted && (item.evidence ?? []).length > 0 && (
                      <ul className="mt-1 space-y-0.5" aria-label={t("ai.risk.evidence")}>
                        {(item.evidence ?? []).map((piece, index) => (
                          <li key={index} className="break-words">
                            {renderEvidence?.(piece) ?? <q className="rounded bg-amber-100/70 px-1 text-slate-900 dark:bg-amber-400/20 dark:text-amber-100">{piece.text}</q>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>}
          </div>
        );
      })}

      <div className="space-y-0.5 border-t app-border pt-2 app-text-muted">
        {coverage && signals && (
          <p>{t("ai.risk.coverage", { assessed: signals.assessed, total: signals.total, ai: t(`ai.risk.ai.${coverage.ai}`) })}</p>
        )}
        {blog && signals && signals.missing.length > 0 && (
          <p>{t("blog.risk.missingSignals", { signals: signals.missing.map((code) =>
            t(`blog.risk.signal.${code.replace(/^UNAVAILABLE:/, "")}`, { defaultValue: code })).join(", ") })}</p>
        )}
        {coverage?.ai_meta?.verify === "ran" && (coverage.ai_meta.verify_removed ?? []).length > 0 && (
          <p data-testid="risk-verify-removed">{t("ai.risk.verifyRemoved", { count: coverage.ai_meta.verify_removed?.length ?? 0 })}</p>
        )}
        {coverage?.ai_meta?.verify === "failed" && <p data-testid="risk-verify-failed">{t("ai.risk.verifyFailed")}</p>}
        {(coverage?.ai_overlap_dropped ?? 0) > 0 && <p data-testid="risk-overlap-dropped">{t("ai.risk.overlapDropped", { count: coverage?.ai_overlap_dropped ?? 0 })}</p>}
        <p>
          {[assessment.ruleset_version ? t(blog ? "blog.risk.ruleset" : "ai.risk.ruleset", { version: assessment.ruleset_version }) : null,
            time ? t("ai.risk.assessedAt", { time }) : null,
            blog && (assessment.stored || time) ? t("blog.risk.stored") : assessment.cached ? t("ai.risk.cached") : null]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      </>}
      <p className="font-semibold app-text-muted">{t(blog ? "blog.risk.advisory" : "ai.risk.advisory")}</p>
    </section>
  );
}

export default RiskReasonsPanel;
