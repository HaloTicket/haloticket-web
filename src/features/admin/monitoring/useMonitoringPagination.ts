import { useState } from "react";

export function useMonitoringPagination<T>(rows: T[], resetKey?: string, initialSize = 10) {
  const [pagination, setPagination] = useState({ page: 0, size: initialSize, resetKey });
  const { size } = pagination;
  const total = rows.length;
  const lastPage = Math.max(0, Math.ceil(total / size) - 1);
  const page = pagination.resetKey === resetKey ? Math.min(pagination.page, lastPage) : 0;

  if (page !== pagination.page || resetKey !== pagination.resetKey) {
    setPagination({ page, size, resetKey });
  }

  return {
    rows: rows.slice(page * size, (page + 1) * size),
    page,
    size,
    total,
    onPage: (nextPage: number) => setPagination({ page: nextPage, size, resetKey }),
    onSize: (nextSize: number) => setPagination({ page: 0, size: nextSize, resetKey }),
  };
}
