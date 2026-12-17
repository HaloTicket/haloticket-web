// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import "@/i18n";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { BankSelect } from "@/components/common/BankSelect";

afterEach(cleanup);

it("hiện bảy logo, tìm theo BIN và chọn bằng bàn phím", async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<BankSelect value="ACB" onChange={change} />);
  const trigger = screen.getByRole("button", { name: "Ngân hàng" });
  await user.click(trigger);
  const input = screen.getByRole("combobox");
  const items = screen.getAllByRole("option");
  expect(items).toHaveLength(7);
  for (const item of items) expect(item.querySelector("img")).toHaveAttribute("src", expect.stringContaining(".png"));
  await user.type(input, "970436");
  expect(screen.getAllByRole("option")).toHaveLength(1);
  await user.keyboard("{Enter}");
  expect(change).toHaveBeenCalledWith("Vietcombank");
  await user.click(trigger);
  await user.type(screen.getByRole("combobox"), "tcb");
  expect(screen.getByRole("option")).toHaveTextContent("Techcombank");
  await user.keyboard("{Escape}");
  expect(change).toHaveBeenCalledTimes(1);
  expect(trigger).toHaveTextContent("ACB");
  expect(trigger).toHaveFocus();
});

it("giữ tên ngân hàng cũ và trạng thái khóa", () => {
  render(<BankSelect value="TPBank" onChange={vi.fn()} disabled />);
  expect(screen.getByRole("button", { name: "Ngân hàng" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Ngân hàng" })).toHaveTextContent("TPBank");
});
