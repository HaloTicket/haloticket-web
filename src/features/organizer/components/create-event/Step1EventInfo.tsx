import React, { useRef, useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { createPortal } from "react-dom";
import {
  FiUploadCloud,
  FiMapPin,
  FiGlobe,
  FiBold,
  FiItalic,
  FiUnderline,
  FiList,
  FiImage,
  FiVideo,
  FiLock,
  FiUnlock,
  FiAlignLeft,
  FiAlignCenter,
  FiAlignRight,
  FiAlignJustify,
  FiChevronRight,
  FiCheckCircle,
  FiAlertCircle,
  FiTrash2,
  FiBookmark,
  FiSearch,
  FiPlus,
  FiX,
  FiUsers,
  FiCalendar
} from "react-icons/fi";
import type { Step1Errors } from "@/types/organizer";
import type { MyOrganizationItem } from "@/types/interaction";
import { eventApi, type EventApiData } from "@/services/eventApi";
import { mediaApi } from "@/services/mediaApi";
import { adminConfigApi } from "@/services/adminConfigApi";
import type { Category } from "@/types/adminConfig";
import { getAiErrorMessage } from "@/utils/aiErrors";
import { buildGeneratedDescription } from "./generatedContent";
import { type SystemVenue } from "@/utils/venueUtils";
import {
  DEFAULT_DESCRIPTION_TEMPLATE,
  buildImageMarkup,
  buildMediaEmbedMarkup,
  applyTextFormatToTextarea
} from "@/utils/editorUtils";

/** Props của bước 1 (thông tin sự kiện): giá trị và hàm cập nhật từng trường của form, lỗi kiểm tra, cờ đã điền sẵn thông tin ban tổ chức, hàm lưu nháp và hàm sang bước tiếp. */
interface Step1EventInfoProps {
  title: string;
  setTitle: (v: string) => void;
  category: string;
  setCategory: (v: string) => void;
  locationType: "offline" | "online";
  setLocationType: (v: "offline" | "online") => void;
  locationName: string;
  setLocationName: (v: string) => void;
  city: string;
  setCity: (v: string) => void;
  ward: string;
  setWard: (v: string) => void;
  address: string;
  setAddress: (v: string) => void;
  posterImage: string | null;
  setPosterImage: (v: string | null) => void;
  bannerImage: string | null;
  setBannerImage: (v: string | null) => void;
  description: string;
  setDescription: (v: string) => void;
  galleryImages?: string[];
  setGalleryImages?: React.Dispatch<React.SetStateAction<string[]>>;
  organizerName: string;
  setOrganizerName: (v: string) => void;
  organizerInfo: string;
  setOrganizerInfo: (v: string) => void;
  organizerLogo: string | null;
  setOrganizerLogo: (v: string | null) => void;
  myOrganizations?: MyOrganizationItem[];
  selectedOrganizerId?: string;
  onSelectOrganization?: (org: MyOrganizationItem) => void;
  errors: Step1Errors;
  isOrganizerPreFilled?: boolean;
  onSaveDraft?: () => void;
  onNext: () => void;
}

/**
 * Bước 1 của form tạo sự kiện: tải ảnh poster và banner, nhập tên, thể loại, hình thức và địa điểm (chọn địa điểm có sẵn hoặc khai báo mới, kiểm tra trùng lịch),
 * soạn mô tả bằng trình soạn thảo đơn giản (chèn ảnh, video, sinh nội dung bằng AI), thư viện ảnh và thông tin ban tổ chức.
 */
export const Step1EventInfo: React.FC<Step1EventInfoProps> = ({
  title,
  setTitle,
  category,
  setCategory,
  locationType,
  setLocationType,
  locationName,
  setLocationName,
  city,
  setCity,
  ward,
  setWard,
  address,
  setAddress,
  posterImage,
  setPosterImage,
  bannerImage,
  setBannerImage,
  description,
  setDescription,
  galleryImages = [],
  setGalleryImages,
  organizerName,
  setOrganizerName,
  organizerInfo,
  setOrganizerInfo,
  organizerLogo,
  setOrganizerLogo,
  myOrganizations = [],
  selectedOrganizerId = "",
  onSelectOrganization,
  errors,
  isOrganizerPreFilled = false,
  onSaveDraft,
  onNext
}) => {
  const { t } = useTranslation();
  const posterInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const modalUploadInputRef = useRef<HTMLInputElement>(null);
  const modalVideoInputRef = useRef<HTMLInputElement>(null);
  const cursorPositionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });

  const [selectedFormat, setSelectedFormat] = useState<string>("Paragraph");
  const [selectedColor, setSelectedColor] = useState<string>("#ffffff");
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  // trạng thái hộp thoại chèn hoặc sửa ảnh
  const [showImageModal, setShowImageModal] = useState(false);
  const [imageTab, setImageTab] = useState<"general" | "upload" | "gallery">("general");
  const [imageSource, setImageSource] = useState("");
  const [imageAlt, setImageAlt] = useState("");
  const [imageWidth, setImageWidth] = useState("");
  const [imageHeight, setImageHeight] = useState("");
  const [imageLockRatio, setImageLockRatio] = useState(true);
  const [imageRatio, setImageRatio] = useState<number | null>(null);

  // trạng thái hộp thoại chèn hoặc sửa media
  const [showMediaModal, setShowMediaModal] = useState(false);
  const [mediaTab, setMediaTab] = useState<"general" | "advanced">("general");
  const [mediaSource, setMediaSource] = useState("");
  const [mediaWidth, setMediaWidth] = useState("");
  const [mediaHeight, setMediaHeight] = useState("");
  const [mediaLockRatio, setMediaLockRatio] = useState(true);
  const [mediaRatio, setMediaRatio] = useState<number>(16 / 9);
  const [mediaAltSource, setMediaAltSource] = useState("");
  const [mediaPoster, setMediaPoster] = useState("");

  const [selectedGalleryPreview, setSelectedGalleryPreview] = useState<string | null>(null);

  const [venueCategory, setVenueCategory] = useState<"PUBLIC" | "PRIVATE">("PUBLIC");
  const [systemVenues, setSystemVenues] = useState<SystemVenue[]>([]);
  const [selectedVenue, setSelectedVenue] = useState<SystemVenue | null>(null);
  const [venueSearchQuery, setVenueSearchQuery] = useState("");
  const [isVenueDropdownOpen, setIsVenueDropdownOpen] = useState(false);

  const [showNewVenueModal, setShowNewVenueModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showAIGenerateModal, setShowAIGenerateModal] = useState(false);
  const [aiBulletPoints, setAiBulletPoints] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiGenerateError, setAiGenerateError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const [categoriesList, setCategoriesList] = useState<Category[]>([]);

  /** Hiện thông báo nổi trong 3 giây. */
  const showToast = (message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const newVenueFormTemplate = {
    name: "",
    city: "TP. Hồ Chí Minh",
    ward: "",
    address: "",
    capacity: 1000
  };
  const [newVenueForm, setNewVenueForm] = useState(newVenueFormTemplate);

  // nạp các sự kiện thật từ DB để suy ra danh sách địa điểm và các lịch đặt trùng
  useEffect(() => {
    let isMounted = true;

    /** Lấy danh mục và toàn bộ sự kiện, gom các sự kiện theo tên địa điểm thành danh sách địa điểm hệ thống kèm các lịch đang giữ chỗ. */
    const loadRealData = async () => {
      try {
        const realEvents = await eventApi.getAllEvents();
        const cats = await adminConfigApi.getCategories().catch(() => []);
        if (!isMounted) return;
        
        setCategoriesList(Array.isArray(cats) ? cats : (cats as { data?: Category[] } | null)?.data || []);

        if (Array.isArray(realEvents)) {
          const venueMap = new Map<string, SystemVenue>();

          // duyệt các sự kiện thật trong DB để trích và gom thông tin địa điểm
          realEvents.forEach((ev: EventApiData & Record<string, unknown>) => {
            if (!ev.locationName || !ev.locationName.trim()) return;

            const key = ev.locationName.toLowerCase().trim();
            const existing = venueMap.get(key);

            const status = String(ev.eventStatus || ev.status || "").toUpperCase();
            const approval = String(ev.eventApprovalStatus || ev.approvalStatus || "").toUpperCase();
            const isCompletedOrPublished = status === "COMPLETED" || status === "PUBLISHED" || approval === "APPROVED";

            // loại các sự kiện đã qua, đã hoàn tất, đã hủy hoặc bị từ chối để sự kiện hết hạn không giữ địa điểm một cách sai
            const evEndTime = ev.endTime ? new Date(ev.endTime).getTime() : (ev.startTime ? new Date(ev.startTime).getTime() + 4 * 3600000 : 0);
            const isPast = evEndTime > 0 && evEndTime < Date.now();
            const isCancelled = status === "CANCELLED" || status === "COMPLETED" || approval === "REJECTED";
            const isHoldingBooking = !isPast && !isCancelled;

            const bookingItem = {
              eventName: ev.title || t("Sự kiện"),
              organizer: (ev.organizer as { name?: string })?.name || (ev.author as string) || t("Ban Tổ Chức"),
              date: String(ev.datesSummary || (ev.startTime ? new Date(ev.startTime).toLocaleDateString("vi-VN") : t("Đã đặt chỗ"))),
              timeSlot: ev.startTime
                ? `${new Date(ev.startTime).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })} - ${ev.endTime ? new Date(ev.endTime).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "23:00"
                }`
                : "08:00 - 22:00",
              status: "CONFIRMED" as const
            };

            if (existing) {
              existing.eventsHosted += 1;
              if (isHoldingBooking) {
                const exists = existing.bookings.some((b) => b.eventName === bookingItem.eventName);
                if (!exists) {
                  existing.bookings.push(bookingItem);
                }
              }
              if (isCompletedOrPublished) {
                existing.verified = true;
              }
            } else {
              venueMap.set(key, {
                id: `v-db-${ev.id}`,
                name: ev.locationName,
                city: (ev.city as string) || "TP. Hồ Chí Minh",
                ward: (ev.ward as string) || "",
                address: (ev.address as string) || ev.locationName,
                capacity: 3000,
                verified: isCompletedOrPublished,
                eventsHosted: 1,
                bookings: isHoldingBooking ? [bookingItem] : []
              });
            }
          });

          setSystemVenues(Array.from(venueMap.values()));
        }
      } catch (err) {
        console.error("Failed to load real venues from DB", err);
      }
    };

    loadRealData();

    return () => {
      isMounted = false;
    };
  }, []);

  // điền sẵn mẫu mô tả nếu mô tả đang trống khi vào màn hình
  useEffect(() => {
    if (!description || !description.trim()) {
      setDescription(DEFAULT_DESCRIPTION_TEMPLATE);
    }
  }, [description, setDescription]);

  const filteredVenues = systemVenues.filter(
    (v) =>
      v.name.toLowerCase().includes((venueSearchQuery || locationName).toLowerCase()) ||
      v.address.toLowerCase().includes((venueSearchQuery || locationName).toLowerCase()) ||
      v.city.toLowerCase().includes((venueSearchQuery || locationName).toLowerCase())
  );

  /** Chọn một địa điểm hệ thống: điền tên, thành phố, phường và địa chỉ vào form rồi đóng danh sách gợi ý. */
  const handleSelectVenue = (venue: SystemVenue) => {
    setSelectedVenue(venue);
    setLocationName(venue.name);
    setCity(venue.city);
    setWard(venue.ward);
    setAddress(venue.address);
    setVenueSearchQuery(venue.name);
    setIsVenueDropdownOpen(false);
  };

  /** Tạo địa điểm mới từ form khai báo (cần tên và địa chỉ), thêm lên đầu danh sách, chọn luôn và đóng hộp thoại. */
  const handleCreateNewVenue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVenueForm.name.trim() || !newVenueForm.address.trim()) return;

    const created: SystemVenue = {
      id: `v-custom-${Date.now()}`,
      name: newVenueForm.name,
      city: newVenueForm.city,
      ward: newVenueForm.ward,
      address: newVenueForm.address,
      capacity: Number(newVenueForm.capacity) || 500,
      verified: false,
      eventsHosted: 0,
      bookings: []
    };

    setSystemVenues((prev) => [created, ...prev]);
    handleSelectVenue(created);
    setNewVenueForm({ name: "", city: "TP. Hồ Chí Minh", ward: "", address: "", capacity: 1000 });
    setShowNewVenueModal(false);
  };

  // tải ảnh lên dịch vụ media: hiện ngay bản xem trước cục bộ, sau đó tải lên S3 ở nền
  /** Xử lý chọn tệp ảnh: hiện ngay bản xem trước bằng blob, tải lên S3 rồi thay bằng địa chỉ thật; poster và banner cũng được thêm vào thư viện ảnh. Nếu tải lỗi thì giữ bản xem trước. */
  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (v: string | null) => void,
    folder: string = "events"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const tempUrl = URL.createObjectURL(file);
    setter(tempUrl);

    // tự động thêm poster dọc và banner ngang vào thư viện ảnh khi được chọn
    if (setter === setPosterImage || setter === setBannerImage) {
      if (setGalleryImages) {
        setGalleryImages((prev) => (prev.includes(tempUrl) ? prev : [...prev, tempUrl]));
      }
    }

    setIsUploadingImage(true);

    try {
      const res = await mediaApi.uploadImage(file, folder);
      if (res && res.imageUrl) {
        setter(res.imageUrl);
        if (setter === setPosterImage || setter === setBannerImage) {
          if (setGalleryImages) {
            setGalleryImages((prev) => prev.map((url) => (url === tempUrl ? res.imageUrl : url)));
          }
        }
      }
    } catch (err) {
      console.warn("S3 upload error, keeping temporary blob preview", err);
    }
    setIsUploadingImage(false);
    e.target.value = "";
  };

  // các hàm xử lý cho hộp thoại chèn hoặc sửa ảnh
  /** Đổi chiều rộng ảnh; nếu đang khóa tỷ lệ thì tính lại chiều cao. */
  const handleImageWidthChange = (val: string) => {
    setImageWidth(val);
    if (imageLockRatio && imageRatio && val && !isNaN(Number(val))) {
      setImageHeight(String(Math.round(Number(val) / imageRatio)));
    }
  };

  /** Đổi chiều cao ảnh; nếu đang khóa tỷ lệ thì tính lại chiều rộng. */
  const handleImageHeightChange = (val: string) => {
    setImageHeight(val);
    if (imageLockRatio && imageRatio && val && !isNaN(Number(val))) {
      setImageWidth(String(Math.round(Number(val) * imageRatio)));
    }
  };

  /** Tải ảnh chọn trong hộp thoại: xem trước ngay, đọc kích thước gốc để lấy tỷ lệ, tải lên S3 rồi thêm vào thư viện ảnh. */
  const handleModalImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const tempUrl = URL.createObjectURL(file);
    setImageSource(tempUrl);

    const img = new Image();
    img.onload = () => {
      setImageWidth(String(img.naturalWidth));
      setImageHeight(String(img.naturalHeight));
      if (img.naturalHeight > 0) {
        setImageRatio(img.naturalWidth / img.naturalHeight);
      }
    };
    img.src = tempUrl;
    setImageTab("general");

    setIsUploadingImage(true);
    try {
      const res = await mediaApi.uploadImage(file, "gallery");
      if (res && res.imageUrl) {
        setImageSource(res.imageUrl);
        if (setGalleryImages) {
          setGalleryImages((prev) => (prev.includes(res.imageUrl) ? prev : [...prev, res.imageUrl]));
        }
      }
    } catch (err) {
      console.warn("Upload image in modal failed, using blob preview", err);
    }
    setIsUploadingImage(false);
    e.target.value = "";
  };

  // tải video nhỏ (tối đa 20MB)
  /** Tải video trong hộp thoại media lên S3; từ chối video lớn hơn 20MB bằng thông báo lỗi. */
  const handleModalVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 20 * 1024 * 1024) {
      showToast(t("Dung lượng video không được vượt quá 20MB. Vui lòng chọn video ngắn/nhỏ hơn."), "error");
      e.target.value = "";
      return;
    }

    const tempUrl = URL.createObjectURL(file);
    setMediaSource(tempUrl);
    setIsUploadingImage(true);

    try {
      const res = await mediaApi.uploadVideo(file, "events");
      if (res && res.imageUrl) {
        setMediaSource(res.imageUrl);
        showToast(t("Tải video lên thành công!"), "success");
      }
    } catch (err) {
      console.warn("Upload video in modal failed, using blob preview", err);
    } finally {
      setIsUploadingImage(false);
      e.target.value = "";
    }
  };

  // chèn markdown hoặc HTML đúng vị trí con trỏ trong ô mô tả
  /** Chèn đoạn markup vào ô mô tả tại vị trí con trỏ (hoặc vùng đang chọn) rồi đặt lại con trỏ sau đoạn vừa chèn. */
  const insertAtCursor = (markup: string) => {
    const textarea = document.getElementById("event-description-textarea") as HTMLTextAreaElement | null;
    const start = textarea?.selectionStart ?? cursorPositionRef.current.start ?? description.length;
    const end = textarea?.selectionEnd ?? cursorPositionRef.current.end ?? description.length;
    const before = description.substring(0, start);
    const after = description.substring(end);
    const newContent = `${before}${markup}${after}`;
    setDescription(newContent);
    cursorPositionRef.current = { start: start + markup.length, end: start + markup.length };
    setTimeout(() => {
      if (textarea) {
        textarea.focus();
        textarea.setSelectionRange(start + markup.length, start + markup.length);
      }
    }, 50);
  };

  // tải lên và thêm nhiều ảnh trực tiếp vào thư viện ảnh, có xem trước ngay
  /** Xử lý chọn nhiều ảnh cho thư viện: thêm bản xem trước ngay rồi thay từng ảnh bằng địa chỉ S3 khi tải xong. */
  const handleInsertGalleryImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const tempMappings = files.map((file) => ({
      file,
      tempUrl: URL.createObjectURL(file)
    }));

    if (setGalleryImages) {
      setGalleryImages((prev) => [...prev, ...tempMappings.map((m) => m.tempUrl)]);
    }

    setIsUploadingImage(true);

    await Promise.all(
      tempMappings.map(async ({ file, tempUrl }) => {
        try {
          const res = await mediaApi.uploadImage(file, "gallery");
          if (res?.imageUrl && setGalleryImages) {
            setGalleryImages((prev) =>
              prev.map((url) => (url === tempUrl ? res.imageUrl : url))
            );
          }
        } catch (err) {
          console.warn("Upload image to gallery failed", err);
        }
      })
    );

    setIsUploadingImage(false);
    e.target.value = "";
  };

  /** Lưu hộp thoại ảnh: chèn thẻ ảnh vào mô tả và thêm ảnh vào thư viện; không có nguồn ảnh thì chỉ đóng hộp thoại. */
  const handleSaveImageModal = () => {
    if (!imageSource || !imageSource.trim()) {
      setShowImageModal(false);
      return;
    }
    const markup = buildImageMarkup({
      source: imageSource,
      alt: imageAlt,
      width: imageWidth,
      height: imageHeight
    });
    insertAtCursor(markup);
    if (setGalleryImages) {
      setGalleryImages((prev) => (prev.includes(imageSource.trim()) ? prev : [...prev, imageSource.trim()]));
    }
    setShowImageModal(false);
  };

  // các hàm xử lý cho hộp thoại chèn hoặc sửa media
  /** Đổi chiều rộng media; nếu đang khóa tỷ lệ thì tính lại chiều cao. */
  const handleMediaWidthChange = (val: string) => {
    setMediaWidth(val);
    if (mediaLockRatio && mediaRatio && val && !isNaN(Number(val))) {
      setMediaHeight(String(Math.round(Number(val) / mediaRatio)));
    }
  };

  /** Đổi chiều cao media; nếu khóa tỷ lệ thì tính lại chiều rộng, nếu không thì cập nhật tỷ lệ theo kích thước mới. */
  const handleMediaHeightChange = (val: string) => {
    setMediaHeight(val);
    if (mediaLockRatio && mediaRatio && val && !isNaN(Number(val))) {
      setMediaWidth(String(Math.round(Number(val) * mediaRatio)));
    } else if (val && !isNaN(Number(val)) && Number(val) > 0 && mediaWidth && !isNaN(Number(mediaWidth))) {
      setMediaRatio(Number(mediaWidth) / Number(val));
    }
  };

  /** Lưu hộp thoại media: chèn mã nhúng video vào mô tả; không có nguồn thì chỉ đóng hộp thoại. */
  const handleSaveMediaModal = () => {
    if (!mediaSource || !mediaSource.trim()) {
      setShowMediaModal(false);
      return;
    }
    const markup = buildMediaEmbedMarkup({
      source: mediaSource,
      width: mediaWidth,
      height: mediaHeight,
      altSource: mediaAltSource,
      poster: mediaPoster
    });
    insertAtCursor(markup);
    setShowMediaModal(false);
  };

  // hàm hỗ trợ định dạng văn bản trong ô mô tả
  /** Bọc phần văn bản đang chọn trong ô mô tả bằng tiền tố và hậu tố (mặc định hai bên giống nhau). */
  const applyTextFormat = (prefix: string, suffix: string = prefix) => {
    const updated = applyTextFormatToTextarea("event-description-textarea", description, prefix, suffix);
    setDescription(updated);
  };

  /** Gọi dịch vụ AI sinh nội dung mô tả từ tên sự kiện và các ý chính; thành công thì thay mô tả và đóng hộp thoại, thất bại thì hiện lỗi. */
  const handleGenerateDescription = async () => {
    if (!title) {
      showToast(t("Vui lòng nhập tên sự kiện trước khi sử dụng tính năng sinh nội dung AI."), "error");
      return;
    }
    if (!aiBulletPoints.trim()) {
      showToast(t("Vui lòng nhập một số ý chính (bullet points) về sự kiện."), "error");
      return;
    }

    setIsGenerating(true);
    setAiGenerateError(null);
    try {
      const { aiApi } = await import("@/services/aiApi");
      const res = await aiApi.generateEventContent(title, aiBulletPoints);
      const fullDesc = buildGeneratedDescription(res, t("Điều khoản & Quy định:"));
      if (fullDesc === null) {
        // phản hồi không có mô tả được coi là thất bại: tuyệt đối không đổi ô mô tả
        setAiGenerateError(getAiErrorMessage({ response: { status: 502, data: { code: "AI_GENERATION_FAILED" } } }));
        return;
      }
      setDescription(fullDesc);
      setShowAIGenerateModal(false);
      setAiBulletPoints("");
      showToast(t("Tạo nội dung tự động thành công!"), "success");
    } catch (err) {
      console.error("Lỗi khi sinh nội dung:", err);
      setAiGenerateError(getAiErrorMessage(err));
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300 relative">
      {/* Thông báo nổi */}
      {toast && (
        <div className={`fixed top-4 left-1/2 -translate-x-1/2 z-[9999] px-6 py-3 rounded-full shadow-lg text-sm font-bold animate-in fade-in slide-in-from-top-4 flex items-center gap-2 ${toast.type === "error" ? "bg-red-600 text-white" : "bg-emerald-600 text-white"}`}>
          {toast.type === "error" ? <FiAlertCircle className="w-5 h-5" /> : <FiCheckCircle className="w-5 h-5" />}
          {toast.message}
        </div>
      )}

      {/* Khu vực tải ảnh sự kiện */}
      <div className="app-bg-card border app-border rounded-2xl p-6 md:p-8 shadow-sm space-y-6">
        <div className="flex items-center justify-between border-b app-border pb-4">
          <h3 className="text-lg font-extrabold app-text-main flex items-center gap-2">
            <span className="text-blue-600 dark:text-blue-400 font-black">*</span>
            <span>{t("Upload hình ảnh sự kiện")}</span>
          </h3>
          <div className="flex items-center gap-3">
            {isUploadingImage && (
              <span className="text-xs font-bold text-blue-600 dark:text-blue-400 animate-pulse flex items-center gap-1">
                <FiUploadCloud className="w-4 h-4 animate-bounce" /> {t("Đang tải lên S3...")}
              </span>
            )}
            <span className="text-xs app-text-muted">{t("Định dạng JPG, PNG (Tối đa 5MB)")}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Ô tải poster tỷ lệ 3:4 */}
          <div className="md:col-span-5 flex flex-col space-y-2">
            <label className="text-xs font-bold app-text-main">
              {t("Ảnh sự kiện dọc (Khuyên dùng: 720 x 958 px)")}
            </label>
            <input
              type="file"
              ref={posterInputRef}
              accept="image/*"
              className="hidden"
              onChange={(e) => handleFileChange(e, setPosterImage)}
            />
            <div
              onClick={() => posterInputRef.current?.click()}
              className="relative aspect-[3/4] w-full rounded-2xl border-2 border-dashed app-border hover:border-blue-500 transition-colors app-bg-subnav flex flex-col items-center justify-center p-4 text-center cursor-pointer group overflow-hidden"
            >
              {posterImage ? (
                <div className="relative w-full h-full group">
                  <img src={posterImage} alt="Poster" className="w-full h-full object-cover rounded-xl" />
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        posterInputRef.current?.click();
                      }}
                      className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-md hover:bg-blue-700"
                    >
                      <FiUploadCloud className="w-3.5 h-3.5" />
                      <span>{t("Đổi ảnh")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPosterImage(null);
                      }}
                      className="px-3 py-1.5 bg-rose-600 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-md hover:bg-rose-700"
                    >
                      <FiTrash2 className="w-3.5 h-3.5" />
                      <span>{t("Xóa")}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="w-12 h-12 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                    <FiUploadCloud className="w-6 h-6" />
                  </div>
                  <span className="text-xs font-extrabold app-text-main mb-1">
                    {t("Thêm ảnh poster sự kiện")}
                  </span>
                  <span className="text-[11px] app-text-muted">{t("Kéo thả hoặc bấm để chọn ảnh")}</span>
                </>
              )}
            </div>
          </div>

          {/* Ô tải banner tỷ lệ 16:9 */}
          <div className="md:col-span-7 flex flex-col space-y-2">
            <label className="text-xs font-bold app-text-main">
              {t("Ảnh nền / Banner ngang (Khuyên dùng: 1280 x 720 px)")}
            </label>
            <input
              type="file"
              ref={bannerInputRef}
              accept="image/*"
              className="hidden"
              onChange={(e) => handleFileChange(e, setBannerImage)}
            />
            <div
              onClick={() => bannerInputRef.current?.click()}
              className="relative aspect-[16/9] w-full rounded-2xl border-2 border-dashed app-border hover:border-blue-500 transition-colors app-bg-subnav flex flex-col items-center justify-center p-6 text-center cursor-pointer group overflow-hidden"
            >
              {bannerImage ? (
                <div className="relative w-full h-full group">
                  <img src={bannerImage} alt="Banner" className="w-full h-full object-cover rounded-xl" />
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        bannerInputRef.current?.click();
                      }}
                      className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-md hover:bg-blue-700"
                    >
                      <FiUploadCloud className="w-3.5 h-3.5" />
                      <span>{t("Đổi ảnh")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setBannerImage(null);
                      }}
                      className="px-3 py-1.5 bg-rose-600 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-md hover:bg-rose-700"
                    >
                      <FiTrash2 className="w-3.5 h-3.5" />
                      <span>{t("Xóa")}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="w-12 h-12 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                    <FiUploadCloud className="w-6 h-6" />
                  </div>
                  <span className="text-xs font-extrabold app-text-main mb-1">
                    {t("Thêm ảnh nền Banner ngang")}
                  </span>
                  <span className="text-[11px] app-text-muted">{t("Hiển thị ở trang chi tiết & carousel chính")}</span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Khu vực thông tin chung */}
      <div className="app-bg-card border app-border rounded-2xl p-6 md:p-8 shadow-sm space-y-6">
        <h3 className="text-lg font-extrabold app-text-main border-b app-border pb-4">
          {t("Thông tin chung sự kiện")}
        </h3>

        {/* Tên sự kiện */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold app-text-main">
              <span className="text-rose-500 font-bold">*</span> {t("Tên sự kiện")}
            </label>
            <span className="text-[11px] app-text-muted">{title.length} / 100</span>
          </div>
          <input
            type="text"
            maxLength={100}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("Nhập tên sự kiện nổi bật...")}
            className={`w-full app-bg-subnav app-text-main placeholder-zinc-400 text-sm rounded-xl px-4 py-3 border ${errors.title ? "border-rose-500 ring-1 ring-rose-500" : "app-border"
              } focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium`}
          />
          {errors.title && (
            <p className="text-xs text-rose-500 font-bold mt-1 flex items-center gap-1">
              <FiAlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errors.title}</span>
            </p>
          )}
        </div>

        {/* Danh sách thể loại */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold app-text-main">
            <span className="text-rose-500 font-bold">*</span> {t("Thể loại sự kiện")}
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={`w-full app-bg-subnav app-text-main text-sm rounded-xl px-4 py-3 border ${errors.category ? "border-rose-500 ring-1 ring-rose-500" : "app-border"
              } focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold cursor-pointer`}
          >
            <option value="" disabled>{t("-- Chọn thể loại --")}</option>
            {categoriesList.filter(c => c.active && c.status !== "INACTIVE").map(cat => (
              <option key={cat.id} value={cat.name}>{cat.name}</option>
            ))}
            <option value="Khác">{t("Khác")}</option>
          </select>
          {errors.category && (
            <p className="text-xs text-rose-500 font-bold mt-1 flex items-center gap-1">
              <FiAlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errors.category}</span>
            </p>
          )}
        </div>

        {/* Địa điểm sự kiện */}
        <div className="space-y-4 pt-2">
          <label className="text-xs font-bold app-text-main block">
            <span className="text-rose-500 font-bold">*</span> {t("Hình thức tổ chức địa điểm")}
          </label>

          {/* Chọn trực tiếp hoặc trực tuyến */}
          <div className="inline-flex p-1 app-bg-subnav rounded-xl border app-border">
            <button
              type="button"
              onClick={() => setLocationType("offline")}
              className={`flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${locationType === "offline"
                ? "bg-blue-600 text-white shadow-xs"
                : "app-text-muted hover:app-text-main"
                }`}
            >
              <FiMapPin className="w-4 h-4" />
              <span>{t("Sự kiện Offline")}</span>
            </button>
            <button
              type="button"
              onClick={() => setLocationType("online")}
              className={`flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${locationType === "online"
                ? "bg-blue-600 text-white shadow-xs"
                : "app-text-muted hover:app-text-main"
                }`}
            >
              <FiGlobe className="w-4 h-4" />
              <span>{t("Sự kiện Online (Trực tuyến)")}</span>
            </button>
          </div>

          {locationType === "offline" && (
            <div className="space-y-4 pt-2">
              {/* Chọn loại địa điểm: công khai hoặc riêng */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setVenueCategory("PUBLIC")}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                    venueCategory === "PUBLIC"
                      ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                      : "app-bg-subnav app-text-muted app-border hover:app-text-main"
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <FiGlobe className="w-4 h-4" />
                    <span>{t("Địa điểm công cộng (Cho thuê công khai)")}</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setVenueCategory("PRIVATE")}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                    venueCategory === "PRIVATE"
                      ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                      : "app-bg-subnav app-text-muted app-border hover:app-text-main"
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <FiLock className="w-4 h-4" />
                    <span>{t("Địa điểm cá nhân (Địa điểm riêng Ban tổ chức)")}</span>
                  </span>
                </button>
              </div>

              {venueCategory === "PRIVATE" ? (
                /* Các trường nhập địa điểm riêng */
                <div className="p-5 rounded-2xl app-bg-subnav border app-border space-y-4 animate-in fade-in duration-200">
                  <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs font-medium space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <FiLock className="w-4 h-4 text-amber-600" />
                      <span>{t("Địa điểm cá nhân / Nội bộ ban tổ chức")}</span>
                    </p>
                    <p className="text-[11px] leading-relaxed">
                      {t("Địa điểm này thuộc sở hữu/sử dụng riêng của ban tổ chức, không mở cho bên ngoài thuê.")}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5 md:col-span-2">
                      <label className="text-xs font-bold app-text-main">
                        <span className="text-rose-500">*</span> {t("Tên địa điểm cá nhân")}
                      </label>
                      <input
                        type="text"
                        value={locationName}
                        onChange={(e) => setLocationName(e.target.value)}
                        placeholder={t("VD: Hội trường Halo Studio, Sân riêng BTC...")}
                        className="w-full app-bg-card app-text-main text-sm rounded-xl px-4 py-3 border app-border focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold app-text-main">{t("Tỉnh / Thành phố")}</label>
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder={t("TP. Hồ Chí Minh / Hà Nội...")}
                        className="w-full app-bg-card app-text-main text-sm rounded-xl px-4 py-3 border app-border focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold app-text-main">{t("Quận / Phường / Xã")}</label>
                      <input
                        type="text"
                        value={ward}
                        onChange={(e) => setWard(e.target.value)}
                        placeholder={t("Phường Bến Nghé / Quận 1...")}
                        className="w-full app-bg-card app-text-main text-sm rounded-xl px-4 py-3 border app-border focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
                      />
                    </div>

                    <div className="space-y-1.5 md:col-span-2">
                      <label className="text-xs font-bold app-text-main">
                        <span className="text-rose-500">*</span> {t("Địa chỉ chi tiết")}
                      </label>
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder={t("Số nhà, tên đường, khu vực...")}
                        className="w-full app-bg-card app-text-main text-sm rounded-xl px-4 py-3 border app-border focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                /* Chọn và tìm địa điểm công khai của hệ thống */
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold app-text-main flex items-center gap-1.5">
                        <span className="text-rose-500">*</span> {t("Chọn Địa điểm công cộng có sẵn:")}
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowNewVenueModal(true)}
                        className="text-xs font-extrabold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <FiPlus className="w-3.5 h-3.5" />
                        <span>{t("Khai báo địa điểm công cộng mới")}</span>
                      </button>
                    </div>

                    {/* Ô tìm kiếm và chọn kèm danh sách thả xuống */}
                    <div className="relative">
                      <div className="flex items-center gap-2 app-bg-subnav border app-border rounded-xl px-4 py-3 shadow-xs">
                        <FiSearch className="w-4 h-4 text-slate-400 shrink-0" />
                        <input
                          type="text"
                          value={venueSearchQuery || locationName}
                          onFocus={() => setIsVenueDropdownOpen(true)}
                          onChange={(e) => {
                            setVenueSearchQuery(e.target.value);
                            setLocationName(e.target.value);
                            setIsVenueDropdownOpen(true);
                          }}
                          placeholder={t("Tìm địa điểm có sẵn (Ví dụ: Mỹ Đình, Hòa Bình, Phú Thọ...)")}
                          className="w-full bg-transparent app-text-main text-sm focus:outline-none placeholder-slate-400 font-medium"
                        />
                        {locationName && (
                          <button
                            type="button"
                            onClick={() => {
                              setLocationName("");
                              setSelectedVenue(null);
                              setVenueSearchQuery("");
                            }}
                            className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                          >
                            <FiX className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Danh sách địa điểm của hệ thống */}
                      {isVenueDropdownOpen && (
                        <div className="absolute top-full left-0 right-0 mt-2 z-50 app-bg-card border app-border rounded-2xl shadow-2xl p-2 max-h-72 overflow-y-auto no-scrollbar space-y-1 animate-in fade-in zoom-in-95">
                          <div className="px-3 py-1.5 text-[10px] font-bold app-text-muted uppercase tracking-wider flex items-center justify-between border-b app-border pb-2">
                            <span>{t("Địa điểm tổ chức có sẵn")} ({filteredVenues.length})</span>
                            <button
                              type="button"
                              onClick={() => setIsVenueDropdownOpen(false)}
                              className="text-xs text-blue-600 hover:underline cursor-pointer"
                            >
                              {t("Đóng")}
                            </button>
                          </div>

                          {filteredVenues.length === 0 ? (
                            <div className="p-4 text-center space-y-2">
                              <p className="text-xs app-text-muted">{t("Không tìm thấy địa điểm phù hợp")}</p>
                              <button
                                type="button"
                                onClick={() => {
                                  setIsVenueDropdownOpen(false);
                                  setShowNewVenueModal(true);
                                }}
                                className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 cursor-pointer flex items-center justify-center gap-1 mx-auto"
                              >
                                <FiPlus className="w-3.5 h-3.5" />
                                <span>{t("Khai báo địa điểm mới ngay")}</span>
                              </button>
                            </div>
                          ) : (
                            filteredVenues.map((v) => (
                              <div
                                key={v.id}
                                onClick={() => handleSelectVenue(v)}
                                className="p-3 rounded-xl hover:bg-blue-50 dark:hover:bg-blue-950/40 border border-transparent hover:border-blue-200 dark:hover:border-blue-800 transition-all cursor-pointer space-y-1"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold app-text-main flex items-center gap-1.5">
                                    <FiMapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                    <span>{v.name}</span>
                                  </span>
                                  {v.verified ? (
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                                      <FiCheckCircle className="w-3 h-3" /> {t("Đã xác minh")}
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 text-[10px] font-bold border border-amber-200 dark:border-amber-800 flex items-center gap-1">
                                      <FiAlertCircle className="w-3 h-3 text-amber-500" /> {t("Chưa xác minh")}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] app-text-muted">{v.address}, {v.city}</p>
                                <div className="flex items-center gap-3 text-[10px] font-semibold text-slate-500 dark:text-slate-400 pt-0.5">
                                  <span className="flex items-center gap-1">
                                    <FiUsers className="w-3 h-3 text-indigo-500" /> {t("Sức chứa:")} {v.capacity.toLocaleString()} {t("khán giả")}
                                  </span>
                                  <span className="flex items-center gap-1">
                                    <FiCalendar className="w-3 h-3 text-amber-500" /> {v.eventsHosted} {t("sự kiện đã tổ chức")}
                                  </span>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>

                    {errors.locationName && (
                      <p className="text-xs text-rose-500 font-bold mt-1 flex items-center gap-1">
                        <FiAlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{errors.locationName}</span>
                      </p>
                    )}
                  </div>

                  {/* Khung thông tin địa điểm và cảnh báo trùng lịch */}
                  {selectedVenue && (
                    <div className="p-4 rounded-2xl app-bg-subnav border app-border space-y-3 animate-in fade-in duration-200">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b app-border pb-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <h4 className="text-xs font-bold app-text-main flex items-center gap-1.5">
                              <FiBookmark className="w-4 h-4 text-blue-600" />
                              <span>{selectedVenue.name}</span>
                            </h4>
                            {selectedVenue.verified ? (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold border border-emerald-200 dark:border-emerald-800">
                                {t("Đã xác thực")}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 text-[10px] font-bold border border-amber-200 dark:border-amber-800">
                                {t("Địa điểm do BTC khai báo")}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] app-text-muted">
                            {selectedVenue.address}, {selectedVenue.ward}, {selectedVenue.city}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 text-xs font-semibold">
                          <span className="px-2.5 py-1 rounded-lg app-bg-card border app-border text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                            <FiUsers className="w-3.5 h-3.5 text-indigo-500" />
                            <span>{t("Sức chứa:")} {selectedVenue.capacity.toLocaleString()} {t("ghế")}</span>
                          </span>
                        </div>
                      </div>

                      {/* Nhãn kiểm tra trùng lịch theo thời gian thực */}
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-xl app-bg-card border app-border">
                        <div className="flex items-start gap-2.5">
                          {selectedVenue.bookings.length > 0 ? (
                            <div className="p-1.5 rounded-lg bg-amber-100 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400 shrink-0">
                              <FiAlertCircle className="w-4 h-4" />
                            </div>
                          ) : (
                            <div className="p-1.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 shrink-0">
                              <FiCheckCircle className="w-4 h-4" />
                            </div>
                          )}
                          <div>
                            <h5 className="text-xs font-bold app-text-main flex items-center gap-1.5">
                              <span>{t("Trạng thái Lịch tổ chức tại Địa điểm:")}</span>
                              {selectedVenue.bookings.length > 0 ? (
                                <span className="text-amber-600 dark:text-amber-400">{t("Đã có")} {selectedVenue.bookings.length} {t("sự kiện đăng ký giữ chỗ")}</span>
                              ) : (
                                <span className="text-emerald-600 dark:text-emerald-400">{t("Sẵn sàng (Chưa có lịch trùng)")}</span>
                              )}
                            </h5>
                            <p className="text-[11px] app-text-muted mt-0.5">
                              {selectedVenue.bookings.length > 0
                                ? t("Hệ thống khuyến nghị đối soát lịch để tránh trùng thời gian tổ chức với BTC khác.")
                                : t("Địa điểm chưa bị giữ chỗ. Sự kiện của bạn đủ điều kiện duyệt tự động nhanh.")}
                            </p>
                          </div>
                        </div>

                        {selectedVenue.bookings.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowScheduleModal(true)}
                            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-lg transition-all shrink-0 cursor-pointer flex items-center gap-1.5 justify-center"
                          >
                            <FiCalendar className="w-3.5 h-3.5" />
                            <span>{t("Xem lịch đăng ký")}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

              {/* Lưới nhập địa chỉ chi tiết */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold app-text-main">
                      <span className="text-rose-500">*</span> {t("Tỉnh/Thành phố")}
                    </label>
                    {selectedVenue && (
                      <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1">
                        <FiLock className="w-3 h-3" /> {t("Tự động khóa theo địa điểm")}
                      </span>
                    )}
                  </div>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    disabled={!!selectedVenue}
                    className={`w-full app-bg-subnav app-text-main text-sm rounded-xl px-4 py-3 border ${errors.city ? "border-rose-500 ring-1 ring-rose-500" : "app-border"
                      } cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed`}
                  >
                    <option value="TP. Hồ Chí Minh">TP. Hồ Chí Minh</option>
                    <option value="Hà Nội">Hà Nội</option>
                    <option value="Đà Nẵng">Đà Nẵng</option>
                    <option value="Cần Thơ">Cần Thơ</option>
                    <option value="Hải Phòng">Hải Phòng</option>
                  </select>
                  {errors.city && (
                    <p className="text-xs text-rose-500 font-bold mt-1 flex items-center gap-1">
                      <FiAlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{errors.city}</span>
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold app-text-main">{t("Phường/Xã")}</label>
                    {selectedVenue && (
                      <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1">
                        <FiLock className="w-3 h-3" /> {t("Đã cố định")}
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={ward}
                    onChange={(e) => setWard(e.target.value)}
                    disabled={!!selectedVenue}
                    placeholder={t("Nhập Phường/Xã...")}
                    className="w-full app-bg-subnav app-text-main text-sm rounded-xl px-4 py-3 border app-border disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                </div>

                <div className="space-y-1 md:col-span-2">
                  <div className="flex justify-between text-xs font-bold app-text-main">
                    <span className="flex items-center gap-1.5">
                      <span className="text-rose-500">*</span> {t("Số nhà, tên đường")}
                      {selectedVenue && (
                        <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1 ml-1">
                          <FiLock className="w-3 h-3" /> {t("Đã cố định theo địa điểm")}
                        </span>
                      )}
                    </span>
                    <span className="text-[11px] app-text-muted">{address.length} / 80</span>
                  </div>
                  <input
                    type="text"
                    maxLength={80}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    disabled={!!selectedVenue}
                    placeholder={t("Ví dụ: 240 Đường 3/2, Phường 12...")}
                    className={`w-full app-bg-subnav app-text-main text-sm rounded-xl px-4 py-3 border ${errors.address ? "border-rose-500 ring-1 ring-rose-500" : "app-border"
                      } disabled:opacity-60 disabled:cursor-not-allowed`}
                  />
                  {errors.address && (
                    <p className="text-xs text-rose-500 font-bold mt-1 flex items-center gap-1">
                      <FiAlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{errors.address}</span>
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  </div>

      {/* Khu vực mô tả sự kiện (soạn thảo văn bản) */}
      <div className="app-bg-card border app-border rounded-2xl p-6 md:p-8 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b app-border pb-3">
          <h3 className="text-lg font-extrabold app-text-main">
            <span className="text-rose-500 font-bold">*</span> {t("Mô tả chi tiết nội dung sự kiện")}
          </h3>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowAIGenerateModal(true)}
              className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/40 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 transition-all cursor-pointer flex items-center gap-1"
            >
              <span>{t("Trợ lý AI Soạn thảo")}</span>
            </button>
            <button
              type="button"
              onClick={() => setDescription(DEFAULT_DESCRIPTION_TEMPLATE)}
              className="text-xs font-extrabold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer flex items-center gap-1"
            >
              <FiBookmark className="w-3.5 h-3.5" />
              <span>{t("Tải văn bản mẫu")}</span>
            </button>
          </div>
        </div>

        {/* Thanh công cụ định dạng văn bản */}
        <div className="flex flex-wrap items-center gap-2 p-2 app-bg-subnav border app-border rounded-xl">
          {/* Chọn kiểu đoạn văn */}
          <select
            value={selectedFormat}
            onChange={(e) => {
              setSelectedFormat(e.target.value);
              const val = e.target.value;
              if (val === "Heading 1") applyTextFormat("# ", "");
              else if (val === "Heading 2") applyTextFormat("## ", "");
              else if (val === "Heading 3") applyTextFormat("### ", "");
            }}
            className="app-bg-card app-text-main text-xs font-bold px-3 py-1.5 rounded-lg border app-border focus:outline-none cursor-pointer"
          >
            <option value="Paragraph">Paragraph</option>
            <option value="Heading 1">Heading 1</option>
            <option value="Heading 2">Heading 2</option>
            <option value="Heading 3">Heading 3</option>
          </select>

          {/* Bảng màu */}
          <div className="flex items-center gap-1.5 px-2 border-r app-border">
            <button
              type="button"
              onClick={() => {
                setSelectedColor("#ffffff");
                applyTextFormat('<span style="color: #ffffff">', '</span>');
              }}
              className={`w-5 h-5 rounded-md bg-white border border-slate-400 hover:scale-110 transition-transform ${selectedColor === "#ffffff" ? "ring-2 ring-blue-500" : ""}`}
              title={t("Màu Trắng")}
            />
            <button
              type="button"
              onClick={() => {
                setSelectedColor("#22c55e");
                applyTextFormat('<span style="color: #22c55e">', '</span>');
              }}
              className={`w-5 h-5 rounded-md bg-emerald-500 hover:scale-110 transition-transform ${selectedColor === "#22c55e" ? "ring-2 ring-blue-500" : ""}`}
              title={t("Màu Xanh Lá")}
            />
            <button
              type="button"
              onClick={() => {
                setSelectedColor("#ef4444");
                applyTextFormat('<span style="color: #ef4444">', '</span>');
              }}
              className={`w-5 h-5 rounded-md bg-rose-500 hover:scale-110 transition-transform ${selectedColor === "#ef4444" ? "ring-2 ring-blue-500" : ""}`}
              title={t("Màu Đỏ")}
            />
            <button
              type="button"
              onClick={() => {
                setSelectedColor("#eab308");
                applyTextFormat('<span style="color: #eab308">', '</span>');
              }}
              className={`w-5 h-5 rounded-md bg-amber-400 hover:scale-110 transition-transform ${selectedColor === "#eab308" ? "ring-2 ring-blue-500" : ""}`}
              title={t("Màu Vàng")}
            />
          </div>

          {/* Định dạng: đậm, nghiêng, gạch chân */}
          <div className="flex items-center gap-1 px-2 border-r app-border">
            <button
              type="button"
              onClick={() => applyTextFormat("**", "**")}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-xs font-black app-text-main cursor-pointer"
              title={t("In đậm (Bold)")}
            >
              <FiBold className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => applyTextFormat("*", "*")}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-xs font-black app-text-main cursor-pointer"
              title={t("In nghiêng (Italic)")}
            >
              <FiItalic className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => applyTextFormat("<u>", "</u>")}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-xs font-black app-text-main cursor-pointer"
              title={t("Gạch chân (Underline)")}
            >
              <FiUnderline className="w-4 h-4" />
            </button>
          </div>

          {/* Căn lề */}
          <div className="flex items-center gap-1 px-2 border-r app-border">
            <button
              type="button"
              onClick={() => applyTextFormat('<div align="left">\n', '\n</div>')}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-xs font-bold app-text-main cursor-pointer"
              title={t("Căn trái")}
            >
              <FiAlignLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => applyTextFormat('<div align="center">\n', '\n</div>')}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-xs font-bold app-text-main cursor-pointer"
              title={t("Căn giữa")}
            >
              <FiAlignCenter className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => applyTextFormat('<div align="right">\n', '\n</div>')}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-xs font-bold app-text-main cursor-pointer"
              title={t("Căn phải")}
            >
              <FiAlignRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => applyTextFormat('<div align="justify">\n', '\n</div>')}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-xs font-bold app-text-main cursor-pointer"
              title={t("Căn đều")}
            >
              <FiAlignJustify className="w-4 h-4" />
            </button>
          </div>

          {/* Danh sách */}
          <div className="flex items-center gap-1 px-2 border-r app-border">
            <button
              type="button"
              onClick={() => applyTextFormat("\n• ", "")}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-xs font-bold app-text-main cursor-pointer"
              title={t("Danh sách dấu đầu dòng")}
            >
              <FiList className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => applyTextFormat("\n1. ", "")}
              className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-xs font-extrabold app-text-main cursor-pointer"
              title={t("Danh sách có đánh số")}
            >
              <span className="text-xs font-bold font-mono">1.</span>
            </button>
          </div>

          {/* Đính kèm media: ảnh và video */}
          <div className="flex items-center gap-1.5 pl-1">
            {/* Nút chèn ảnh kèm tooltip */}
            <div className="relative group">
              <button
                type="button"
                onClick={() => {
                  setImageSource("");
                  setImageAlt("");
                  setImageWidth("");
                  setImageHeight("");
                  setImageTab("general");
                  setShowImageModal(true);
                }}
                className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                aria-label="Insert/edit image"
              >
                <FiImage className="w-4 h-4" />
              </button>
              <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 hidden group-hover:flex flex-col items-center z-30 pointer-events-none">
                <div className="bg-[#1e293b] text-white text-[11px] font-medium px-2.5 py-1 rounded-md shadow-xl border border-slate-700 whitespace-nowrap">
                  Insert/edit image
                </div>
              </div>
            </div>

            {/* Nút chèn media/video kèm tooltip */}
            <div className="relative group">
              <button
                type="button"
                onClick={() => {
                  setMediaSource("");
                  setMediaWidth("");
                  setMediaHeight("");
                  setMediaAltSource("");
                  setMediaPoster("");
                  setMediaTab("general");
                  setShowMediaModal(true);
                }}
                className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                aria-label="Insert/edit media"
              >
                <FiVideo className="w-4 h-4" />
              </button>
              <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 hidden group-hover:flex flex-col items-center z-30 pointer-events-none">
                <div className="bg-[#1e293b] text-white text-[11px] font-medium px-2.5 py-1 rounded-md shadow-xl border border-slate-700 whitespace-nowrap">
                  Insert/edit media
                </div>
              </div>
            </div>
          </div>
        </div>

        <textarea
          id="event-description-textarea"
          rows={12}
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            cursorPositionRef.current = { start: e.target.selectionStart, end: e.target.selectionEnd };
          }}
          onSelect={(e) => {
            cursorPositionRef.current = { start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd };
          }}
          onClick={(e) => {
            cursorPositionRef.current = { start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd };
          }}
          onKeyUp={(e) => {
            cursorPositionRef.current = { start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd };
          }}
          className={`w-full app-bg-subnav app-text-main text-sm rounded-xl p-4 border ${errors.description ? "border-rose-500 ring-1 ring-rose-500" : "app-border"
            } focus:outline-none focus:ring-1 focus:ring-blue-500 font-sans leading-relaxed`}
        />
        {errors.description && (
          <p className="text-xs text-rose-500 font-bold mt-1 flex items-center gap-1">
            <FiAlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{errors.description}</span>
          </p>
        )}

        {/* Khu vực xem trước và quản lý thư viện ảnh */}
        <div className="pt-4 border-t app-border space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold app-text-main flex items-center gap-2">
              <FiImage className="w-4 h-4 text-blue-600" />
              <span>{t("Bộ sưu tập ảnh sự kiện")} ({galleryImages.length} {t("ảnh")})</span>
            </label>
            <input
              type="file"
              ref={galleryInputRef}
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleInsertGalleryImage}
            />
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="text-xs font-extrabold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <FiPlus className="w-3.5 h-3.5" />
              <span>{t("Thêm ảnh vào Gallery")}</span>
            </button>
          </div>

          {galleryImages.length === 0 ? (
            <div className="p-4 rounded-xl app-bg-subnav border app-border text-center">
              <p className="text-xs app-text-muted">{t("Chưa có ảnh gallery nào. Poster, banner hoặc ảnh bạn tải lên sẽ tự động có mặt tại đây để tái sử dụng.")}</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
              {galleryImages.map((imgUrl, idx) => (
                <div key={idx} className="relative group aspect-square rounded-xl overflow-hidden border app-border app-bg-subnav shadow-xs">
                  <img src={imgUrl} alt={`Gallery ${idx + 1}`} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5 p-1">
                    <button
                      type="button"
                      onClick={() => setSelectedGalleryPreview(imgUrl)}
                      className="p-1.5 bg-slate-700/80 text-white rounded-lg hover:bg-slate-600 transition-colors shadow-md text-xs"
                      title={t("Xem ảnh lớn")}
                    >
                      <FiSearch className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        insertAtCursor(buildImageMarkup({ source: imgUrl, alt: `Gallery image ${idx + 1}` }));
                        showToast(t("Đã chèn ảnh vào vị trí con trỏ trong mô tả!"));
                      }}
                      className="p-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-md text-xs"
                      title={t("Chèn ảnh này vào mô tả sự kiện")}
                    >
                      <FiPlus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (setGalleryImages) {
                          setGalleryImages((prev) => prev.filter((_, i) => i !== idx));
                        }
                      }}
                      className="p-1.5 bg-rose-600 text-white rounded-lg hover:bg-rose-700 transition-colors shadow-md"
                      title={t("Xóa vĩnh viễn khỏi Gallery")}
                    >
                      <FiTrash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Hộp thoại xem ảnh thư viện cỡ đầy đủ */}
          {selectedGalleryPreview && (
            <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
              <div className="relative max-w-4xl max-h-[90vh] flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => setSelectedGalleryPreview(null)}
                  className="absolute -top-10 right-0 p-1.5 bg-white/20 hover:bg-white/40 text-white rounded-full transition-colors cursor-pointer"
                >
                  <FiX className="w-6 h-6" />
                </button>
                <img
                  src={selectedGalleryPreview}
                  alt="Gallery Preview"
                  className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl border app-border"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Khu vực thông tin ban tổ chức */}
      <div className="app-bg-card border app-border rounded-2xl p-6 md:p-8 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b app-border pb-4">
          <h3 className="text-lg font-extrabold app-text-main">
            {t("Thông tin Ban Tổ Chức (BTC)")}
          </h3>
          {isOrganizerPreFilled && (
            <span className="px-3 py-1 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-bold text-xs rounded-full border border-blue-200 dark:border-blue-800 flex items-center gap-1.5">
              <FiCheckCircle className="w-3.5 h-3.5" />
              <span>{t("Đã tự động tải từ hồ sơ Ban tổ chức của bạn")}</span>
            </span>
          )}
        </div>

        {myOrganizations.length > 0 && onSelectOrganization && (
          <div className="space-y-1.5">
            <label htmlFor="select-event-organizer" className="text-xs font-bold app-text-main block">
              {t("Ban tổ chức phụ trách sự kiện")}
            </label>
            <select
              id="select-event-organizer"
              value={selectedOrganizerId}
              onChange={(e) => {
                const chosen = myOrganizations.find((o) => o.id === e.target.value);
                if (chosen) onSelectOrganization(chosen);
              }}
              className="w-full app-bg-subnav app-text-main text-sm font-semibold rounded-xl px-4 py-2.5 border app-border"
            >
              <option value="">{t("— Chọn Ban tổ chức —")}</option>
              {myOrganizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name} ({org.role})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Tải logo */}
          <div className="md:col-span-4 space-y-2">
            <label className="text-xs font-bold app-text-main">{t("Logo Ban Tổ Chức (275 x 275 px)")}</label>
            <input
              type="file"
              ref={logoInputRef}
              accept="image/*"
              className="hidden"
              onChange={(e) => handleFileChange(e, setOrganizerLogo)}
            />
            <div
              onClick={() => logoInputRef.current?.click()}
              className="relative w-36 h-36 rounded-2xl border-2 border-dashed app-border hover:border-blue-500 app-bg-subnav flex flex-col items-center justify-center p-3 text-center cursor-pointer overflow-hidden group"
            >
              {organizerLogo ? (
                <div className="relative w-full h-full group">
                  <img src={organizerLogo} alt="Logo" className="w-full h-full object-cover rounded-xl" />
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        logoInputRef.current?.click();
                      }}
                      className="p-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 shadow-sm"
                      title={t("Đổi logo")}
                    >
                      <FiUploadCloud className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOrganizerLogo(null);
                      }}
                      className="p-1.5 bg-rose-600 text-white rounded-lg hover:bg-rose-700 shadow-sm"
                      title={t("Xóa logo")}
                    >
                      <FiTrash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <FiUploadCloud className="w-6 h-6 text-blue-600 dark:text-blue-400 mb-1 group-hover:scale-110 transition-transform" />
                  <span className="text-[11px] font-bold app-text-main">{t("Thêm logo BTC")}</span>
                </>
              )}
            </div>
          </div>

          {/* Tên và mô tả ban tổ chức */}
          <div className="md:col-span-8 space-y-4">
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-bold app-text-main">
                <span><span className="text-rose-500">*</span> {t("Tên Ban Tổ Chức")}</span>
                <span className="text-[11px] app-text-muted">{organizerName.length} / 80</span>
              </div>
              <input
                type="text"
                maxLength={80}
                value={organizerName}
                onChange={(e) => setOrganizerName(e.target.value)}
                placeholder={t("Nhập tên công ty hoặc thương hiệu BTC...")}
                className={`w-full app-bg-subnav app-text-main text-sm rounded-xl px-4 py-3 border ${errors.organizerName ? "border-rose-500 ring-1 ring-rose-500" : "app-border"
                  }`}
              />
              {errors.organizerName && (
                <p className="text-xs text-rose-500 font-bold mt-1 flex items-center gap-1">
                  <FiAlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.organizerName}</span>
                </p>
              )}
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs font-bold app-text-main">
                <span>{t("Thông tin mô tả Ban Tổ Chức")}</span>
                <span className="text-[11px] app-text-muted">{organizerInfo.length} / 500</span>
              </div>
              <textarea
                rows={3}
                maxLength={500}
                value={organizerInfo}
                onChange={(e) => setOrganizerInfo(e.target.value)}
                placeholder={t("Giới thiệu uy tín & kinh nghiệm của Ban tổ chức...")}
                className={`w-full app-bg-subnav app-text-main text-sm rounded-xl p-4 border ${errors.organizerInfo ? "border-rose-500 ring-1 ring-rose-500" : "app-border"
                  }`}
              />
              {errors.organizerInfo && (
                <p className="text-xs text-rose-500 font-bold mt-1 flex items-center gap-1">
                  <FiAlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.organizerInfo}</span>
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Hộp thoại 1: khai báo địa điểm mới */}
      {showNewVenueModal && createPortal(
        <div className="fixed inset-0 min-h-screen w-screen z-[99999] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="app-bg-card border app-border rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b app-border pb-3">
              <h3 className="text-sm font-extrabold app-text-main flex items-center gap-2">
                <FiPlus className="w-4 h-4 text-blue-600" />
                <span>{t("Khai báo Địa điểm Tổ chức Mới")}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowNewVenueModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateNewVenue} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold app-text-main">
                  <span className="text-rose-500">*</span> {t("Tên địa điểm mới")}
                </label>
                <input
                  type="text"
                  required
                  value={newVenueForm.name}
                  onChange={(e) => setNewVenueForm({ ...newVenueForm, name: e.target.value })}
                  placeholder={t("Ví dụ: Phim trường CityLand, Sân khấu Outdoor ABC...")}
                  className="w-full app-bg-subnav app-text-main text-xs rounded-xl px-3.5 py-2.5 border app-border"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold app-text-main">{t("Tỉnh/Thành phố")}</label>
                  <select
                    value={newVenueForm.city}
                    onChange={(e) => setNewVenueForm({ ...newVenueForm, city: e.target.value })}
                    className="w-full app-bg-subnav app-text-main text-xs rounded-xl px-3 py-2 border app-border"
                  >
                    <option value="TP. Hồ Chí Minh">TP. Hồ Chí Minh</option>
                    <option value="Hà Nội">Hà Nội</option>
                    <option value="Đà Nẵng">Đà Nẵng</option>
                    <option value="Cần Thơ">Cần Thơ</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold app-text-main">{t("Phường/Xã")}</label>
                  <input
                    type="text"
                    value={newVenueForm.ward}
                    onChange={(e) => setNewVenueForm({ ...newVenueForm, ward: e.target.value })}
                    placeholder={t("Phường/Xã...")}
                    className="w-full app-bg-subnav app-text-main text-xs rounded-xl px-3 py-2 border app-border"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold app-text-main">
                  <span className="text-rose-500">*</span> {t("Số nhà, tên đường")}
                </label>
                <input
                  type="text"
                  required
                  value={newVenueForm.address}
                  onChange={(e) => setNewVenueForm({ ...newVenueForm, address: e.target.value })}
                  placeholder={t("Số nhà, tên đường chi tiết...")}
                  className="w-full app-bg-subnav app-text-main text-xs rounded-xl px-3.5 py-2.5 border app-border"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold app-text-main">{t("Sức chứa ước tính (khán giả)")}</label>
                <input
                  type="number"
                  min={50}
                  value={newVenueForm.capacity}
                  onChange={(e) => setNewVenueForm({ ...newVenueForm, capacity: Number(e.target.value) })}
                  className="w-full app-bg-subnav app-text-main text-xs rounded-xl px-3.5 py-2.5 border app-border"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewVenueModal(false)}
                  className="px-4 py-2 app-bg-subnav app-text-main font-bold text-xs rounded-xl border app-border"
                >
                  {t("Hủy bỏ")}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs"
                >
                  {t("Lưu & Chọn địa điểm")}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Hộp thoại 2: lịch đặt sự kiện tại địa điểm */}
      {showScheduleModal && selectedVenue && createPortal(
        <div className="fixed inset-0 min-h-screen w-screen z-[99999] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="app-bg-card border app-border rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b app-border pb-3">
              <div className="space-y-0.5">
                <h3 className="text-sm font-extrabold app-text-main flex items-center gap-2">
                  <FiCalendar className="w-4 h-4 text-amber-500" />
                  <span>{t("Lịch Sự kiện đã giữ chỗ tại địa điểm")}</span>
                </h3>
                <p className="text-[11px] app-text-muted">{selectedVenue.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 max-h-72 overflow-y-auto no-scrollbar">
              {selectedVenue.bookings.map((b, idx: number) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl app-bg-subnav border app-border space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between font-bold app-text-main">
                    <span>{b.eventName}</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 text-[10px]">
                      {b.status === "CONFIRMED" ? t("Đã giữ chỗ") : t("Đang chờ duyệt")}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-[11px] app-text-muted">
                    <span className="flex items-center gap-1 font-mono font-medium">
                      <FiCalendar className="w-3 h-3 text-blue-500" /> {b.date} ({b.timeSlot})
                    </span>
                    <span className="flex items-center gap-1">
                      <FiUsers className="w-3 h-3 text-purple-500" /> BTC: {b.organizer}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2 text-right">
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="px-5 py-2 bg-blue-600 text-white font-bold text-xs rounded-xl shadow-xs"
              >
                {t("Đã hiểu")}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Hộp thoại chèn hoặc sửa ảnh (theo token thiết kế của ứng dụng, có chọn từ thư viện) */}
      {showImageModal && createPortal(
        <div className="fixed inset-0 min-h-screen w-screen z-[99999] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="app-bg-card app-text-main border app-border rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5 animate-in zoom-in-95">
            {/* Đầu hộp thoại */}
            <div className="flex items-center justify-between border-b app-border pb-3">
              <h3 className="text-base font-bold app-text-main flex items-center gap-2">
                <FiImage className="w-4 h-4 text-blue-500" />
                <span>{t("Chèn / Chỉnh sửa hình ảnh (Insert/Edit Image)")}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowImageModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer text-lg p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            {/* Nội dung hộp thoại */}
            <div className="grid grid-cols-12 gap-5 min-h-[220px]">
              {/* Các tab bên trái */}
              <div className="col-span-3 border-r app-border pr-3 space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => setImageTab("general")}
                  className={`w-full text-left py-1.5 px-2 rounded-lg text-xs font-bold transition-all ${
                    imageTab === "general"
                      ? "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400"
                      : "app-text-muted hover:app-text-main hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {t("Thông tin")}
                </button>
                <button
                  type="button"
                  onClick={() => setImageTab("upload")}
                  className={`w-full text-left py-1.5 px-2 rounded-lg text-xs font-bold transition-all ${
                    imageTab === "upload"
                      ? "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400"
                      : "app-text-muted hover:app-text-main hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {t("Tải ảnh lên")}
                </button>
                <button
                  type="button"
                  onClick={() => setImageTab("gallery")}
                  className={`w-full text-left py-1.5 px-2 rounded-lg text-xs font-bold transition-all ${
                    imageTab === "gallery"
                      ? "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400"
                      : "app-text-muted hover:app-text-main hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {t("Từ Gallery")} ({galleryImages.length})
                </button>
              </div>

              {/* Các trường nhập bên phải */}
              <div className="col-span-9 pl-4 space-y-4">
                {imageTab === "general" ? (
                  <>
                    <div className="space-y-1">
                      <label className="text-xs font-bold app-text-muted block">{t("Đường dẫn hình ảnh (Source URL)")}</label>
                      <input
                        type="text"
                        value={imageSource}
                        onChange={(e) => setImageSource(e.target.value)}
                        placeholder="https://..."
                        className="w-full app-bg-subnav app-text-main text-xs rounded-xl px-3 py-2 border app-border focus:border-blue-500 outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold app-text-muted block">{t("Mô tả thay thế (Alt text)")}</label>
                      <input
                        type="text"
                        value={imageAlt}
                        onChange={(e) => setImageAlt(e.target.value)}
                        placeholder={t("Mô tả hình ảnh...")}
                        className="w-full app-bg-subnav app-text-main text-xs rounded-xl px-3 py-2 border app-border focus:border-blue-500 outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-12 gap-3 items-end">
                      <div className="col-span-5 space-y-1">
                        <label className="text-xs font-bold app-text-muted block">{t("Chiều rộng (px)")}</label>
                        <input
                          type="text"
                          value={imageWidth}
                          onChange={(e) => handleImageWidthChange(e.target.value)}
                          placeholder="Auto / 800"
                          className="w-full app-bg-subnav app-text-main text-xs rounded-xl px-3 py-2 border app-border focus:border-blue-500 outline-none"
                        />
                      </div>
                      <div className="col-span-5 space-y-1">
                        <label className="text-xs font-bold app-text-muted block">{t("Chiều cao (px)")}</label>
                        <input
                          type="text"
                          value={imageHeight}
                          onChange={(e) => handleImageHeightChange(e.target.value)}
                          placeholder="Auto"
                          className="w-full app-bg-subnav app-text-main text-xs rounded-xl px-3 py-2 border app-border focus:border-blue-500 outline-none"
                        />
                      </div>
                      <div className="col-span-2 pb-0.5">
                        <button
                          type="button"
                          onClick={() => setImageLockRatio(!imageLockRatio)}
                          className={`w-full py-2 app-bg-subnav border ${imageLockRatio ? "border-blue-500 text-blue-500" : "app-border app-text-muted"
                            } rounded-xl flex items-center justify-center cursor-pointer transition-colors`}
                          title={imageLockRatio ? t("Đang khóa tỉ lệ khung hình") : t("Mở khóa tỉ lệ khung hình")}
                        >
                          {imageLockRatio ? <FiLock className="w-4 h-4" /> : <FiUnlock className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </>
                ) : imageTab === "upload" ? (
                  <div className="w-full h-44 border-2 border-dashed app-border rounded-xl app-bg-subnav flex flex-col items-center justify-center p-6 text-center">
                    <input
                      type="file"
                      ref={modalUploadInputRef}
                      accept="image/*"
                      className="hidden"
                      onChange={handleModalImageUpload}
                    />
                    <FiUploadCloud className="w-8 h-8 text-blue-500 mb-2" />
                    <button
                      type="button"
                      disabled={isUploadingImage}
                      onClick={() => modalUploadInputRef.current?.click()}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl cursor-pointer shadow-xs active:scale-95 transition-all disabled:opacity-50"
                    >
                      {isUploadingImage ? t("Đang tải lên...") : t("Chọn ảnh từ máy tính")}
                    </button>
                    <span className="text-[10px] app-text-muted mt-2">{t("Định dạng JPG, PNG, WebP (Tối đa 5MB)")}</span>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-52 overflow-y-auto no-scrollbar p-1">
                    <span className="text-xs font-bold app-text-muted block">{t("Chọn ảnh từ Gallery sự kiện:")}</span>
                    {galleryImages.length === 0 ? (
                      <p className="text-xs app-text-muted italic py-6 text-center">{t("Gallery chưa có ảnh nào. Bạn có thể tải ảnh ở tab \"Tải ảnh lên\".")}</p>
                    ) : (
                      <div className="grid grid-cols-3 gap-2.5">
                        {galleryImages.map((url, i) => (
                          <div
                            key={i}
                            onClick={() => {
                              setImageSource(url);
                              setImageTab("general");
                            }}
                            className={`group relative aspect-square rounded-lg overflow-hidden border cursor-pointer transition-all ${
                              imageSource === url ? "border-blue-500 ring-2 ring-blue-500" : "app-border hover:border-blue-400"
                            }`}
                          >
                            <img src={url} alt={`Gallery item ${i + 1}`} className="w-full h-full object-cover" />
                            {imageSource === url && (
                              <div className="absolute inset-0 bg-blue-600/30 flex items-center justify-center">
                                <FiCheckCircle className="w-5 h-5 text-white" />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Các nút hành động cuối hộp thoại */}
            <div className="pt-3 border-t app-border flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowImageModal(false)}
                className="px-4 py-2 app-bg-subnav app-text-main font-bold text-xs rounded-xl border app-border cursor-pointer transition-all hover:brightness-95"
              >
                {t("Hủy")}
              </button>
              <button
                type="button"
                onClick={handleSaveImageModal}
                disabled={!imageSource.trim()}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer transition-all active:scale-95"
              >
                {t("Chèn hình ảnh")}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Hộp thoại chèn hoặc sửa media (theo token thiết kế của ứng dụng, tải video tối đa 20MB) */}
      {showMediaModal && createPortal(
        <div className="fixed inset-0 min-h-screen w-screen z-[99999] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="app-bg-card app-text-main border app-border rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5 animate-in zoom-in-95">
            {/* Đầu hộp thoại */}
            <div className="flex items-center justify-between border-b app-border pb-3">
              <h3 className="text-base font-bold app-text-main flex items-center gap-2">
                <FiVideo className="w-4 h-4 text-blue-500" />
                <span>{t("Chèn / Chỉnh sửa Media Video")}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowMediaModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer text-lg p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            {/* Nội dung hộp thoại */}
            <div className="grid grid-cols-12 gap-5 min-h-[220px]">
              {/* Các tab bên trái */}
              <div className="col-span-3 border-r app-border pr-3 space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => setMediaTab("general")}
                  className={`w-full text-left py-1.5 px-2 rounded-lg text-xs font-bold transition-all ${
                    mediaTab === "general"
                      ? "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400"
                      : "app-text-muted hover:app-text-main hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {t("Thông tin video")}
                </button>
                <button
                  type="button"
                  onClick={() => setMediaTab("advanced")}
                  className={`w-full text-left py-1.5 px-2 rounded-lg text-xs font-bold transition-all ${
                    mediaTab === "advanced"
                      ? "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400"
                      : "app-text-muted hover:app-text-main hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {t("Nâng cao & Poster")}
                </button>
              </div>

              {/* Các trường nhập bên phải */}
              <div className="col-span-9 space-y-4">
                {mediaTab === "general" ? (
                  <>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold app-text-muted block">{t("Đường dẫn Video (URL)")}</label>
                        <input
                          type="file"
                          ref={modalVideoInputRef}
                          accept="video/mp4,video/webm"
                          className="hidden"
                          onChange={handleModalVideoUpload}
                        />
                        <button
                          type="button"
                          onClick={() => modalVideoInputRef.current?.click()}
                          disabled={isUploadingImage}
                          className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-bold cursor-pointer"
                        >
                          <FiUploadCloud className="w-3.5 h-3.5" />
                          <span>{t("Tải video (≤ 20MB)")}</span>
                        </button>
                      </div>
                      <input
                        type="text"
                        value={mediaSource}
                        onChange={(e) => setMediaSource(e.target.value)}
                        placeholder="https://www.youtube.com/watch?v=... hoặc link video MP4"
                        className="w-full app-bg-subnav app-text-main text-xs rounded-xl px-3 py-2 border app-border focus:border-blue-500 outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-12 gap-3 items-end">
                      <div className="col-span-5 space-y-1">
                        <label className="text-xs font-bold app-text-muted block">{t("Chiều rộng (px)")}</label>
                        <input
                          type="text"
                          value={mediaWidth}
                          onChange={(e) => handleMediaWidthChange(e.target.value)}
                          placeholder="640"
                          className="w-full app-bg-subnav app-text-main text-xs rounded-xl px-3 py-2 border app-border focus:border-blue-500 outline-none"
                        />
                      </div>
                      <div className="col-span-5 space-y-1">
                        <label className="text-xs font-bold app-text-muted block">{t("Chiều cao (px)")}</label>
                        <input
                          type="text"
                          value={mediaHeight}
                          onChange={(e) => handleMediaHeightChange(e.target.value)}
                          placeholder="360"
                          className="w-full app-bg-subnav app-text-main text-xs rounded-xl px-3 py-2 border app-border focus:border-blue-500 outline-none"
                        />
                      </div>
                      <div className="col-span-2 pb-0.5">
                        <button
                          type="button"
                          onClick={() => setMediaLockRatio(!mediaLockRatio)}
                          className={`w-full py-2 app-bg-subnav border ${mediaLockRatio ? "border-blue-500 text-blue-500" : "app-border app-text-muted"
                            } rounded-xl flex items-center justify-center cursor-pointer transition-colors`}
                          title={mediaLockRatio ? t("Đang khóa tỉ lệ 16:9") : t("Mở khóa tỉ lệ")}
                        >
                          {mediaLockRatio ? <FiLock className="w-4 h-4" /> : <FiUnlock className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-y-1">
                      <label className="text-xs font-bold app-text-muted block">{t("Nguồn video thay thế (Alternative source URL)")}</label>
                      <input
                        type="text"
                        value={mediaAltSource}
                        onChange={(e) => setMediaAltSource(e.target.value)}
                        placeholder="https://..."
                        className="w-full app-bg-subnav app-text-main text-xs rounded-xl px-3 py-2 border app-border focus:border-blue-500 outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold app-text-muted block">{t("Ảnh bìa video (Poster Image URL)")}</label>
                      <input
                        type="text"
                        value={mediaPoster}
                        onChange={(e) => setMediaPoster(e.target.value)}
                        placeholder="https://... ảnh bìa hiển thị trước khi phát video"
                        className="w-full app-bg-subnav app-text-main text-xs rounded-xl px-3 py-2 border app-border focus:border-blue-500 outline-none"
                      />
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Các nút hành động cuối hộp thoại */}
            <div className="pt-3 border-t app-border flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowMediaModal(false)}
                className="px-4 py-2 app-bg-subnav app-text-main font-bold text-xs rounded-xl border app-border cursor-pointer transition-all hover:brightness-95"
              >
                {t("Hủy")}
              </button>
              <button
                type="button"
                onClick={handleSaveMediaModal}
                disabled={!mediaSource.trim()}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer transition-all active:scale-95"
              >
                {t("Chèn Media")}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Hộp thoại sinh nội dung bằng AI */}
      {showAIGenerateModal && createPortal(
        <div className="fixed inset-0 min-h-screen w-screen z-[99999] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95">
            <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="text-lg font-black text-blue-600 dark:text-blue-400 flex items-center gap-2">
                {t("Trợ lý AI Sinh Nội dung")}
              </h3>
              <button
                type="button"
                onClick={() => { setShowAIGenerateModal(false); setAiGenerateError(null); }}
                disabled={isGenerating}
                aria-label={t("Hủy")}
                className="p-1.5 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="p-3 bg-blue-50 dark:bg-blue-900/30 rounded-xl border border-blue-100 dark:border-blue-800/50">
                <p className="text-xs text-blue-800 dark:text-blue-300 font-medium leading-relaxed">
                  {t("Trợ lý AI sẽ tự động phân tích")} <strong className="font-bold">{t("Tên Sự Kiện")}</strong> {t("và các")} <strong className="font-bold">{t("Ý chính")}</strong> {t("để tạo ra")} <strong className="font-bold">{t("Mô tả sự kiện chuẩn SEO")}</strong> {t("chuyên nghiệp.")}
                </p>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-zinc-800 dark:text-zinc-200 block">
                  {t("Nhập các ý chính (Bullet points):")}
                </label>
                <textarea
                  value={aiBulletPoints}
                  onChange={(e) => setAiBulletPoints(e.target.value)}
                  placeholder={t("Ví dụ:\n- Sự kiện âm nhạc nhẹ nhàng\n- Dành cho sinh viên\n- Cấm mang đồ ăn bên ngoài\n- Quà tặng kèm áo thun")}
                  className="w-full h-32 bg-zinc-50 dark:bg-zinc-800/50 text-zinc-800 dark:text-zinc-200 text-sm rounded-xl px-4 py-3 border border-zinc-200 dark:border-zinc-700 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium resize-none"
                />
              </div>
              {aiGenerateError && (
                <div role="alert" className="p-3 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
                  {aiGenerateError}
                </div>
              )}
            </div>
            <div className="p-5 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => { setShowAIGenerateModal(false); setAiGenerateError(null); }}
                disabled={isGenerating}
                className="px-4 py-2 rounded-xl text-sm font-bold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {t("Hủy")}
              </button>
              <button
                type="button"
                onClick={handleGenerateDescription}
                disabled={isGenerating}
                className="px-4 py-2 bg-gradient-to-r from-blue-600 to-blue-500 text-white rounded-xl text-sm font-bold hover:shadow-lg hover:shadow-blue-500/30 transition-all disabled:opacity-70 flex items-center gap-2 cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white motion-safe:animate-spin" />
                    <span>{t("Đang sinh...")}</span>
                  </>
                ) : (
                  <>
                    <FiCheckCircle className="w-4 h-4" />
                    <span>{aiGenerateError ? t("ai.action.retry") : t("Bắt đầu Sinh Nội dung")}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Nút sang bước tiếp theo và lưu nháp */}
      <div className="flex items-center justify-between pt-4">
        {onSaveDraft && (
          <button
            type="button"
            onClick={onSaveDraft}
            className="px-6 py-3 app-bg-subnav app-text-main font-bold text-sm rounded-xl border app-border hover:border-blue-500 flex items-center gap-2 cursor-pointer transition-all"
          >
            <FiBookmark className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>{t("Lưu bản nháp")}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onNext}
          className="px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-sm rounded-xl shadow-lg flex items-center gap-2 cursor-pointer transition-all active:scale-95 ml-auto"
        >
          <span>{t("Tiếp tục: Thời gian & Loại vé")}</span>
          <FiChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default Step1EventInfo;
