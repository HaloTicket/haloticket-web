import { useTranslation } from "react-i18next";
import React from "react";
import { useOutletContext, useParams } from "react-router-dom";
import type { EventManageContext } from "./eventManageRoles";
import { OrganizerReviewsWorkspace } from "../interaction/OrganizerReviewsWorkspace";

export const EventManageReviewsPage: React.FC = () => {
  const { t } = useTranslation();
  const { eventId } = useParams<{ eventId: string }>();
  const context = useOutletContext<EventManageContext | null>();
  const eventTitle =
    typeof context?.eventData?.title === "string" ? context.eventData.title : undefined;

  if (!eventId) return null;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-extrabold tracking-tight app-text-main">
          {t("Đánh giá & phản hồi sự kiện")}
        </h1>
        <p className="text-sm app-text-muted">
          {t("Phản hồi chính thức đánh giá từ người tham dự đã xác thực check-in của sự kiện này.")}
        </p>
      </div>

      <OrganizerReviewsWorkspace
        lockedEventId={eventId}
        lockedEventTitle={eventTitle}
      />
    </div>
  );
};

export default EventManageReviewsPage;
