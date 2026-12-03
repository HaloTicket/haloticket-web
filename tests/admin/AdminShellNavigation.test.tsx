// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Link, MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminSidebar } from "@/features/admin/components/AdminSidebar";
import { AdminGlobalSearch } from "@/features/admin/components/AdminGlobalSearch";
import { adminAccountGroups, adminSearchPages, resolveAdminNavigation } from "@/features/admin/components/adminNavigation";
import { PATHS } from "@/routes/paths";

vi.mock("@/features/admin/components/adminSearch", async (original) => ({
  ...await original<typeof import("@/features/admin/components/adminSearch")>(),
  searchAdminRecords: vi.fn(async () => ({
    incomplete: false,
    results: [{ group: "orders", title: "DEMO-314", path: "/admin/events/reports?tab=orders&q=DEMO-314" }],
  })),
}));

const label = (_vi: string, english: string) => english;
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("admin layout navigation", () => {
  it.each([
    ["/admin/events/reports/ticketed-event", "reports", PATHS.ADMIN_EVENT_REPORTS],
    ["/admin/events-approval/demo", "events", PATHS.ADMIN_EVENTS_APPROVAL],
    ["/admin/venues/12/seatmap", "events", PATHS.ADMIN_VENUES_MANAGEMENT],
    ["/admin/settings/privacy", "system", PATHS.ADMIN_SETTINGS],
    ["/admin/users-permissions", "system", PATHS.ADMIN_USERS_PERMISSIONS],
    ["/admin/blog/posts/demo/edit", "content", PATHS.ADMIN_BLOG],
    ["/admin/identity-verification", "users", PATHS.ADMIN_IDENTITY_VERIFICATION],
  ])("resolves %s to the intended group and page", (path, group, item) => {
    expect(resolveAdminNavigation(path)).toMatchObject({ group: { id: group }, item: { path: item } });
  });

  it("opens other groups independently and keeps the report selected across query-only navigation", () => {
    render(<MemoryRouter initialEntries={["/admin/events/reports?tab=checkin"]}>
      <AdminSidebar mobileOpen={false} collapsed={false} label={label} counts={{}} connection="unknown" onMobileClose={() => {}} onToggleCollapse={() => {}} />
      <Link to="/admin/events/reports?tab=orders">Change report tab</Link>
    </MemoryRouter>);
    const reports = screen.getByRole("button", { name: "Reports & analytics" });
    const events = screen.getByRole("button", { name: "Events & tickets" });
    expect(reports.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(events);
    expect(events.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(screen.getByRole("link", { name: "Change report tab" }));
    expect(events.getAttribute("aria-expanded")).toBe("true");
    expect(reports.getAttribute("aria-expanded")).toBe("true");
    const selected = screen.getByRole("link", { name: "Reports & statistics" });
    expect(selected.getAttribute("aria-current")).toBe("page");
    expect(selected.querySelector("svg")).toBeNull();
  });

  it("keeps the three shortcuts out of the sidebar while retaining search and account access", () => {
    const onToggleCollapse = vi.fn();
    render(<MemoryRouter initialEntries={["/admin/dashboard"]}>
      <AdminSidebar mobileOpen={false} collapsed={false} label={label} counts={{}} connection="online"
        onMobileClose={() => {}} onToggleCollapse={onToggleCollapse} />
    </MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Users & organizers" }));
    fireEvent.click(screen.getByRole("button", { name: "System administration" }));
    const sidebar = within(screen.getByRole("navigation", { name: "Admin sections" }));
    for (const name of ["eKYC approval", "Permissions management", "System configuration"]) {
      expect(sidebar.queryByRole("link", { name })).toBeNull();
      expect(adminSearchPages.some(({ item }) => item.english === name)).toBe(true);
    }
    expect(adminAccountGroups.flatMap(({ items }) => items).map(({ path }) => path))
      .toEqual(expect.arrayContaining([PATHS.ADMIN_USERS_PERMISSIONS, PATHS.ADMIN_CATEGORIES_CONFIG]));
    const toggle = screen.getByRole("button", { name: "Collapse sidebar" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(toggle);
    expect(onToggleCollapse).toHaveBeenCalledOnce();
  });

  it("opens from Ctrl+K and navigates to the selected record on Enter", async () => {
    function Route() {
      const location = useLocation();
      return <output>{location.pathname}{location.search}</output>;
    }
    const { container } = render(<MemoryRouter initialEntries={["/admin/dashboard"]}><AdminGlobalSearch label={label} /><Route /></MemoryRouter>);
    const palette = container.querySelector("dialog")!;
    palette.showModal = () => { palette.open = true; };
    palette.close = () => { palette.open = false; };
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    expect(screen.getByRole("dialog")).toBe(palette);
    const input = within(palette).getByRole("combobox");
    fireEvent.change(input, { target: { value: "DEMO-314" } });
    await within(palette).findByRole("option", { name: "DEMO-314" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByText("/admin/events/reports?tab=orders&q=DEMO-314")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
