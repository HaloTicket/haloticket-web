import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export interface ModerationCardProps {
  title: string;
  icon?: ReactNode;
  headerRight?: ReactNode;
  children?: ReactNode;
  collapsible?: boolean;
  open?: boolean;
  onToggle?: () => void;
  controlsId?: string;
  headingId?: string;
  className?: string;
}

const HEADER_SURFACE =
  "border-b border-blue-100/80 bg-[#EEF4FC] dark:border-blue-900/40 dark:bg-blue-950/30";
const HEADER_BASE = `${HEADER_SURFACE} px-4 py-3`;

/** Thẻ chuẩn cho màn hình kiểm duyệt (nền trắng, đầu thẻ xanh nhạt, hỗ trợ thu gọn/mở rộng). */
export function ModerationCard({
  title,
  icon,
  headerRight,
  children,
  collapsible = false,
  open = true,
  onToggle,
  controlsId,
  headingId,
  className = "",
}: ModerationCardProps) {
  const titleNode = (
    <span className="flex min-w-0 items-center gap-2 text-sm font-extrabold app-text-main">
      {icon && <span className="shrink-0">{icon}</span>}
      <span className="truncate">{title}</span>
    </span>
  );

  return (
    <section className={`overflow-hidden rounded-2xl border app-border app-bg-card shadow-sm ${className}`}>
      {collapsible ? (
        <header className={!open ? "bg-[#EEF4FC] dark:bg-blue-950/30" : HEADER_SURFACE}>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={controlsId}
            onClick={onToggle}
            className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-blue-100/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-500 dark:hover:bg-blue-900/20"
          >
            <h2 id={headingId} className="min-w-0">
              {titleNode}
            </h2>
            <span className="flex shrink-0 items-center gap-2.5">
              {headerRight}
              <ChevronDown
                className={`size-4 shrink-0 app-text-muted transition-transform duration-150 ${open ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </span>
          </button>
        </header>
      ) : icon || headerRight ? (
        <header className={`flex flex-wrap items-center justify-between gap-2 ${HEADER_BASE}`}>
          <h2 id={headingId} className="min-w-0">
            {titleNode}
          </h2>
          {headerRight && <div className="flex shrink-0 items-center gap-2">{headerRight}</div>}
        </header>
      ) : (
        <h2 id={headingId} className={`${HEADER_BASE} text-sm font-extrabold app-text-main`}>
          {title}
        </h2>
      )}

      {collapsible ? (
        <div id={controlsId} hidden={!open}>
          {open && children}
        </div>
      ) : (
        children
      )}
    </section>
  );
}

export default ModerationCard;
