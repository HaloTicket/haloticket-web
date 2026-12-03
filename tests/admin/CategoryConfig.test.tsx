// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import CategoryConfig from "@/features/admin/CategoryConfig";
import { setLanguage } from "@/i18n";
import { adminConfigApi } from "@/services/adminConfigApi";
import { writeAdminExcel } from "@/utils/adminExcel";
import type { Category } from "@/types/adminConfig";

vi.mock("@/services/adminConfigApi", () => ({
  adminConfigApi: { getCategories: vi.fn(), addCategory: vi.fn(), updateCategory: vi.fn(), reorderCategories: vi.fn() },
}));
vi.mock("@/services/mediaApi", () => ({ mediaApi: { uploadImage: vi.fn() } }));
vi.mock("@/utils/adminExcel", () => ({ writeAdminExcel: vi.fn() }));

const categories = (size: number) => Array.from({ length: size }, (_, index) => ({
  id: `cat-${index + 1}`, name: `Danh mục ${index + 1}`, slug: `danh-muc-${index + 1}`,
  active: index !== 1, status: index === 1 ? "INACTIVE" : "ACTIVE",
  eventCount: index, imageUrl: "", sortOrder: index,
}));

const rowFor = (text: string) => screen.getAllByRole("row").find(row =>
  within(row).queryByText(text, { exact: true }))!;
const apiResponse = <T,>(body: T) => body as unknown as Awaited<ReturnType<typeof adminConfigApi.getCategories>>;

beforeEach(async () => { await setLanguage("vi"); });
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it("uses the shared table, paginates continuing STT, and exports every filtered result", async () => {
  const records = categories(12);
  const missing = { ...records[1], eventCount: undefined };
  vi.mocked(adminConfigApi.getCategories).mockResolvedValue(apiResponse([records[0], missing, ...records.slice(2)]));
  render(<CategoryConfig />);
  expect(await screen.findByRole("heading", { name: "Danh sách danh mục (12)" })).toBeVisible();
  expect(within(rowFor("Danh mục 1")).getByRole("cell", { name: "0" })).toBeVisible();
  expect(within(rowFor("Danh mục 2")).getByRole("cell", { name: "—" })).toBeVisible();
  expect(screen.getByRole("separator", { name: /Đường dẫn/ })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));
  expect(within(rowFor("Danh mục 11")).getAllByRole("cell")[0]).toHaveTextContent("11");
  fireEvent.click(screen.getByRole("button", { name: "Xuất Excel" }));
  await waitFor(() => expect(writeAdminExcel).toHaveBeenCalledTimes(1));
  expect(vi.mocked(writeAdminExcel).mock.calls[0][0]).toHaveLength(13);
  fireEvent.click(screen.getByRole("button", { name: "Đã ẩn 1" }));
  expect(rowFor("Danh mục 2")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Xuất Excel" }));
  await waitFor(() => expect(writeAdminExcel).toHaveBeenCalledTimes(2));
  expect(vi.mocked(writeAdminExcel).mock.calls[1][0]).toHaveLength(2);
  expect(vi.mocked(writeAdminExcel).mock.calls[1][0][1]).toEqual(["Danh mục 2", "danh-muc-2", "", "Đã ẩn", 1]);
  expect(screen.queryByRole("button", { name: /Sắp xếp Danh mục/ })).not.toBeInTheDocument();
});

it("keeps the old order on failure and saves the full order after a keyboard move", async () => {
  const records = categories(3);
  vi.mocked(adminConfigApi.getCategories).mockResolvedValue(apiResponse(records));
  vi.mocked(adminConfigApi.reorderCategories).mockRejectedValueOnce(new Error("Unavailable"))
    .mockResolvedValueOnce(apiResponse([{ ...records[1], sortOrder: 0 }, { ...records[0], sortOrder: 1 }, records[2]]));
  render(<CategoryConfig />);
  const handle = await screen.findByRole("button", { name: "Sắp xếp Danh mục 1" });
  const table = screen.getByRole("table");
  fireEvent.keyDown(handle, { key: "ArrowDown" });
  expect(within(table).getAllByRole("row")[1]).toHaveTextContent("Danh mục 2");
  fireEvent.click(screen.getByRole("button", { name: "Lưu thứ tự" }));
  await waitFor(() => expect(within(table).getAllByRole("row")[1]).toHaveTextContent("Danh mục 1"));

  fireEvent.keyDown(screen.getByRole("button", { name: "Sắp xếp Danh mục 1" }), { key: "ArrowDown" });
  fireEvent.click(screen.getByRole("button", { name: "Lưu thứ tự" }));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Lưu thứ tự" })).not.toBeInTheDocument());
  expect(adminConfigApi.reorderCategories).toHaveBeenLastCalledWith(["cat-2", "cat-1", "cat-3"]);
  expect(within(table).getAllByRole("row")[1]).toHaveTextContent("Danh mục 2");
});

