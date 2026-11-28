import { useCallback, useEffect, useRef, useState } from "react";
import type { BlogDraftRequest, BlogManagePost } from "@/types/blog";
import { extractBlogApiError } from "@/services/blogManagementApi";
import { mapBlogErrorMessage } from "@/utils/blogManagement";

export type BlogAutosaveStatus =
  | "idle"
  | "dirty"
  | "saving"
  | "saved"
  | "error"
  | "conflict";

export interface BlogAutosaveRevisionCursor {
  postId: string | null;
  revisionId: string | null;
  /** Luôn dùng `Revision.version` (optimistic lock), tuyệt đối không dùng `versionNumber`. */
  version: number | null;
}

export interface UseBlogAutosaveOptions {
  /** Bật/tắt autosave (ví dụ tắt khi bài viết đang `PENDING_REVIEW` hoặc chỉ đọc). */
  enabled: boolean;
  /** Thời gian debounce trước khi gửi request lưu nháp (ms). */
  debounceMs?: number;
  /** Số lần tự động thử lại khi gặp lỗi mạng / 5xx. */
  maxRetries?: number;
  /** Con trỏ phiên bản hiện tại từ server. */
  cursor: BlogAutosaveRevisionCursor;
  /** Hàm trả về payload hiện tại (hoặc `null` nếu chưa đủ điều kiện lưu, ví dụ tiêu đề trống). */
  getPayload: (isManual: boolean) => BlogDraftRequest | null;
  /** Hàm thực thi tạo mới (khi `postId === null`) hoặc cập nhật nháp (khi đã có `postId`). */
  persist: (
    cursor: BlogAutosaveRevisionCursor,
    payload: BlogDraftRequest,
  ) => Promise<BlogManagePost>;
  /** Callback khi server trả về bản ghi mới nhất; `isClean` = true nếu không còn thay đổi cục bộ nào mới hơn. */
  onSaved: (post: BlogManagePost, isClean: boolean) => void;
}

export interface UseBlogAutosaveResult {
  status: BlogAutosaveStatus;
  errorMessage: string | null;
  lastSavedAt: Date | null;
  isDirty: boolean;
  /** Đánh dấu nội dung đã thay đổi và lên lịch debounce autosave. */
  markDirty: () => void;
  /** Lưu ngay lập tức (dùng cho nút Lưu nháp hoặc trước khi Gửi duyệt / Xuất bản). */
  saveNow: () => Promise<BlogManagePost | null>;
  /** Đồng bộ lại con trỏ sạch sau khi tải lại bài viết từ server. */
  resetClean: (nextCursor: BlogAutosaveRevisionCursor) => void;
}

/**
 * Hook autosave tuần tự (serial) có debounce, bảo vệ freshness/xung đột phiên bản (HTTP 409)
 * và tự động retry khi lỗi mạng. Không bao giờ gửi hai request PATCH song song trên cùng một bài viết.
 */
