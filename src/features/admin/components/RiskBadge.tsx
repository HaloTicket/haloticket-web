import { useTranslation } from "react-i18next";
import type { AiRiskScoreResponse } from "@/types/ai";

/** Phần dữ liệu của kết quả đánh giá rủi ro mà huy hiệu cần dùng. */
type BadgeSource = Pick<AiRiskScoreResponse, "complete" | "coverage"> & {
  risk_level?: AiRiskScoreResponse["risk_level"] | null;
  risk_score?: number | null;
};

/** Props của huy hiệu rủi ro: kết quả đánh giá, có hiện điểm hay không, lớp CSS thêm. */
interface RiskBadgeProps {
  assessment?: BadgeSource | null;
  label?: string;
  warning?: boolean;
  /** Hiện điểm 0-100 bên cạnh mức rủi ro. */
  showScore?: boolean;
  scoreSuffix?: string;
  className?: string;
  compact?: boolean;
}

const LEVEL_CLASS: Record<string, string> = {
  HIGH: "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300",
  MEDIUM: "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300",
  LOW: "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300",
};
const NEUTRAL_CLASS = "border-slate-300 bg-slate-50 text-slate-600 dark:border-slate-600 dark:bg-slate-800/60 dark:text-slate-300";

/**\n * Huy hiệu mức rủi ro dùng chung cho hàng đợi duyệt và trang chi tiết.\n * Mức LOW của đánh giá chưa đầy đủ không bao giờ tô xanh: hiện kiểu trung tính nét đứt "Thấp (chưa đầy đủ)".\n */
export function RiskBadge({ assessment, label, warning = false, showScore = false, scoreSuffix, className = "", compact = false }: RiskBadgeProps) {
  const { t } = useTranslation();
  const level = String(assessment?.risk_level).toUpperCase();
  const score = assessment?.risk_score;
  if (!assessment || !Object.hasOwn(LEVEL_CLASS, level) || (showScore && !Number.isFinite(score))) {
    return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${compact ? "whitespace-nowrap " : ""}${warning ? LEVEL_CLASS.MEDIUM : `border-dashed ${NEUTRAL_CLASS}`} ${className}`}>{label ?? t("ai.risk.unscored")}</span>;
  }
  const incomplete = assessment.complete === false;
  const incompleteLow = level === "LOW" && incomplete;
  const aiMissing = assessment.coverage ? assessment.coverage.ai !== "ran" : false;
  const base = incompleteLow ? `${NEUTRAL_CLASS} border-dashed` : LEVEL_CLASS[level];
  const text = incompleteLow && !compact
    ? t("ai.risk.lowIncomplete")
    : t("ai.risk.level." + level);
  const hints = [
    incompleteLow ? t("ai.risk.lowIncompleteHint") : undefined,
    compact && aiMissing ? t("ai.risk.notRun") : undefined,
  ].filter((hint): hint is string => Boolean(hint));
  const badgeTitle = hints.length > 0 ? hints.join(" · ") : undefined;
  const scoreValue = showScore && Number.isFinite(assessment.risk_score)
    ? `${assessment.risk_score}${scoreSuffix ?? ""}`
    : undefined;

  return (
    <span className={`inline-flex ${compact ? "relative flex-col items-start gap-0.5 " : "flex-wrap items-center gap-1 "}${className}`}>
      <span
        data-testid="risk-badge"
        data-level={level}
        data-incomplete={incomplete ? "true" : "false"}
        title={badgeTitle}
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-extrabold ${compact ? "whitespace-nowrap " : ""}${base}`}
      >
        {text}
        {scoreValue !== undefined && <span className="font-black">{scoreValue}</span>}
      </span>
      {compact && incomplete && (
        <span data-testid="risk-incomplete-note" className="whitespace-nowrap text-[11px] font-medium app-text-muted">
          {t("Chưa đủ lớp")}
        </span>
      )}
      {compact && aiMissing && <span className="sr-only">{t("ai.risk.notRun")}</span>}
      {!compact && aiMissing && (
        <span data-testid="risk-ai-chip" className="inline-flex items-center rounded-full border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-400">
          {t("ai.risk.notRun")}
        </span>
      )}
    </span>
  );
}

export default RiskBadge;
