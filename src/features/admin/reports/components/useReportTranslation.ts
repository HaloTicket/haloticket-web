import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { reportStatusText, reportText } from "@/utils/reportTranslations";

export function useReportTranslation() {
  const { t: rawT, i18n } = useTranslation();
  const isEn = Boolean(i18n.resolvedLanguage?.startsWith("en"));
  const locale = isEn ? "en-US" : "vi-VN";
  const lang: "vi" | "en" = isEn ? "en" : "vi";

  const t = useCallback(
    (value: string, options?: Record<string, unknown>) => rawT(reportText(value, lang), options),
    [rawT, lang],
  );

  const statusText = useCallback((value: string) => reportStatusText(value, lang), [lang]);

  return { t, locale, lang, statusText };
}
