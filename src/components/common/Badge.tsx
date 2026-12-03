import React from "react";

/** Props của huy hiệu: nội dung, biến thể màu, lớp CSS thêm và biểu tượng đứng trước. */
interface BadgeProps {
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "success" | "resale" | "warning" | "danger" | "purple" | "dark";
  size?: "sm" | "md";
  className?: string;
  icon?: React.ReactNode;
  title?: string;
}

/** Huy hiệu nhỏ dạng viên thuốc, màu theo `variant`. */
export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = "primary",
  size = "md",
  className = "",
  icon,
  title,
}) => {
  const variantStyles = {
    primary: "bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800",
    secondary: "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700",
    success: "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30",
    resale: "bg-rose-500 text-white font-extrabold shadow-sm",
    warning: "bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30",
    danger: "bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30",
    purple: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/25",
    dark: "bg-slate-900/80 text-white border border-slate-700/80 backdrop-blur-md"
  };

  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 rounded-md font-semibold tracking-wide ${
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs"
      } ${variantStyles[variant]} ${className}`}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      {children}
    </span>
  );
};

export default Badge;
