import React, { useMemo } from "react";
import { FiChevronLeft, FiChevronRight } from "react-icons/fi";
import { useTranslation } from "react-i18next";
import { CustomSelect } from "@/components/common/CustomSelect";

/** Props của thanh phân trang admin; chấp nhận nhiều tên prop khác nhau cho trang, tổng số mục và cỡ trang. */
export interface AdminPaginationProps {
  currentPage?: number;
  page?: number;
  totalPages?: number;
  totalItems?: number;
  total?: number;
  totalElements?: number;
  pageSize?: number;
  size?: number;
  loading?: boolean;
  itemLabel?: string;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
}

/** Tạo dãy số trang cần hiện, rút gọn bằng `"..."`: nếu tổng trang từ 7 trở xuống thì hiện hết, ngược lại hiện đầu, cuối và quanh trang hiện tại. */
function getPaginationItems(current: number, total: number): (number | string)[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 4) {
    return [1, 2, 3, 4, 5, "...", total];
  }
  if (current >= total - 3) {
    return [1, "...", total - 4, total - 3, total - 2, total - 1, total];
  }
  return [1, "...", current - 1, current, current + 1, "...", total];
}

/**
 * Thanh phân trang của bảng admin: dòng thông tin dải mục đang hiển thị, ô chọn số dòng mỗi trang và các nút trang.
 * Trang hiện tại được kẹp vào khoảng hợp lệ; không có mục nào thì không dựng gì (`null`).
 */
export const AdminPagination: React.FC<AdminPaginationProps> = ({
  currentPage,
  page,
  totalPages,
  totalItems,
  total,
  totalElements,
  pageSize,
  size: sizeProp,
  loading = false,
  itemLabel,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
}) => {
  const { t } = useTranslation();
  const currentSize = Math.max(1, pageSize ?? sizeProp ?? 10);
  const itemCount = Math.max(0, totalItems ?? total ?? totalElements ?? 0);
  const pageCount = Math.max(1, totalPages ?? Math.ceil(itemCount / currentSize));
  const activePage = Math.min(Math.max(1, currentPage ?? page ?? 1), pageCount);

  const paginationItems = useMemo(
    () => getPaginationItems(activePage, pageCount),
    [activePage, pageCount]
  );

  if (itemCount === 0) return null;

  const startItem = (activePage - 1) * currentSize + 1;
  const endItem = Math.min(activePage * currentSize, itemCount);

  /** Báo cho cha biết số dòng mỗi trang mới. */
  const handleSizeChange = (newSize: number) => {
    onPageSizeChange?.(newSize);
  };

  return (
    <div className={`border-t app-border flex items-center justify-between text-xs select-none app-bg-card ${onPageSizeChange ? "flex-col gap-4 p-4 sm:flex-row" : "flex-wrap gap-2 px-3 py-3"}`}>
      {/* Thông tin dải mục đang hiển thị */}
      <div className="app-text-muted font-medium">
        {t("paginationShowing", { defaultValue: "Hiển thị" })}{" "}
        <span className="font-bold app-text-main">{startItem}-{endItem}</span>
        {" "}{t("trên tổng số")}{" "}
        <span className="font-bold app-text-main">{itemCount}</span> {itemLabel || t("mục")}
      </div>

      {/* Cụm điều khiển trang */}
      <div className="flex flex-wrap items-center gap-4">
        {/* Chọn số dòng mỗi trang */}
        {onPageSizeChange && <div className="flex items-center gap-2">
          <span className="app-text-muted">{t("Số dòng:")}</span>
          <div className="w-16">
            <CustomSelect
              value={String(currentSize)}
              onChange={(val) => handleSizeChange(Number(val))}
              options={pageSizeOptions.map(opt => ({ value: String(opt), label: String(opt) }))}
            />
          </div>
        </div>}

        {/* Điều hướng theo số trang */}
        <nav aria-label={t("Phân trang")} className={`flex items-center ${onPageSizeChange ? "gap-1.5 sm:gap-2" : "flex-wrap gap-1"}`}>
          {/* Chỉ báo cho trình đọc màn hình và kiểm thử */}
          <span className="sr-only">{activePage} / {pageCount}</span>

          {/* Nút trang trước */}
          <button
            type="button"
            disabled={activePage <= 1 || loading}
            onClick={() => onPageChange(Math.max(activePage - 1, 1))}
            aria-label={t("Trang trước")}
            title={t("Trang trước")}
            className="h-9 w-9 sm:h-8 sm:w-8 inline-flex items-center justify-center rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <FiChevronLeft className="w-4 h-4 stroke-[2.5]" />
          </button>

          {/* Các nút số trang */}
          {paginationItems.map((item, idx) => {
            if (item === "...") {
              return (
                <span
                  key={`ellipsis-${idx}`}
                  className="h-9 w-9 sm:h-8 sm:w-8 inline-flex items-center justify-center text-slate-400 font-semibold select-none"
                >
                  …
                </span>
              );
            }
            const pageNum = item as number;
            const isActive = pageNum === activePage;
            return (
              <button
                key={pageNum}
                type="button"
                aria-current={isActive ? "page" : undefined}
                aria-label={t("Trang {{page}}", { page: pageNum })}
                disabled={loading}
                onClick={() => onPageChange(pageNum)}
                className={`h-9 w-9 sm:h-8 sm:w-8 inline-flex items-center justify-center rounded-md text-xs font-semibold cursor-pointer transition-all ${
                  isActive
                    ? "bg-blue-600 text-white shadow-xs"
                    : "app-text-main hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {pageNum}
              </button>
            );
          })}

          {/* Nút trang tiếp */}
          <button
            type="button"
            disabled={activePage >= pageCount || loading}
            onClick={() => onPageChange(Math.min(activePage + 1, pageCount))}
            aria-label={t("Trang tiếp")}
            title={t("Trang tiếp")}
            className="h-9 w-9 sm:h-8 sm:w-8 inline-flex items-center justify-center rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <FiChevronRight className="w-4 h-4 stroke-[2.5]" />
          </button>
        </nav>
      </div>
    </div>
  );
};

export default AdminPagination;
