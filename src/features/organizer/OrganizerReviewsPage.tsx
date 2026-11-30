import { useTranslation } from "react-i18next";
import React from "react";
import { OrganizerReviewsWorkspace } from "./interaction/OrganizerReviewsWorkspace";

export const OrganizerReviewsPage: React.FC = () => {
  const { t } = useTranslation();
  return (
    <div className="min-w-0 space-y-5 px-4 py-5 md:px-8 md:py-6">
      <p className="text-sm app-text-muted">
        {t("Theo dõi và phản hồi đánh giá cho các sự kiện bạn quản lý.")}
      </p>

      <OrganizerReviewsWorkspace />
    </div>
  );
};

export default OrganizerReviewsPage;
