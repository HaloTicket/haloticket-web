import { FiBell } from "react-icons/fi";

export function NotificationPageHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header className="flex items-start gap-3.5 sm:items-center">
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-blue-100 app-text-brand dark:bg-blue-500/15 sm:size-14">
        <FiBell className="size-6 sm:size-7" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <h1 className="text-xl font-extrabold tracking-tight app-text-main sm:text-2xl">{title}</h1>
        <p className="mt-1 text-sm app-text-muted">{subtitle}</p>
      </div>
    </header>
  );
}
