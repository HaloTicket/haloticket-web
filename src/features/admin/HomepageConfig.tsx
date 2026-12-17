import { homepageAds } from "@/features/events/homepageAds";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { FiSave, FiMonitor, FiSmartphone, FiChevronLeft, FiChevronRight, FiAlertCircle, FiRefreshCw } from "react-icons/fi";
import { toast } from "sonner";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { BannerConfig } from "./homepage-config/BannerConfig";
import { EventAreasConfig } from "./homepage-config/EventAreasConfig";
import type { Banner, EventSection } from "@/types/adminConfig";
import { adminConfigApi } from "@/services/adminConfigApi";
import Home from "@/features/events/Home";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

/** Xem trước trong `iframe`: sao chép style của trang hiện tại vào tài liệu của iframe và dựng `children` vào đó bằng portal, để media query theo khổ di động hoạt động đúng. */
function IframePreview({ children, className }: { children: React.ReactNode; className?: string }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [mountNode, setMountNode] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    const doc = iframe.contentDocument;
    if (!doc) return;

    const head = doc.head;
    head.innerHTML = "";
    const meta = doc.createElement("meta");
    meta.name = "viewport";
    meta.content = "width=device-width, initial-scale=1.0";
    head.appendChild(meta);

    const syncStyles = () => {
      head.querySelectorAll("style, link[rel='stylesheet']").forEach((el) => el.remove());
      document.head.querySelectorAll("style, link[rel='stylesheet']").forEach((el) => {
        head.appendChild(el.cloneNode(true));
      });
    };
    const syncTheme = () => {
      doc.documentElement.className = document.documentElement.className;
      doc.body.className = document.body.className;
    };

    syncStyles();
    syncTheme();

    const headObserver = new MutationObserver(syncStyles);
    headObserver.observe(document.head, { childList: true, subtree: true });
    const themeObserver = new MutationObserver(syncTheme);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    const rootDiv = doc.createElement("div");
    rootDiv.className = "min-h-screen flex flex-col app-bg-page transition-colors duration-300 font-sans antialiased selection:bg-brand-primary selection:text-white relative bg-white dark:bg-[#1E1E20]";
    doc.body.appendChild(rootDiv);

    setMountNode(rootDiv);

    return () => {
      headObserver.disconnect();
      themeObserver.disconnect();
      rootDiv.remove();
    };
  }, []);

  return (
    <iframe ref={iframeRef} className={className} style={{ border: "none", backgroundColor: "transparent" }}>
      {mountNode && createPortal(children, mountNode)}
    </iframe>
  );
}