it("confirms hiding a category, prevents a second write, and updates counts on success", async () => {
  vi.mocked(adminConfigApi.getCategories).mockResolvedValue(apiResponse(categories(3)));
  let complete: (() => void) | undefined;
  vi.mocked(adminConfigApi.updateCategory).mockReturnValue(new Promise(resolve => {
    complete = () => resolve(apiResponse({ ...categories(3)[0], active: false, status: "INACTIVE" }) as unknown as Awaited<ReturnType<typeof adminConfigApi.updateCategory>>);
  }));
  render(<CategoryConfig />);
  const toggle = await screen.findByRole("switch", { name: "Hiển thị: Danh mục 1" });
  expect(toggle).toHaveAttribute("aria-checked", "true");
  fireEvent.click(toggle);
  const confirm = screen.getByRole("alertdialog", { name: "Ẩn danh mục" });
  expect(adminConfigApi.updateCategory).not.toHaveBeenCalled();
  fireEvent.click(within(confirm).getByRole("button", { name: "Ẩn danh mục" }));
  expect(toggle).toBeDisabled();
  expect(adminConfigApi.updateCategory).toHaveBeenCalledWith("cat-1", { status: "INACTIVE", active: false });
  complete?.();
  expect(await screen.findByRole("button", { name: "Đã ẩn 2" })).toBeVisible();
  expect(toggle).toHaveAttribute("aria-checked", "false");
});

it("keeps slug validation in the modal and updates the list after creating a category", async () => {
  const records = categories(3) as Category[];
  vi.mocked(adminConfigApi.getCategories).mockResolvedValue(apiResponse(records));
  vi.mocked(adminConfigApi.addCategory).mockImplementation(async payload => ({
    ...payload, id: "new-category", sortOrder: 3,
  }) as unknown as Awaited<ReturnType<typeof adminConfigApi.addCategory>>);
  render(<CategoryConfig />);
  await screen.findByRole("heading", { name: "Danh sách danh mục (3)" });
  fireEvent.click(screen.getByRole("button", { name: "Thêm danh mục" }));
  const modal = screen.getByRole("dialog", { name: "Thêm danh mục mới" });
  fireEvent.click(within(modal).getByRole("button", { name: "Lưu" }));
  expect(within(modal).getByRole("alert")).toBeVisible();
  fireEvent.change(within(modal).getByRole("textbox", { name: "Tên danh mục" }), { target: { value: "Nhạc kịch" } });
  expect(within(modal).getByRole("textbox", { name: "Đường dẫn (Slug)" })).toHaveValue("nhac-kich");
  fireEvent.click(within(modal).getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Nhạc kịch")).toBeVisible();
  expect(adminConfigApi.addCategory).toHaveBeenCalledWith(expect.objectContaining({ name: "Nhạc kịch", slug: "nhac-kich" }));
});

it("retains the filter on refresh and keeps hidden categories hidden when an edit is saved", async () => {
  const records = categories(3);
  records[1].active = true; // Older records may have a conflicting status and flag.
  vi.mocked(adminConfigApi.getCategories).mockResolvedValue(apiResponse(records));
  vi.mocked(adminConfigApi.updateCategory).mockRejectedValueOnce(new Error("Unavailable"))
    .mockImplementation(async (_id, payload) => ({
      ...records[1], ...payload,
    }) as unknown as Awaited<ReturnType<typeof adminConfigApi.updateCategory>>);
  render(<CategoryConfig />);
  fireEvent.click(await screen.findByRole("button", { name: "Đã ẩn 1" }));
  const search = screen.getByRole("searchbox");
  fireEvent.change(search, { target: { value: "danh-muc-2" } });
  fireEvent.keyDown(search, { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: "Làm mới" }));
  await screen.findByRole("button", { name: "Chỉnh sửa danh mục: Danh mục 2" });
  expect(adminConfigApi.getCategories).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("searchbox")).toHaveValue("danh-muc-2");
  expect(screen.getByRole("button", { name: "Đã ẩn 1" })).toHaveAttribute("aria-pressed", "true");

  const toggle = screen.getByRole("switch", { name: "Hiển thị: Danh mục 2" });
  fireEvent.click(toggle);
  await waitFor(() => expect(toggle).toBeEnabled());
  expect(toggle).toHaveAttribute("aria-checked", "false");
  fireEvent.click(screen.getByRole("button", { name: "Chỉnh sửa danh mục: Danh mục 2" }));
  const modal = screen.getByRole("dialog", { name: "Sửa danh mục" });
  expect(within(modal).getByRole("checkbox")).not.toBeChecked();
  fireEvent.change(within(modal).getByRole("textbox", { name: "Tên danh mục" }), { target: { value: "Danh mục mới" } });
  fireEvent.click(within(modal).getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Danh mục mới")).toBeVisible();
  expect(adminConfigApi.updateCategory).toHaveBeenLastCalledWith("cat-2", expect.objectContaining({
    name: "Danh mục mới", slug: "danh-muc-2", active: false, status: "INACTIVE",
  }));
});
