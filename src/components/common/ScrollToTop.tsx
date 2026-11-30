import { useTranslation } from "react-i18next";
import React, { useState, useEffect } from "react";
import { FiArrowUp } from "react-icons/fi";

/** Nút tròn cố định góc dưới phải, hiện khi trang đã cuộn quá 300px và cuộn mượt về đầu trang khi bấm. */
export const ScrollToTop: React.FC = () => {
  const { t: translate } = useTranslation();
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    /** Bật hiện nút khi `scrollY` lớn hơn 300px, ngược lại ẩn. */
    const toggleVisibility = () => {
      if (window.scrollY > 300) {
        setIsVisible(true);
      } else {
        setIsVisible(false);
      }
    };

    window.addEventListener("scroll", toggleVisibility);
    return () => window.removeEventListener("scroll", toggleVisibility);
  }, []);

  /** Cuộn mượt về đầu trang. */
  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  };

  return (
    <div className="site-scroll-to-top fixed bottom-8 right-8 z-50">
      <button
        type="button"
        tabIndex={isVisible ? undefined : -1}
        onClick={scrollToTop}
        className={`w-12 h-12 rounded-full gradient-btn text-white flex items-center justify-center shadow-xl transition-all duration-500 cubic-bezier(0.16, 1, 0.3, 1) cursor-pointer group ${
          isVisible
            ? "opacity-100 scale-100 translate-y-0 pointer-events-auto"
            : "opacity-0 scale-75 translate-y-8 pointer-events-none"
        } hover:scale-110 active:scale-95`}
        aria-label={translate("Cuộn lên đầu trang")}
        title={translate("Cuộn lên đầu trang")}
      >
        <FiArrowUp className="w-6 h-6 group-hover:-translate-y-1 transition-transform duration-300" />
      </button>
    </div>
  );
};

export default ScrollToTop;
