import { useTranslation } from "react-i18next";
import React, { useState } from "react";
import { FaStar } from "react-icons/fa";
import { STAR_LABELS } from "./interactionHelpers";

interface StarRatingProps {
  value: number;
  onChange?: (rating: number) => void;
  size?: "sm" | "md" | "lg";
  interactive?: boolean;
  showLabel?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<"sm" | "md" | "lg", string> = {
  sm: "w-3.5 h-3.5",
  md: "w-4.5 h-4.5",
  lg: "w-7 h-7",
};

export const StarRating: React.FC<StarRatingProps> = ({
  value,
  onChange,
  size = "md",
  interactive = false,
  showLabel = false,
  className = "",
}) => {
  const { t } = useTranslation();
  const [hovered, setHovered] = useState<number | null>(null);
  const displayValue = interactive && hovered !== null ? hovered : value;
  const rounded = Math.round(displayValue);

  return (
    <div className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      <div
        className="inline-flex items-center gap-1"
        onMouseLeave={() => interactive && setHovered(null)}
        role={interactive ? "radiogroup" : undefined}
        aria-label={interactive ? t("Chọn số sao đánh giá") : t("Đánh giá {{value}} trên 5 sao", { value: value })}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = displayValue >= star - 0.25;
          if (!interactive) {
            return (
              <FaStar
                key={star}
                aria-hidden="true"
                className={`${SIZE_CLASSES[size]} ${
                  filled ? "text-amber-400" : "text-slate-300 dark:text-slate-700"
                }`}
              />
            );
          }

          return (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={value === star}
              aria-label={t("{{count}} sao - {{label}}", { count: star, label: t(STAR_LABELS[star]) })}
              onMouseEnter={() => setHovered(star)}
              onFocus={() => setHovered(star)}
              onBlur={() => setHovered(null)}
              onClick={() => onChange?.(star)}
              className="p-0.5 rounded-md transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
            >
              <FaStar
                className={`${SIZE_CLASSES[size]} transition-colors ${
                  filled ? "text-amber-400" : "text-slate-300 dark:text-slate-600"
                }`}
              />
            </button>
          );
        })}
      </div>

      {showLabel && rounded >= 1 && rounded <= 5 && (
        <span className="text-xs sm:text-sm font-bold text-amber-600 dark:text-amber-400">
          {t(STAR_LABELS[rounded])}
        </span>
      )}
    </div>
  );
};

export default StarRating;
