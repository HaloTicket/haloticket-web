import { useCallback, useRef, useState } from "react";

export interface UseFocusPaginationOptions {
  focusId: string | null | undefined;
  scopeKey?: string;
}

/**
 * Manages server-driven `focusId` pagination across deep-linked lists:
 * sends `focusId` once per target, syncs `page` from `res.page` without an extra fetch loop,
 * and handles 404 fallback to page 0 with a non-blocking unavailable notice.
 */
export function useFocusPagination({ focusId, scopeKey = "" }: UseFocusPaginationOptions) {
  const [page, setPage] = useState(0);
  const [unavailableFocusKey, setUnavailableFocusKey] = useState<string | null>(null);
  const resolvedFocusRef = useRef<string | null>(null);
  const skipNextLoadPageRef = useRef<number | null>(null);

  const normalizedFocusId = focusId?.trim() || null;
  const focusKey = normalizedFocusId ? `${scopeKey}:${normalizedFocusId}` : null;
  const focusUnavailable = Boolean(focusKey && unavailableFocusKey === focusKey);

  const getFocusId = useCallback((): string | undefined => {
    if (!normalizedFocusId || !focusKey) return undefined;
    return resolvedFocusRef.current === focusKey ? undefined : normalizedFocusId;
  }, [normalizedFocusId, focusKey]);

  const syncResolvedPage = useCallback((resolvedPage: number | undefined, currentPage: number) => {
    if (focusKey) {
      resolvedFocusRef.current = focusKey;
    }
    if (
      typeof resolvedPage === "number"
      && Number.isFinite(resolvedPage)
      && resolvedPage >= 0
      && resolvedPage !== currentPage
    ) {
      skipNextLoadPageRef.current = resolvedPage;
      setPage(resolvedPage);
    }
  }, [focusKey]);

  const markFocusUnavailable = useCallback((currentPage: number, syncToPageZero = false) => {
    if (focusKey) {
      resolvedFocusRef.current = focusKey;
      setUnavailableFocusKey(focusKey);
    }
    if (syncToPageZero && currentPage !== 0) {
      skipNextLoadPageRef.current = 0;
      setPage(0);
    }
  }, [focusKey]);

  const consumeSkipNextLoad = useCallback((currentPage: number): boolean => {
    if (skipNextLoadPageRef.current === currentPage) {
      skipNextLoadPageRef.current = null;
      return true;
    }
    return false;
  }, []);

  return {
    page,
    setPage,
    focusKey,
    focusUnavailable,
    getFocusId,
    syncResolvedPage,
    markFocusUnavailable,
    consumeSkipNextLoad,
  };
}
