import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";

function measureHeaderWidth(cell: HTMLTableCellElement) {
  const label = cell.ownerDocument.createRange();
  label.selectNodeContents(cell);
  const handle = cell.querySelector(":scope > [data-resize-col]");
  if (handle) label.setEndBefore(handle);

  const contentWidth = label.getBoundingClientRect?.().width ?? 0;
  const style = getComputedStyle(cell);
  const minWidth = Math.max(parseFloat(style.minWidth) || 0, parseFloat(style.minInlineSize) || 0);
  const headerWidth = contentWidth + (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
  return Math.ceil(Math.max(headerWidth, minWidth));
}

function resizeColumn(source: number[], minimums: number[], index: number, delta: number) {
  const width = Math.max(minimums[index], source[index] + delta);
  const next = [...source];
  next[index] = width;
  const neighbor = index + 1;
  if (neighbor < source.length) {
    // Bảng rộng thêm khi cột bên phải đã co hết mức.
    next[neighbor] = Math.max(minimums[neighbor], source[neighbor] - (width - source[index]));
  }
  return next;
}

/** Hook hỗ trợ kéo mở rộng / thu hẹp độ rộng từng cột trong bảng quản lý. */
export function useResizableColumns(
  columnCount: number,
  minWidths: readonly number[] = [],
  options?: {
    initialWidths?: number[] | null;
    onWidthsChange?: (widths: number[] | null) => void;
  },
) {
  const tableRef = useRef<HTMLTableElement>(null);
  const [widths, setWidthsState] = useState<number[] | null>(() =>
    options?.initialWidths && options.initialWidths.length === columnCount ? options.initialWidths : null,
  );
  const onWidthsChangeRef = useRef(options?.onWidthsChange);
  useEffect(() => { onWidthsChangeRef.current = options?.onWidthsChange; });
  const setWidths = useCallback((next: number[] | null | ((prev: number[] | null) => number[] | null)) => {
    setWidthsState((prev) => {
      const resolved = typeof next === "function" ? next(prev) : next;
      onWidthsChangeRef.current?.(resolved);
      return resolved;
    });
  }, []);
  const [resizingIndex, setResizingIndex] = useState<number | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  const measureColumns = useCallback(() => {
    const cells = tableRef.current?.querySelectorAll<HTMLTableCellElement>("thead th");
    const minimums = Array.from({ length: columnCount }, (_, index) => {
      const cell = cells?.[index];
      return Math.max(minWidths[index] ?? 56, cell ? measureHeaderWidth(cell) : 0);
    });
    const current = minimums.map((min, index) =>
      Math.max(min, cells?.[index]?.getBoundingClientRect().width ?? 0),
    );
    return { current, minimums };
  }, [columnCount, minWidths]);

  const startResize = useCallback(
    (index: number, event: ReactPointerEvent<HTMLSpanElement>) => {
      event.preventDefault();
      event.stopPropagation();
      cleanupRef.current?.();

      const { current, minimums } = measureColumns();
      const startX = event.clientX;
      setResizingIndex(index);

      const handleMove = (moveEvent: PointerEvent) => {
        const delta = Math.round(moveEvent.clientX - startX);
        setWidths(resizeColumn(current, minimums, index, delta));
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
    [measureColumns],
  );

  const adjustWidth = useCallback(
    (index: number, delta: number) => {
      const { current, minimums } = measureColumns();
      setWidths((prev) => {
        const base = prev?.length === columnCount
          ? prev.map((width, column) => Math.max(width, minimums[column]))
          : current;
        return resizeColumn(base, minimums, index, delta);
      });
    },
    [columnCount, measureColumns],
  );

  const resetWidths = useCallback(() => {
    cleanupRef.current?.();
    setWidths(null);
    setResizingIndex(null);
  }, []);

  const activeWidths = widths && widths.length === columnCount ? widths : null;
  const totalWidth = activeWidths ? activeWidths.reduce((sum, w) => sum + w, 0) : null;
  const tableClassName = activeWidths ? "blog-management-table-resizable" : "";
  const tableStyle: CSSProperties | undefined = totalWidth
    ? { width: `${totalWidth}px` }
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
