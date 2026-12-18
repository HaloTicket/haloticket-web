// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@/i18n";
import { OrganizerPicker } from "@/features/organizer/components/create-event/OrganizerPicker";

const base = { role: "OWNER", status: "ACTIVE", verificationStatus: "VERIFIED", permissions: ["ORGANIZER_EVENT_CREATE"], manageableEventCount: 2 };
const orgs = [{ ...base, id: "1", name: "Nhà hát" }, { ...base, id: "2", name: "Thái Dương" }];
afterEach(cleanup);

function setup() {
  const choose = vi.fn();
  render(<OrganizerPicker organizations={orgs} value="1" onSelect={choose} />);
  const input = screen.getByRole("combobox") as HTMLInputElement;
  fireEvent.focus(input);
  return { input, choose };
}

it("filters without accents and chooses the matching profile by keyboard", () => {
  const { input, choose } = setup();
  fireEvent.change(input, { target: { value: "THAI duong" } });
  expect(screen.queryByRole("option", { name: /Nhà hát/ })).toBeNull();
  expect(choose).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: "Enter" });
  expect(choose).toHaveBeenCalledWith(orgs[1]);
});

it("keeps the current organizer when a search is dismissed or unmatched", () => {
  const { input, choose } = setup();
  fireEvent.change(input, { target: { value: "xyz" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(screen.getByText(/Không tìm thấy Ban tổ chức/)).toBeTruthy();
  fireEvent.keyDown(input, { key: "Escape" });
  expect(input.value).toContain("Nhà hát");
  expect(choose).not.toHaveBeenCalled();
});

it("supports pointer selection and explicit new registration", () => {
  const { input, choose } = setup();
  fireEvent.click(screen.getByRole("option", { name: /Thái Dương/ }));
  expect(choose).toHaveBeenCalledWith(orgs[1]);
  fireEvent.focus(input);
  fireEvent.click(screen.getByRole("option", { name: /Đăng ký Ban tổ chức mới/ }));
  expect(choose).toHaveBeenLastCalledWith(null);
});

it("navigates with arrows and restores the choice after blur", () => {
  const { input, choose } = setup();
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(choose).toHaveBeenCalledWith(orgs[1]);
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "thai" } });
  fireEvent.blur(input);
  expect(input.value).toContain("Nhà hát");
  expect(choose).toHaveBeenCalledTimes(1);
});
