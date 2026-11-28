import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";

/** Kiểm tra mốc thời gian ISO có nằm trong khoảng [fromDate, toDate] theo ngày địa phương (YYYY-MM-DD) hay không. */
export function matchesDateRange(
  isoDate: string | null | undefined,
  fromDate: string,
  toDate: string,
): boolean {
  if (!fromDate && !toDate) return true;
  if (!isoDate) return false;
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return false;
  const localDay = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;
  if (fromDate && localDay < fromDate) return false;
  if (toDate && localDay > toDate) return false;
  return true;
}

/** Hook hỗ trợ kéo mở rộng / thu hẹp độ rộng từng cột trên header bảng Admin Blog. */
export function useResizableColumns(columnCount: number, minWidths: readonly number[] = []) {
  const tableRef = useRef<HTMLTableElement>(null);
  const [widths, setWidths] = useState<number[] | null>(null);
  const [resizingIndex, setResizingIndex] = useState<number | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  const measureCurrentWidths = useCallback((): number[] => {
    const cells = tableRef.current?.querySelectorAll<HTMLTableCellElement>("thead th");
    return Array.from({ length: columnCount }, (_, i) => {
      const min = minWidths[i] ?? 56;
      const measured = cells?.[i]?.getBoundingClientRect().width ?? 0;
      return Math.max(min, Math.round(measured || min));
    });
  }, [columnCount, minWidths]);

  const startResize = useCallback(
    (index: number, event: ReactPointerEvent<HTMLSpanElement>) => {
      event.preventDefault();
      event.stopPropagation();
      cleanupRef.current?.();

      const base = widths && widths.length === columnCount ? widths : measureCurrentWidths();
      const startX = event.clientX;
      const startWidth = base[index] ?? minWidths[index] ?? 80;
      const min = minWidths[index] ?? 56;
      setWidths(base);
      setResizingIndex(index);

      const handleMove = (moveEvent: PointerEvent) => {
        const nextWidth = Math.min(640, Math.max(min, Math.round(startWidth + (moveEvent.clientX - startX))));
        setWidths((prev) => {
          const source = prev && prev.length === columnCount ? prev : base;
          const updated = [...source];
          updated[index] = nextWidth;
          return updated;
        });
      };

      const stop = () => {
        window.removeEventListener("pointermove", handleMove);
        window.removeEventListener("pointerup", stop);
        window.removeEventListener("pointercancel", stop);
        cleanupRef.current = null;
        setResizingIndex(null);
      };

      window.addEventListener("pointermove", handleMove);
      window.addEventListener("pointerup", stop);
      window.addEventListener("pointercancel", stop);
      cleanupRef.current = stop;
    },
    [columnCount, measureCurrentWidths, minWidths, widths],
  );

  const adjustWidth = useCallback(
    (index: number, delta: number) => {
      const min = minWidths[index] ?? 56;
      setWidths((prev) => {
        const base = prev && prev.length === columnCount ? prev : measureCurrentWidths();
        const updated = [...base];
        updated[index] = Math.min(640, Math.max(min, (updated[index] ?? min) + delta));
        return updated;
      });
    },
    [columnCount, measureCurrentWidths, minWidths],
  );

  const resetWidths = useCallback(() => {
    cleanupRef.current?.();
    setWidths(null);
    setResizingIndex(null);
  }, []);

  const activeWidths = widths && widths.length === columnCount ? widths : null;
  const totalWidth = activeWidths ? activeWidths.reduce((sum, w) => sum + w, 0) : null;
  const tableClassName = activeWidths ? "admin-blog-table-resizable" : "";
  const tableStyle: CSSProperties | undefined = totalWidth
    ? { width: `${totalWidth}px`, minWidth: "100%" }
    : undefined;

  const resizeHandleProps = useCallback(
    (index: number, label: string) => ({
      label,
      resizing: resizingIndex === index,
      onPointerDown: (e: ReactPointerEvent<HTMLSpanElement>) => startResize(index, e),
      onDoubleClick: resetWidths,
      onAdjust: (delta: number) => adjustWidth(index, delta),
    }),
    [adjustWidth, resetWidths, resizingIndex, startResize],
  );

  return {
    tableRef,
    widths: activeWidths,
    tableClassName,
    tableStyle,
    resizeHandleProps,
    resetWidths,
  };
}
