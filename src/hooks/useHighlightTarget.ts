import { useEffect, useRef, useState } from "react";

export interface UseHighlightTargetOptions {
  targetId: string | null | undefined;
  domIdPrefix: string;
  ready?: boolean;
  itemIds?: readonly string[];
  durationMs?: number;
}

export interface UseHighlightTargetResult {
  highlightedId: string | null;
  notFound: boolean;
  isHighlighted: (id: string) => boolean;
}

/**
 * Cuộn tới phần tử có `id="${domIdPrefix}${targetId}"` khi danh sách đã sẵn sàng,
 * đánh dấu nổi bật tạm thời và báo `notFound` nếu mục không xuất hiện.
 */
export function useHighlightTarget({
  targetId,
  domIdPrefix,
  ready = true,
  itemIds,
  durationMs = 3500,
}: UseHighlightTargetOptions): UseHighlightTargetResult {
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [notFoundKey, setNotFoundKey] = useState<string | null>(null);
  const scrolledKeyRef = useRef<string | null>(null);
  const triggeredKeyRef = useRef<string | null>(null);

  const normalizedId = targetId?.trim() || null;
  const matched = normalizedId ? (itemIds ? itemIds.includes(normalizedId) : undefined) : false;

  useEffect(() => {
    if (!normalizedId) {
      scrolledKeyRef.current = null;
      triggeredKeyRef.current = null;
      return;
    }
    if (!ready) return;

    const targetKey = `${domIdPrefix}:${normalizedId}`;
    const fullDomId = `${domIdPrefix}${normalizedId}`;
    const element = typeof document !== "undefined" ? document.getElementById(fullDomId) : null;
    const exists = matched ?? Boolean(element);

    if (exists) {
      if (scrolledKeyRef.current !== targetKey) {
        scrolledKeyRef.current = targetKey;
        element?.scrollIntoView?.({ behavior: "smooth", block: "center" });
      }
      if (triggeredKeyRef.current === targetKey) return;

      triggeredKeyRef.current = targetKey;
      let expired = false;
      const showTimer = setTimeout(() => {
        setNotFoundKey(null);
        setHighlightedId(normalizedId);
      }, 0);
      const clearTimer = setTimeout(() => {
        expired = true;
        setHighlightedId((prev) => (prev === normalizedId ? null : prev));
      }, durationMs);

      return () => {
        clearTimeout(showTimer);
        clearTimeout(clearTimer);
        if (!expired && triggeredKeyRef.current === targetKey) {
          triggeredKeyRef.current = null;
        }
      };
    }

    if (scrolledKeyRef.current === targetKey) {
      scrolledKeyRef.current = null;
    }
    if (triggeredKeyRef.current === targetKey) {
      triggeredKeyRef.current = null;
    }

    const notFoundTimer = setTimeout(() => {
      setHighlightedId((prev) => (prev === normalizedId ? null : prev));
      setNotFoundKey(targetKey);
    }, 0);
    return () => clearTimeout(notFoundTimer);
  }, [ready, normalizedId, domIdPrefix, matched, durationMs]);

  const targetKey = normalizedId ? `${domIdPrefix}:${normalizedId}` : null;
  const activeHighlightedId = normalizedId && highlightedId === normalizedId ? normalizedId : null;
  const notFound = Boolean(ready && targetKey && notFoundKey === targetKey);

  return {
    highlightedId: activeHighlightedId,
    notFound,
    isHighlighted: (id: string) => activeHighlightedId === id,
  };
}
