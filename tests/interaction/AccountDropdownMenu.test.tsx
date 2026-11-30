// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { setLanguage } from "@/i18n";
import { AccountAvatar, AccountDropdownMenu, AccountGreetingLabel } from "@/components/common/AccountDropdownMenu";
import { PATHS } from "@/routes/paths";

afterEach(async () => {
  cleanup();
  await setLanguage("vi");
});

describe("AccountDropdownMenu", () => {
  it("excludes membership card and includes My reviews and My Organizations link", () => {
    render(
      <MemoryRouter>
        <AccountDropdownMenu isOpen onClose={vi.fn()} onLogout={vi.fn()} showAdminDashboard />
      </MemoryRouter>
    );

    expect(screen.queryByText("Thẻ thành viên")).toBeNull();
    expect(screen.getByText("Đánh giá của tôi").closest("a")?.getAttribute("href")).toBe(PATHS.MY_REVIEWS);
    expect(screen.getByText("Doanh thu & Đối soát").closest("a")?.getAttribute("href")).toBe(PATHS.REPORTS);
    expect(screen.getByText("Hồ sơ Ban tổ chức").closest("a")?.getAttribute("href")).toBe(PATHS.ORGANIZER_ORGANIZATIONS);
    expect(screen.getByText("Trang Quản trị Admin").closest("a")?.getAttribute("href")).toBe(PATHS.ADMIN_DASHBOARD);
  });

  it("renders user avatar image when available and falls back to initial otherwise", () => {
    const { rerender, container } = render(
      <AccountAvatar avatarUrl="https://cdn.example.com/avatar.png" initial="T" />
    );
    expect(container.querySelector("img")?.getAttribute("src")).toBe("https://cdn.example.com/avatar.png");

    rerender(<AccountAvatar avatarUrl={null} initial="T" />);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("T")).toBeTruthy();
  });

  it("translates menu labels to English", async () => {
    await setLanguage("en");
    render(
      <MemoryRouter>
        <AccountDropdownMenu isOpen onClose={vi.fn()} onLogout={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.queryByText("Membership card")).toBeNull();
    expect(screen.getByText("My reviews")).toBeTruthy();
    expect(screen.getByText("Revenue & Settlement")).toBeTruthy();
  });

  it("formats short greeting from full name in Vietnamese and English", async () => {
    const { rerender } = render(<AccountGreetingLabel fullName="TRẦN CÔNG MINH" />);
    expect(screen.getByText("Chào Minh")).toBeTruthy();

    rerender(<AccountGreetingLabel fullName="Trần Công Minh" />);
    expect(screen.getByText("Chào Minh")).toBeTruthy();

    rerender(<AccountGreetingLabel fullName="" />);
    expect(screen.getByText("Tài khoản")).toBeTruthy();

    await setLanguage("en");
    rerender(<AccountGreetingLabel fullName="TRẦN CÔNG MINH" />);
    expect(screen.getByText("Hi, Minh")).toBeTruthy();
  });
});
