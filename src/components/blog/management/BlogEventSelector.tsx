import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Calendar, Check, Lock, Plus, Search, X } from "lucide-react";

export interface SelectableBlogEvent {
  id: string;
  title: string;
  image?: string;
  status?: string;
  dateLabel?: string;
}

export interface BlogEventSelectorProps {
  events: SelectableBlogEvent[];
  selectedIds: string[];
  /** Sự kiện đang bị khóa ngữ cảnh (ví dụ tạo bài từ Event Manage) không cho bỏ chọn nhầm. */
  lockedEventId?: string | null;
  /** Các eventId đang được chèn làm EventCard trong nội dung Rich Text. */
  embeddedCardEventIds?: readonly string[];
  loading?: boolean;
  disabled?: boolean;
  maxEvents?: number;
  onChange: (nextIds: string[]) => void;
  /** Cho phép chèn nhanh EventCard vào vị trí con trỏ của editor. */
  onInsertCard?: (eventId: string) => void;
}

/**
 * Bộ chọn nhiều sự kiện liên kết cho Blog: hỗ trợ tìm kiếm, hiển thị thumbnail/trạng thái,
 * giữ nguyên ngữ cảnh `lockedEventId` và cảnh báo khi bỏ liên kết sự kiện đang có EventCard trong nội dung.
 */
export const BlogEventSelector: React.FC<BlogEventSelectorProps> = ({
  events,
  selectedIds,
  lockedEventId,
  embeddedCardEventIds = [],
  loading = false,
  disabled = false,
  maxEvents = 10,
  onChange,
  onInsertCard,
}) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");

  const embeddedSet = useMemo(() => new Set(embeddedCardEventIds), [embeddedCardEventIds]);
  const eventMap = useMemo(() => {
    const map = new Map<string, SelectableBlogEvent>();
    for (const ev of events) map.set(ev.id, ev);
    return map;
  }, [events]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return events;
    return events.filter((ev) => ev.title.toLowerCase().includes(q) || ev.id.toLowerCase().includes(q));
  }, [events, query]);

  const toggleEvent = (eventId: string) => {
    if (disabled) return;
    if (selectedIds.includes(eventId)) {
      if (lockedEventId && eventId === lockedEventId) return;
      onChange(selectedIds.filter((id) => id !== eventId));
    } else {
      if (selectedIds.length >= maxEvents) return;
      onChange([...selectedIds, eventId]);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold app-text-main">
          {t("Sự kiện liên quan")} ({selectedIds.length}/{maxEvents})
        </span>
      </div>

      {/* Danh sách sự kiện đã chọn */}
      {selectedIds.length > 0 && (
        <div className="space-y-1.5">
          {selectedIds.map((id) => {
            const ev = eventMap.get(id);
            const isLocked = Boolean(lockedEventId && id === lockedEventId);
            const hasCard = embeddedSet.has(id);
            return (
              <div
                key={id}
                className="flex items-center justify-between gap-2 rounded-xl border border-brand-primary/30 bg-blue-50/50 dark:bg-blue-950/25 px-2.5 py-2 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2">
                  {ev?.image ? (
                    <img
                      src={ev.image}
                      alt={ev.title}
                      className="h-8 w-8 shrink-0 rounded-lg object-cover"
                    />
                  ) : (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-200 dark:bg-zinc-800">
                      <Calendar className="h-3.5 w-3.5 app-text-muted" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="truncate font-semibold app-text-main">{ev?.title ?? id}</div>
                    <div className="flex items-center gap-1.5 text-[10px] app-text-muted">
                      {ev?.status && <span>{ev.status}</span>}
                      {hasCard && (
                        <span className="rounded bg-emerald-500/15 px-1 text-emerald-700 dark:text-emerald-300 font-semibold">
                          {t("Đã chèn thẻ")}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {onInsertCard && !disabled && (
                    <button
                      type="button"
                      onClick={() => onInsertCard(id)}
                      title={t("Chèn thẻ sự kiện vào nội dung")}
                      className="inline-flex items-center gap-1 rounded-md border app-border app-bg-card px-2 py-1 text-[11px] font-semibold app-text-brand hover:border-brand-primary cursor-pointer"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      <span>{t("Chèn")}</span>
                    </button>
                  )}
                  {isLocked ? (
                    <span
                      title={t("Sự kiện ngữ cảnh hiện tại")}
                      className="p-1 text-slate-400"
                    >
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  ) : (
                    !disabled && (
                      <button
                        type="button"
                        onClick={() => toggleEvent(id)}
                        aria-label={t("Bỏ liên kết sự kiện")}
                        className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Ô tìm kiếm sự kiện */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 app-text-muted" />
        <input
          type="text"
          value={query}
          disabled={disabled}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("Tìm kiếm sự kiện để liên kết...")}
          className="w-full rounded-lg border app-border app-bg-card pl-8 pr-3 py-1.5 text-xs app-text-main focus:border-brand-primary focus:outline-none"
        />
      </div>

      {/* Danh sách sự kiện có thể chọn */}
      <div className="max-h-48 overflow-y-auto rounded-xl border app-border divide-y divide-slate-100 dark:divide-zinc-800">
        {loading ? (
          <div className="p-3 text-center text-xs app-text-muted">{t("Đang tải sự kiện...")}</div>
        ) : filtered.length === 0 ? (
          <div className="p-3 text-center text-xs app-text-muted">
            {t("Không tìm thấy sự kiện khả dụng.")}
          </div>
        ) : (
          filtered.slice(0, 30).map((ev) => {
            const selected = selectedIds.includes(ev.id);
            const isLocked = Boolean(lockedEventId && ev.id === lockedEventId);
            return (
              <button
                key={ev.id}
                type="button"
                disabled={disabled || (isLocked && selected) || (!selected && selectedIds.length >= maxEvents)}
                onClick={() => toggleEvent(ev.id)}
                className={`flex w-full items-center gap-2.5 px-2.5 py-2 text-left text-xs transition-colors cursor-pointer disabled:opacity-60 ${
                  selected
                    ? "bg-blue-50/70 dark:bg-blue-950/30"
                    : "hover:bg-slate-50 dark:hover:bg-zinc-800/50"
                }`}
              >
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                    selected
                      ? "border-brand-primary bg-brand-primary text-white"
                      : "border-slate-300 dark:border-zinc-600"
                  }`}
                >
                  {selected && <Check className="h-3 w-3" />}
                </span>
                {ev.image ? (
                  <img
                    src={ev.image}
                    alt={ev.title}
                    className="h-7 w-7 shrink-0 rounded object-cover"
                  />
                ) : (
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-slate-200 dark:bg-zinc-800">
                    <Calendar className="h-3 w-3 app-text-muted" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium app-text-main">{ev.title}</div>
                  {(ev.dateLabel || ev.status) && (
                    <div className="truncate text-[10px] app-text-muted">
                      {[ev.status, ev.dateLabel].filter(Boolean).join(" · ")}
                    </div>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

export default BlogEventSelector;