/** Khung xem trước trang chủ giống trình duyệt, chuyển được giữa desktop và di động, tự tính độ phóng theo bề rộng thực của khung xem trước. */
function HomepageLivePreview({
  banners,
  sections,
  isLoading,
}: {
  banners: Banner[];
  sections: EventSection[];
  isLoading: boolean;
}) {
  const { t } = useTranslation();
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const viewportRef = useRef<HTMLDivElement>(null);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const node = viewportRef.current;
    if (!node) return;
    const measure = () => {
      setViewportSize({ width: node.clientWidth, height: node.clientHeight });
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const desktopZoom = viewportSize.width > 0
    ? Math.min(1, Math.max(0.25, (viewportSize.width - 32) / 1280))
    : 0.55;
  const mobileScale = viewportSize.width > 0 && viewportSize.height > 0
    ? Math.min(0.85, Math.max(0.35, Math.min((viewportSize.width - 32) / 418, (viewportSize.height - 32) / 872)))
    : 0.65;

  return (
    <div className="app-bg-card border app-border rounded-md overflow-hidden flex flex-col shadow-sm transition-all duration-300" style={{ height: "calc(100vh - 110px)" }}>
      {/* Thanh trình duyệt giả */}
      <div className="bg-[#565656] dark:bg-[#1E1E20] border-b app-border p-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 ml-2 w-16">
          <div className="w-2.5 h-2.5 rounded-full bg-rose-400"></div>
          <div className="w-2.5 h-2.5 rounded-full bg-amber-400"></div>
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-400"></div>
        </div>
        <div className="flex items-center gap-2 bg-[#565656] dark:bg-[#1E1E20] rounded px-3 py-1 text-[10px] text-slate-300 border app-border flex-1 max-w-sm justify-center shadow-sm">
          halo-ticket.vn
        </div>
        <div className="flex items-center gap-1 w-16 justify-end mr-2">
          <button
            type="button"
            onClick={() => setDevice("desktop")}
            aria-label={t("Xem trước trên máy tính")}
            className={`p-1.5 rounded cursor-pointer ${device === "desktop" ? "bg-white dark:bg-slate-800 shadow-sm text-blue-500" : "text-slate-300 hover:bg-slate-600/40 dark:hover:bg-slate-800"}`}
          >
            <FiMonitor className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setDevice("mobile")}
            aria-label={t("Xem trước trên điện thoại")}
            className={`p-1.5 rounded cursor-pointer ${device === "mobile" ? "bg-white dark:bg-slate-800 shadow-sm text-blue-500" : "text-slate-300 hover:bg-slate-600/40 dark:hover:bg-slate-800"}`}
          >
            <FiSmartphone className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Khung hiển thị */}
      <div className="flex-1 app-bg-main overflow-hidden relative">
        <div ref={viewportRef} className="absolute inset-0 overflow-y-auto overflow-x-hidden custom-scrollbar flex justify-center py-4 px-4">
          {isLoading ? (
            <div className="flex items-center justify-center w-full text-xs app-text-muted">
              {t("Đang tải bản xem trước trang chủ...")}
            </div>
          ) : device === "mobile" ? (
            <div
              className="shrink-0 flex justify-center"
              style={{ width: Math.round(418 * mobileScale), height: Math.round(872 * mobileScale) }}
            >
              <div
                className="w-[418px] h-[872px] rounded-[3rem] border-[14px] border-slate-800 bg-white dark:bg-[#1E1E20] shadow-lg overflow-hidden origin-top-left"
                style={{ transform: `scale(${mobileScale})` }}
              >
                <IframePreview className="w-full h-full border-0">
                  <Header />
                  <Home previewBanners={banners} previewSections={sections} />
                  <Footer />
                </IframePreview>
              </div>
            </div>
          ) : (
            <div
              className="w-[1280px] shrink-0 self-start rounded border app-border bg-white dark:bg-[#1E1E20] shadow-lg overflow-hidden"
              style={{ zoom: desktopZoom }}
            >
              <Header />
              <Home previewBanners={banners} previewSections={sections} />
              <Footer />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const DEFAULT_SECTIONS: EventSection[] = [
  { id: "SEC_SALE", title: "Sắp mở bán & Mới mở bán", type: "sale_openings", limit: 8 },
  { id: "SEC_1", title: "Nghệ sĩ nổi bật", type: "featured", limit: 8 },
  { id: "SEC_2", title: "Sự kiện đặc biệt", type: "upcoming", limit: 8 },
  { id: "SEC_3", title: "Sự kiện xu hướng", type: "trending", limit: 8 },
  { id: "SEC_4", title: "Sàn Nhượng Vé Chính Thức", type: "resale", limit: 4 },
  homepageAds[0],
  { id: "SEC_5", title: "Theo thể loại: Nhạc sống", type: "categories", limit: 4 },
  { id: "SEC_6", title: "Theo thể loại: Sân khấu & Nghệ thuật", type: "categories", limit: 4 },
  homepageAds[1],
  { id: "SEC_7", title: "Theo thể loại: Hội thảo & Workshop", type: "categories", limit: 4 },
  { id: "SEC_8", title: "Theo thể loại: Tham quan & Trải nghiệm", type: "categories", limit: 4 },
  { id: "SEC_9", title: "Theo thể loại: Thể Thao", type: "categories", limit: 4 },
  homepageAds[2],
  { id: "SEC_10", title: "Điểm đến thú vị", type: "locations", limit: 4 },
  { id: "SEC_BLOG", title: "Blog HaloTicket", type: "blog", limit: 4 },
];

/** Lấy thông điệp lỗi do backend trả về để thông báo lưu thất bại nói rõ lý do; không có thì dùng thông điệp mặc định (kèm trường hợp 403). */
function apiErrorMessage(error: unknown, fallback: string): string {
  const e = error as { response?: { status?: number; data?: { message?: string; error?: string; detail?: string } } };
  const body = e.response?.data;
  const text = body?.message || body?.detail || body?.error;
  if (text) return text;
  if (e.response?.status === 403) return "Bạn không có quyền thực hiện thao tác này.";
  return fallback;
}

/**
 * Trang cấu hình trang chủ của admin: sửa banner và các khối sự kiện, xem trước trực tiếp và xuất bản.
 * Nếu chưa có cấu hình nào được lưu thì dùng bố cục mẫu, chỉ lưu khi admin bấm xuất bản.
 */
export function HomepageConfig() {
  const { t } = useTranslation();
  const [isSaving, setIsSaving] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  
  const [banners, setBanners] = useState<Banner[]>([]);
  const [sections, setSections] = useState<EventSection[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [usingTemplate, setUsingTemplate] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    Promise.all([adminConfigApi.getBanners(), adminConfigApi.getEventSections()])
      .then(([bannerRes, sectionRes]) => {
        if (!alive) return;
        const bannerData = Array.isArray(bannerRes) ? bannerRes : (bannerRes as { data?: Banner[] } | null)?.data;
        const sectionData = Array.isArray(sectionRes) ? sectionRes : (sectionRes as { data?: EventSection[] } | null)?.data;
        setBanners(Array.isArray(bannerData) ? bannerData : []);
        if (Array.isArray(sectionData) && sectionData.length > 0) {
          setSections(sectionData); // cấu hình đã lưu được hiển thị nguyên trạng, dù chỉ có vài khối
          setUsingTemplate(false);
        } else {
          setSections(DEFAULT_SECTIONS); // chưa lưu gì: bắt đầu từ bố cục mẫu, chỉ được xuất bản khi admin bấm lưu
          setUsingTemplate(true);
        }
        setLoadError(null);
      })
      .catch((error) => {
        if (alive) setLoadError(apiErrorMessage(error, "Không tải được cấu hình trang chủ."));
      })
      .finally(() => {
        if (alive) setIsLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [reloadKey]);

  /** Tải lại cấu hình trang chủ sau lỗi. */
  const retry = () => {
    setIsLoading(true);
    setLoadError(null);
    setReloadKey((k) => k + 1);
  };

  /** Xuất bản: lưu banner rồi các khối nội dung; chặn nếu có banner thiếu ảnh và báo riêng khi chỉ lưu được banner. */
  const handleSave = async () => {
    const missingImage = banners.find((b) => b.sourceType !== "auto_events" && !b.imageUrl);
    if (missingImage) {
      toast.error(t("Banner \"{{title}}\" chưa có ảnh.", { title: missingImage.title }));
      return;
    }
    setIsSaving(true);
    let savedBanners = false;
    try {
      await adminConfigApi.updateBanners(banners);
      savedBanners = true;
      await adminConfigApi.updateEventSections(sections);
      setUsingTemplate(false);
      toast.success(t("Xuất bản cấu hình trang chủ thành công"), {
        description: t("Giao diện trang chủ đã được cập nhật.")
      });
    } catch (error) {
      const reason = t(apiErrorMessage(error, "Có lỗi xảy ra khi lưu cấu hình"));
      toast.error(savedBanners ? t("Đã lưu banner nhưng chưa lưu được các khối nội dung.") : t("Chưa lưu được cấu hình trang chủ."), { description: reason });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t("Nội dung & Quảng cáo")}
        description={t("Quản lý cấu trúc giao diện trang chủ, banner quảng cáo và các khu vực hiển thị sự kiện.")}
      />
      
      {loadError && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-900/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300" role="alert">
          <span className="flex items-center gap-2"><FiAlertCircle className="w-4 h-4 shrink-0" /> {t(loadError)}</span>
          <button type="button" onClick={retry} className="inline-flex items-center gap-1.5 px-3 min-h-8 text-xs font-semibold rounded-md border border-rose-300 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-900/30 cursor-pointer">
            <FiRefreshCw className="w-3.5 h-3.5" /> {t("Thử lại")}
          </button>
        </div>
      )}
      {usingTemplate && !loadError && !isLoading && (
        <p className="rounded-md border app-border app-bg-card px-4 py-3 text-xs app-text-muted">
          {t("Chưa có cấu hình trang chủ được lưu. Đang hiển thị bố cục mẫu; bấm Xuất bản để lưu.")}
        </p>
      )}

      {/* Các nút hành động */}
      <div className="flex justify-end mb-4">
        <button
          onClick={handleSave}
          disabled={isSaving || isLoading || !!loadError}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-9 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50"
        >
          <FiSave className="w-4 h-4" />
          <span>{isSaving ? t("Đang xử lý...") : t("Xuất bản")}</span>
        </button>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 items-start relative">
        <div className={`transition-all duration-500 ease-in-out shrink-0 overflow-hidden ${
          isSidebarCollapsed ? "w-0 opacity-0 m-0" : "w-full lg:w-[45%] xl:w-[40%] opacity-100"
        }`}>
          <div className="w-[100%] min-w-[300px] space-y-6">
            <BannerConfig banners={banners} onChange={setBanners} />
            <EventAreasConfig sections={sections} onChange={setSections} />
          </div>
        </div>
        
        {/* Nút nổi mở/thu gọn thanh cài đặt */}
        <div className="absolute -left-3 top-6 z-10">
          <button
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            className="w-8 h-8 rounded-full bg-white dark:bg-[#1E1E20] border border-slate-200 dark:border-slate-700 shadow-md flex items-center justify-center text-slate-500 hover:text-blue-600 hover:scale-105 transition-all duration-300"
            title={isSidebarCollapsed ? t("Hiện thanh cài đặt") : t("Thu gọn thanh cài đặt")}
          >
            {isSidebarCollapsed ? <FiChevronRight className="w-4 h-4" /> : <FiChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <div className={`w-full ${isSidebarCollapsed ? "lg:w-full" : "lg:w-[55%] xl:w-[60%]"} hidden lg:block sticky top-6 transition-all duration-300`}>
          <HomepageLivePreview 
            banners={banners} 
            sections={sections} 
            isLoading={isLoading}
          />
        </div>
      </div>
    </div>
  );
}

export default HomepageConfig;