import { useTranslation } from "react-i18next";
import { BlogFilterSelect } from "@/components/blog/management/BlogManagementTable";
import { RiskBadge } from "@/features/admin/components/RiskBadge";
import type { BlogRiskAssessment, BlogRiskStatus } from "@/types/blog";
import type { RiskLevel } from "@/types/ai";

const LEVELS: RiskLevel[] = ["LOW", "MEDIUM", "HIGH"];
const STATUSES: BlogRiskStatus[] = ["UNSCORED", "QUEUED", "RUNNING", "COMPLETE", "FAILED"];

export function BlogRiskCell({ risk, loading }: { risk?: BlogRiskAssessment | null; loading?: boolean }) {
  const { t } = useTranslation();
  if (loading && !risk) return <RiskBadge label={t("Đang tải")} compact />;
  const status = risk?.status ?? "UNSCORED";
  if (status === "COMPLETE") return <RiskBadge assessment={risk} showScore compact />;
  if (status === "UNSCORED") return <RiskBadge compact />;
  return <RiskBadge label={t("blog.risk.status." + status)} warning={status === "FAILED"} compact />;
}

export function BlogRiskLevelFilter() {
  const { t } = useTranslation();
  return (
    <BlogFilterSelect label={t("blog.risk.filterLevel")} name="riskLevel">
      <option value="">{t("Tất cả")}</option>
      {LEVELS.map((level) => <option key={level} value={level}>{t(`ai.risk.level.${level}`)}</option>)}
    </BlogFilterSelect>
  );
}

export function BlogRiskStatusFilter() {
  const { t } = useTranslation();
  return (
    <BlogFilterSelect label={t("blog.risk.filterStatus")} name="riskStatus">
      <option value="">{t("Tất cả")}</option>
      {STATUSES.map((status) => <option key={status} value={status}>{t(`blog.risk.status.${status}`)}</option>)}
    </BlogFilterSelect>
  );
}
