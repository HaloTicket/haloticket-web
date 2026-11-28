// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { FilterChip, FilterChipGroup } from "@/components/common/FilterChip";

afterEach(cleanup);

it("keeps zero counts actionable and switches the visible semantic mark on selection", () => {
  const onClick = vi.fn();
  const { rerender } = render(<FilterChip label="Bản nháp" count={0} semanticColor="draft" selected={false} onClick={onClick} />);
  const chip = screen.getByRole("button", { name: "Bản nháp 0" });
  expect(chip).toHaveAttribute("aria-pressed", "false");
  expect(chip.querySelector("[data-semantic-dot]")).toHaveAttribute("data-semantic-dot", "draft");
  fireEvent.click(chip);
  expect(onClick).toHaveBeenCalledOnce();

  rerender(<FilterChip label="Bản nháp" count={0} semanticColor="draft" selected onClick={onClick} />);
  expect(chip).toHaveAttribute("aria-pressed", "true");
  expect(chip.querySelector("[data-semantic-dot]")).toBeNull();
  expect(chip.querySelector("[data-filter-check]")).toBeInTheDocument();
});

it("keeps keyboard selection controlled and skips disabled options", () => {
  const onChange = vi.fn();
  render(<FilterChipGroup label="Theo trạng thái" value="all" selectOnArrow onChange={onChange} options={[
    { value: "all", label: "Tất cả" },
    { value: "pending", label: "Chờ duyệt", disabled: true },
    { value: "published", label: "Đã duyệt", semanticColor: "success" },
  ]} />);
  expect(screen.getByRole("group", { name: "Theo trạng thái" })).toBeInTheDocument();
  const all = screen.getByRole("button", { name: "Tất cả" });
  expect(all.querySelector("[data-semantic-dot]")).toBeNull();
  fireEvent.keyDown(all, { key: "ArrowRight" });
  expect(onChange).toHaveBeenCalledWith("published");
  expect(screen.getByRole("button", { name: "Đã duyệt" })).toHaveFocus();
  expect(all).toHaveAttribute("aria-pressed", "true");
});
