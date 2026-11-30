import React from "react";
import { OrganizerReputationCard } from "@/components/interaction";
import type { EventDetailData } from "@/types";

/** Props của phần ban tổ chức: thông tin ban tổ chức và sự kiện (dự phòng lấy tác giả). */
interface EventOrganizerProps {
  organizer?: EventDetailData["organizer"] | null;
  event?: EventDetailData | null;
}

/** Phần ban tổ chức kèm uy tín tổng hợp từ các sự kiện đã tổ chức và liên kết hồ sơ Ban tổ chức. */
export const EventOrganizer: React.FC<EventOrganizerProps> = ({ organizer, event }) => {
  const organizerIdOrSlug = organizer?.slug || organizer?.id || event?.primaryOrganizerId;
  return (
    <OrganizerReputationCard
      organizerIdOrSlug={organizerIdOrSlug}
      fallbackOrganizer={organizer}
      fallbackAuthor={event?.author}
    />
  );
};

export default EventOrganizer;
