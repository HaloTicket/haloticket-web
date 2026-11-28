import React from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PATHS } from "@/routes/paths";
import { BlogEditorWorkspace } from "@/components/blog/management/BlogEditorWorkspace";

/** Trang tạo và chỉnh sửa bài viết chính thức của HaloTicket phía Admin. */
export const AdminBlogPostEditorPage: React.FC = () => {
  const { t } = useTranslation();
  const { postId } = useParams<{ postId?: string }>();

  return (
    <BlogEditorWorkspace
      scope="admin"
      postId={postId}
      backPath={PATHS.ADMIN_BLOG_POSTS}
      backLabel={t("Quản lý bài viết")}
      buildEditPath={(createdId) => PATHS.ADMIN_BLOG_POST_EDIT(createdId)}
    />
  );
};

export default AdminBlogPostEditorPage;
