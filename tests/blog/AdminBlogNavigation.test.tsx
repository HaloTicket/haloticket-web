/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { AdminBlogLayout } from "@/features/admin/blog/AdminBlogLayout";
import { adminNavGroups, resolveAdminNavigation } from "@/features/admin/components/AdminSidebar";
import { setLanguage } from "@/i18n";
import { PATHS } from "@/routes/paths";

vi.mock("@/services/blogManagementApi", () => ({
  blogManagementApi: { adminGetStats: vi.fn().mockResolvedValue({ pendingReview: 3 }) },
}));

afterEach(cleanup);

it("groups all Blog routes under one Content Management menu item", () => {
  const items = adminNavGroups.flatMap(({ items }) => items);
  expect(items.filter(({ path }) => path.startsWith(PATHS.ADMIN_BLOG))).toHaveLength(1);
  for (const path of [
    PATHS.ADMIN_BLOG_POSTS,
    PATHS.ADMIN_BLOG_POST_EDIT("post"),
    PATHS.ADMIN_BLOG_MODERATION,
    PATHS.ADMIN_BLOG_MODERATION_DETAIL("revision"),
    PATHS.ADMIN_BLOG_TAXONOMY,
  ]) {
    const match = resolveAdminNavigation(path);
    expect(match?.group.id).toBe("content");
    expect(match?.item.label).toBe("Quản lý bài viết");
  }
});

it("switches list, moderation and taxonomy tabs using their existing URLs", async () => {
  await setLanguage("vi");
  const router = createMemoryRouter([
    {
      element: <AdminBlogLayout />,
      children: [
        { path: PATHS.ADMIN_BLOG_POSTS, element: <p>Posts panel</p> },
        { path: PATHS.ADMIN_BLOG_MODERATION, element: <p>Moderation panel</p> },
        { path: PATHS.ADMIN_BLOG_TAXONOMY, element: <p>Taxonomy panel</p> },
      ],
    },
  ], { initialEntries: [PATHS.ADMIN_BLOG_TAXONOMY] });

  render(<RouterProvider router={router} />);
  expect(screen.getByRole("heading", { name: "Danh mục & Thẻ" })).toBeTruthy();
  const tabs = within(screen.getByRole("navigation"));
  const taxonomy = tabs.getByRole("link", { name: "Danh mục & Thẻ" });
  expect(taxonomy.getAttribute("aria-current")).toBe("page");

  const moderation = tabs.getByRole("link", { name: /Chờ kiểm duyệt/ });
  expect(await within(moderation).findByText("3")).toBeTruthy();
  fireEvent.click(moderation);
  expect(await screen.findByText("Moderation panel")).toBeTruthy();
  expect(router.state.location.pathname).toBe(PATHS.ADMIN_BLOG_MODERATION);
  expect(screen.queryByRole("link", { name: "Thêm bài viết" })).toBeNull();

  fireEvent.click(tabs.getByRole("link", { name: "Bài viết" }));
  expect(await screen.findByText("Posts panel")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Thêm bài viết" }).getAttribute("href")).toBe(PATHS.ADMIN_BLOG_POST_NEW);
});
