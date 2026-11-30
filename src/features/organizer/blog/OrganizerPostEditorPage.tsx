import React from "react";
import { useLocation, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PATHS } from "@/routes/paths";
import { BlogEditorWorkspace } from "@/components/blog/management/BlogEditorWorkspace";

/**
 * Trang tạo/chỉnh sửa bài viết cho cả Organizer Center và Event Management Portal.
 * Tự động chọn sẵn `eventId` và điều hướng quay lại đúng ngữ cảnh sau khi lưu/gửi duyệt.
 */
export const OrganizerPostEditorPage: React.FC = () => {
  const { t } = useTranslation();
  const { eventId, postId } = useParams<{ eventId?: string; postId?: string }>();
  const { search } = useLocation();
  const highlightedRevisionId = new URLSearchParams(search).get("revisionId")?.trim() || null;

  const backPath = eventId ? PATHS.EVENT_MANAGE_POSTS(eventId) : PATHS.ORGANIZER_POSTS;
  const backLabel = eventId ? t("Bài viết sự kiện") : t("Bài viết của tôi");

  return (
    <div className={eventId ? "" : "mx-auto max-w-7xl px-4 py-6 md:px-8"}>
      <BlogEditorWorkspace
        scope="organizer"
        postId={postId}
        preselectedEventId={eventId}
        highlightedRevisionId={highlightedRevisionId}
        backPath={backPath}
        backLabel={backLabel}
        buildEditPath={(createdId) =>
          eventId
            ? PATHS.EVENT_MANAGE_POST_EDIT(eventId, createdId)
            : PATHS.ORGANIZER_POST_EDIT(createdId)
        }
      />
    </div>
  );
};

export default OrganizerPostEditorPage;
