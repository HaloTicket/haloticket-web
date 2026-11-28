import React from "react";
import { useOutletContext, useParams } from "react-router-dom";
import type { EventManageContext } from "@/features/organizer/event-manage/eventManageRoles";
import { OrganizerPostsPage } from "./OrganizerPostsPage";

/** Trang "Marketing → Bài viết" trong Event Management Portal: dùng chung dữ liệu và giao diện với Bài viết của tôi, lọc theo eventId. */
export const EventManagePostsPage: React.FC = () => {
  const { eventId = "" } = useParams<{ eventId: string }>();
  const context = useOutletContext<Partial<EventManageContext> | null>() ?? {};
  const eventTitle =
    typeof context.eventData?.title === "string" ? context.eventData.title : undefined;

  return <OrganizerPostsPage scopedEventId={eventId} scopedEventTitle={eventTitle} />;
};

export default EventManagePostsPage;
