import { useTranslation } from "react-i18next";
import { BlogFilterSelect } from "@/components/blog/management/BlogManagementTable";
import type { InteractionRiskFilter } from "@/types/interaction";

export function InteractionRiskSelect() {
  const { t } = useTranslation();

  return (
    <BlogFilterSelect label={t("Rủi ro")} name="risk">
      <option value="ALL">{t("Tất cả")}</option>
      <option value="LOW">{t("ai.risk.level.LOW")}</option>
      <option value="MEDIUM">{t("ai.risk.level.MEDIUM")}</option>
      <option value="HIGH">{t("ai.risk.level.HIGH")}</option>
      <option value="UNSCORED">{t("ai.risk.unscored")}</option>
      <option value="INCOMPLETE">{t("Chưa đủ lớp")}</option>
    </BlogFilterSelect>
  );
}

export type RiskFilterSelection = "ALL" | InteractionRiskFilter;