export function useBlogAutosave({
  enabled,
  debounceMs = 1500,
  maxRetries = 2,
  cursor,
  getPayload,
  persist,
  onSaved,
}: UseBlogAutosaveOptions): UseBlogAutosaveResult {
  const [status, setStatus] = useState<BlogAutosaveStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  const cursorRef = useRef<BlogAutosaveRevisionCursor>(cursor);
  const enabledRef = useRef(enabled);
  const getPayloadRef = useRef(getPayload);
  const persistRef = useRef(persist);
  const onSavedRef = useRef(onSaved);

  // Bộ đếm thế hệ thay đổi cục bộ để không đánh dấu "đã lưu" nếu người dùng tiếp tục gõ khi request đang bay.
  const localGenRef = useRef(0);
  const inFlightRef = useRef(false);
  const queuedRef = useRef(false);
  const retryCountRef = useRef(0);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmountedRef = useRef(false);
  const flushRef = useRef<(isManual: boolean) => Promise<BlogManagePost | null>>(async () => null);

  useEffect(() => {
    cursorRef.current = {
      postId: cursor.postId,
      revisionId: cursor.revisionId,
      version: cursor.version,
    };
  }, [cursor.postId, cursor.revisionId, cursor.version]);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    getPayloadRef.current = getPayload;
    persistRef.current = persist;
    onSavedRef.current = onSaved;
  }, [getPayload, persist, onSaved]);

  const clearTimers = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      clearTimers();
    };
  }, [clearTimers]);

  // Cảnh báo trình duyệt khi người dùng đóng tab / reload lúc còn thay đổi chưa lưu.
  useEffect(() => {
    if (!isDirty && status !== "saving") return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty, status]);

  const runSerialFlush = useCallback(async (isManual: boolean): Promise<BlogManagePost | null> => {
    if (!enabledRef.current && !isManual) return null;
    if (inFlightRef.current) {
      queuedRef.current = true;
      return null;
    }

    const payload = getPayloadRef.current(isManual);
    if (!payload) {
      return null;
    }

    clearTimers();
    inFlightRef.current = true;
    queuedRef.current = false;
    const sentGen = localGenRef.current;
    const currentCursor = cursorRef.current;

    if (!unmountedRef.current) {
      setStatus("saving");
      setErrorMessage(null);
    }

    try {
      const requestBody: BlogDraftRequest = currentCursor.postId
        ? {
            ...payload,
            expectedRevisionId: currentCursor.revisionId ?? undefined,
            expectedVersion: currentCursor.version ?? undefined,
          }
        : payload;

      const savedPost = await persistRef.current(currentCursor, requestBody);
      retryCountRef.current = 0;

      // Luôn cập nhật con trỏ phiên bản mới nhất từ server để lần lưu tiếp theo không bị stale 409.
      cursorRef.current = {
        postId: savedPost.id,
        revisionId: savedPost.latestRevision.id,
        version: savedPost.latestRevision.version,
      };

      const hasNewerLocalEdits = localGenRef.current > sentGen || queuedRef.current;

      if (!unmountedRef.current) {
        onSavedRef.current(savedPost, !hasNewerLocalEdits);
        setLastSavedAt(new Date());
      }

      inFlightRef.current = false;

      // Nếu người dùng đã chỉnh sửa tiếp trong lúc request đang bay, xếp hàng lưu tuần tự lần kế tiếp.
      if (hasNewerLocalEdits) {
        queuedRef.current = false;
        if (!unmountedRef.current) {
          setIsDirty(true);
          setStatus("dirty");
          debounceTimerRef.current = setTimeout(() => {
            void flushRef.current(false);
          }, debounceMs);
        }
      } else if (!unmountedRef.current) {
        setIsDirty(false);
        setStatus("saved");
      }

      return savedPost;
    } catch (err) {
      inFlightRef.current = false;
      const info = extractBlogApiError(err);
      const friendlyMsg = mapBlogErrorMessage(info.code, info.message);

      if (unmountedRef.current) return null;

      // HTTP 409: xung đột phiên bản / revision đang chờ duyệt -> dừng ngay, không tự ghi đè.
      if (info.isConflict) {
        queuedRef.current = false;
        retryCountRef.current = 0;
        setStatus("conflict");
        setErrorMessage(friendlyMsg);
        return null;
      }

      // Lỗi mạng hoặc 5xx -> tự động retry có giới hạn.
      const isTransient = info.status === null || info.status >= 500;
      if (isTransient && !isManual && retryCountRef.current < maxRetries) {
        retryCountRef.current += 1;
        setStatus("error");
        setErrorMessage(friendlyMsg);
        const delay = 1500 * retryCountRef.current;
        retryTimerRef.current = setTimeout(() => {
          void flushRef.current(false);
        }, delay);
        return null;
      }

      setStatus("error");
      setErrorMessage(friendlyMsg);
      return null;
    }
  }, [clearTimers, debounceMs, maxRetries]);

  useEffect(() => {
    flushRef.current = runSerialFlush;
  }, [runSerialFlush]);

  const markDirty = useCallback(() => {
    localGenRef.current += 1;
    setIsDirty(true);

    if (!enabledRef.current) return;
    if (status === "conflict") return;

    setStatus((prev) => (prev === "saving" ? prev : "dirty"));
    setErrorMessage(null);

    if (inFlightRef.current) {
      queuedRef.current = true;
      return;
    }

    clearTimers();
    debounceTimerRef.current = setTimeout(() => {
      void runSerialFlush(false);
    }, debounceMs);
  }, [clearTimers, debounceMs, runSerialFlush, status]);

  const saveNow = useCallback(async (): Promise<BlogManagePost | null> => {
    clearTimers();
    retryCountRef.current = 0;
    return runSerialFlush(true);
  }, [clearTimers, runSerialFlush]);

  const resetClean = useCallback(
    (nextCursor: BlogAutosaveRevisionCursor) => {
      clearTimers();
      inFlightRef.current = false;
      queuedRef.current = false;
      retryCountRef.current = 0;
      cursorRef.current = nextCursor;
      setIsDirty(false);
      setStatus("idle");
      setErrorMessage(null);
    },
    [clearTimers],
  );

  return {
    status,
    errorMessage,
    lastSavedAt,
    isDirty,
    markDirty,
    saveNow,
    resetClean,
  };
}

export default useBlogAutosave;
