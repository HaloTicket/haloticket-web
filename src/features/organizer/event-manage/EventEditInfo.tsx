import React, { useState, useEffect } from "react";
import { hasErrors, validateTimeAndTickets } from "../eventFormValidation";
import { useTranslation } from "react-i18next";
import type { TicketItem, CustomQuestionItem, Step1Errors, Step2Errors, Step5Errors, ShowtimeItem } from "@/types/organizer";
import CreateEventStepper from "@/features/organizer/components/create-event/CreateEventStepper";
import Step1EventInfo from "@/features/organizer/components/create-event/Step1EventInfo";
import Step2TicketsAndTime from "@/features/organizer/components/create-event/Step2TicketsAndTime";
import Step3Settings from "@/features/organizer/components/create-event/Step3Settings";
import Step4CustomQuestions from "@/features/organizer/components/create-event/Step4CustomQuestions";
import Step5PaymentInfo from "@/features/organizer/components/create-event/Step5PaymentInfo";
import AddTicketModal from "@/features/organizer/components/create-event/AddTicketModal";
import SuccessSubmittedModal from "@/features/organizer/components/create-event/SuccessSubmittedModal";
import { eventApi } from "@/services/eventApi";
import { isForbiddenError } from "@/utils/httpError";
import { EVENT_TICKETS_SYNC_CHANGED, eventSaveFailureMessage, parseEventSaveFailure } from "@/utils/eventSaveErrors";
import { getInitialQuantity, getMinIssuedQuantity, getSoldQuantity, getHeldQuantity, normalizeTicketsForSave, type TicketQuantityFields } from "@/utils/ticketQuantities";
import { ticketApi } from "@/services/ticketApi";
import { mediaApi } from "@/services/mediaApi";
import { organizerApi } from "@/services/organizerApi";
import { getCachedUserProfile } from "@/services/userApi";
import { useParams, useSearchParams } from "react-router-dom";
import { formatDatetimeLocal } from "@/utils/formatters";
import { FiRefreshCw, FiCheckCircle, FiInfo, FiAlertCircle, FiArrowRightCircle, FiRotateCcw } from "react-icons/fi";
import { ConfirmModal } from "@/components/common/ConfirmModal";
import { fieldsOnStep, flagLabel, flaggedStepsFor, parseRejectionNotes, quoteStatus, type FlaggedQuote } from "@/utils/rejectionFeedback";

/**
 * Đảm bảo ảnh có địa chỉ http(s): ảnh {@code blob:} được tải lên qua {@code mediaApi}; lỗi tải lên chỉ ghi log và trả về giá trị gốc.
 * @param urlOrData - đường dẫn ảnh hoặc blob URL
 * @param folder - thư mục đích trên S3
 * @returns địa chỉ ảnh sau xử lý, hoặc {@code null} khi không có ảnh
 */
async function ensureS3Url(urlOrData: string | null | undefined, folder: string): Promise<string | null> {
  if (!urlOrData) return null;
  if ((urlOrData.startsWith("http://") || urlOrData.startsWith("https://")) && !urlOrData.startsWith("blob:")) {
    return urlOrData;
  }
  if (urlOrData.startsWith("blob:")) {
    try {
      const resp = await fetch(urlOrData);
      const blob = await resp.blob();
      const file = new File([blob], `img_${Date.now()}.png`, { type: blob.type || "image/png" });
      const res = await mediaApi.uploadImage(file, folder);
      if (res?.imageUrl) return res.imageUrl;
    } catch (e) {
      console.error(`Failed to upload blob image to S3 (${folder}):`, e);
    }
  }
  return urlOrData;
}

/** Một suất diễn trong dữ liệu API sự kiện (các API sự kiện, vé và tài khoản nhận tiền đều có thể thiếu trường, nên mọi trường đều tùy chọn). */
interface ApiShowtime {
  id?: string;
  name?: string;
  startTime?: string;
  endTime?: string;
  saleStartTime?: string;
  saleEndTime?: string;
  tickets?: TicketItem[];
}

/** Một hạng vé trong dữ liệu API (tên, giá, số lượng, giới hạn mua mỗi đơn, trạng thái). */
interface ApiTicketType extends TicketQuantityFields {
  id?: string | number;
  name?: string;
  price?: number | string;
  isFree?: boolean;
  minPerOrder?: number;
  maxPerOrder?: number;
  description?: string;
  status?: string;
  startTime?: string;
}

/** Các trường tài khoản nhận tiền và thông tin thuế, có thể xuất hiện ở sự kiện, hồ sơ ban tổ chức hoặc tài khoản thanh toán. */
interface ApiPayoutFields {
  accountHolder?: string;
  bankAccountHolder?: string;
  accountNumber?: string;
  bankAccountNumber?: string;
  bankName?: string;
  bankBranch?: string;
  businessType?: string;
  taxName?: string;
  taxAddress?: string;
  taxCode?: string;
}

/** Hồ sơ ban tổ chức từ API, kèm các trường tài khoản nhận tiền. */
interface ApiOrganizerProfile extends ApiPayoutFields {
  name?: string;
  organizerName?: string;
  description?: string;
  avatar?: string;
  organizerLogo?: string;
  businessAddress?: string;
}

/** Dữ liệu một sự kiện từ API: thông tin chung, suất diễn, vé, cài đặt, câu hỏi, thanh toán và thông tin từ chối duyệt. */
interface ApiEvent extends ApiPayoutFields {
  title?: string;
  categoryName?: string;
  category?: string;
  locationType?: string;
  locationName?: string;
  city?: string;
  ward?: string;
  address?: string;
  startTime?: string;
  startDate?: string;
  endTime?: string;
  endDate?: string;
  showtimes?: ApiShowtime[];
  tickets?: ApiTicketType[] | string;
  ticketCategories?: ApiTicketType[] | string;
  galleryImages?: string[] | string;
  posterImage?: string;
  image?: string;
  thumbnailUrl?: string;
  bannerUrl?: string;
  description?: string;
  descriptionText?: string;
  organizerName?: string;
  organizerInfo?: string;
  organizerLogo?: string;
  organizer?: { name?: string; description?: string; avatar?: string };
  paymentInfo?: ApiPayoutFields;
  isPrivate?: boolean;
  confirmationMessage?: string;
  enableCustomQuestions?: boolean;
  questionScope?: string;
  customQuestions?: CustomQuestionItem[] | string;
  questions?: CustomQuestionItem[] | string;
  status?: string;
  approvalStatus?: string;
  eventApprovalStatus?: string;
  rejectionReason?: string;
  rejectionNotes?: string;
}

// form sửa hiển thị và gửi số lượng ĐÃ PHÁT HÀNH (initialQuantity), không bao giờ là số còn lại; số đã bán và đang giữ chỉ để đọc
/** Chuẩn hóa các trường số lượng của vé: số phát hành (mặc định 100) làm tổng số, kèm số đã bán và đang giữ. */
function issuedQuantityFields(raw: TicketQuantityFields & { quantity?: number | null }) {
  const issued = getInitialQuantity(raw) ?? raw.totalQuantity ?? raw.quantity ?? 100;
  return { totalQuantity: issued, initialQuantity: issued, soldQuantity: getSoldQuantity(raw), heldQuantity: getHeldQuantity(raw) };
}

/**
 * Trang sửa thông tin sự kiện của ban tổ chức: nạp dữ liệu sự kiện, hồ sơ ban tổ chức và tài khoản nhận tiền vào form nhiều bước,
 * chỉ lưu khi dữ liệu thật sự thay đổi, hỗ trợ thu hồi yêu cầu duyệt và đánh dấu các mục bị từ chối để ban tổ chức sửa.
 */
export const EventEditInfo: React.FC = () => {
  const { t } = useTranslation();
  const { eventId } = useParams<{ eventId: string }>();

  // bước hiện tại của thanh các bước (1 đến 5)
  const [stepIndex, setCurrentStep] = useState(1);

  // trạng thái hộp thoại và đang tải
  const [showAddTicketModal, setShowAddTicketModal] = useState(false);
  const [editingTicket, setEditingTicket] = useState<TicketItem | null>(null);
  const [isSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // trạng thái thông báo nổi
  const [toastMsg, setToastMsg] = useState<{ text: string; type: "success" | "info" | "error" } | null>(null);

  /** Hiện thông báo nổi trong 4 giây. */
  const showToast = (text: string, type: "success" | "info" | "error" = "success") => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  // FORM ERRORS
  const [step1Errors, setStep1Errors] = useState<Step1Errors>({});
  const [step2Errors, setStep2Errors] = useState<Step2Errors>({});
  const [step5Errors] = useState<Step5Errors>({});

  // TRẠNG THÁI SỰ KIỆN VÀ ẢNH CHỤP BAN ĐẦU (để phát hiện thay đổi)
  const [eventStatus, setEventStatus] = useState<string>("PENDING");
  const [showCancelApprovalModal, setShowCancelApprovalModal] = useState(false);
  const [isCancellingApproval, setIsCancellingApproval] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState<string>("");
  const [rejectionReasonText, setRejectionReasonText] = useState<string>("");
  const [searchParams] = useSearchParams();
  const changesRequested = searchParams.get("review") === "1";
  const [rejectionNotesText, setRejectionNotesText] = useState<string>("");
  const [rejectedFields, setRejectedFields] = useState<string[]>([]);
  const [rejectedQuotes, setRejectedQuotes] = useState<FlaggedQuote[]>([]);

  // DỮ LIỆU FORM
  // bước 1: thông tin sự kiện
  const [title, setTitle] = useState(t("Sự kiện HaloTicket"));
  const [category, setCategory] = useState(t("Nhạc sống"));
  const [locationType, setLocationType] = useState<"offline" | "online">("offline");
  const [locationName, setLocationName] = useState("");
  const [city, setCity] = useState("TP. Hồ Chí Minh");
  const [ward, setWard] = useState("Phường Bến Nghé");
  const [address, setAddress] = useState("");
  const [posterImage, setPosterImage] = useState<string | null>(null);
  const [bannerImage, setBannerImage] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [organizerName, setOrganizerName] = useState("Halo Media Group");
  const [organizerInfo, setOrganizerInfo] = useState("");
  const [organizerLogo, setOrganizerLogo] = useState<string | null>(null);

  // bước 2: thời gian và vé
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [tickets, setTickets] = useState<TicketItem[]>([]);

  // bước 3: cài đặt
  const [isPrivate, setIsPrivate] = useState(false);
  const [confirmationMessage, setConfirmationMessage] = useState("");
  const [enableCustomQuestions, setEnableCustomQuestions] = useState(false);

  // bước 4: câu hỏi
  const [questionScope, setQuestionScope] = useState<"order" | "ticket">("order");
  const [questions, setQuestions] = useState<CustomQuestionItem[]>([]);

  // bước 5: thông tin thanh toán và hóa đơn VAT
  const [accountHolder, setAccountHolder] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [bankName, setBankName] = useState("Vietcombank");
  const [bankBranch, setBankBranch] = useState("");
  const [businessType, setBusinessType] = useState<"individual" | "company">("individual");
  const [taxName, setTaxName] = useState("");
  const [taxAddress, setTaxAddress] = useState("");
  const [taxCode, setTaxCode] = useState("");
  const [showtimes, setShowtimes] = useState<ShowtimeItem[]>([]);

  useEffect(() => {
    if (startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      if (start <= end) {
        const diffHours = (end.getTime() - start.getTime()) / (1000 * 60 * 60);
        const newShowtimes: ShowtimeItem[] = [];
        
        if (diffHours >= 24) {
          const startHour = start.getHours() + start.getMinutes() / 60 + start.getSeconds() / 3600;
          const endHour = end.getHours() + end.getMinutes() / 60 + end.getSeconds() / 3600;
          
          let dailyDurationMs: number;
          if (startHour <= endHour) {
             dailyDurationMs = (end.getTime() % 86400000) - (start.getTime() % 86400000);
             if (dailyDurationMs < 0) dailyDurationMs += 86400000;
          } else {
             // suất diễn qua đêm
             dailyDurationMs = ((24 - startHour) + endHour) * 3600000;
          }
          
          // nếu thời lượng tính ra bằng 0 thì lấy tối thiểu 1 giờ
          if (dailyDurationMs === 0) dailyDurationMs = 3600000;

          const currentDate = new Date(start);
          currentDate.setHours(0, 0, 0, 0);
          
          const tempEnd = new Date(end);
          if (startHour > endHour) {
            // nếu qua đêm, suất cuối bắt đầu từ ngày trước ngày của tempEnd
            tempEnd.setDate(tempEnd.getDate() - 1);
          }
          tempEnd.setHours(0, 0, 0, 0);
          
          let dayCount = 1;
          while (currentDate <= tempEnd) {
            const displayStr = currentDate.toLocaleDateString("vi-VN", { day: '2-digit', month: '2-digit', year: 'numeric' });
            
            const dayStart = new Date(currentDate);
            dayStart.setHours(start.getHours(), start.getMinutes(), start.getSeconds(), 0);
            
            const dayEnd = new Date(dayStart.getTime() + dailyDurationMs);
            
            const stStr = formatDatetimeLocal(dayStart.toISOString()) || "";
            const etStr = formatDatetimeLocal(dayEnd.toISOString()) || "";

            newShowtimes.push({
              id: Date.now().toString() + Math.random().toString(),
              name: `${t("Suất")} ${dayCount}: ${t("Ngày")} ${displayStr}`,
              startTime: stStr,
              endTime: etStr,
              saleStartTime: "",
              saleEndTime: ""
            });
            currentDate.setDate(currentDate.getDate() + 1);
            dayCount++;
          }
        } else {
          const startStr = startDate.length === 16 ? startDate + ":00" : startDate;
          const endStr = endDate.length === 16 ? endDate + ":00" : endDate;
          
          newShowtimes.push({
            id: Date.now().toString(),
            name: t("Suất 1"),
            startTime: startStr,
            endTime: endStr,
            saleStartTime: "",
            saleEndTime: ""
          });
        }
        
        // danh sách suất diễn được suy ra từ hai mốc ngày và giữ lại thời gian mở bán mà ban tổ chức đã nhập,
        // nên được đặt tại đây, trong effect theo dõi các mốc ngày
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setShowtimes(prev => newShowtimes.map(ns => {
           const existing = prev.find(p => p.name === ns.name);
           if (existing) {
             return { ...ns, saleStartTime: existing.saleStartTime, saleEndTime: existing.saleEndTime, id: existing.id };
           }
           return ns;
        }));
      }
    } else {
      setShowtimes([]);
    }
    // tên suất được viết theo ngôn ngữ tại thời điểm đổi ngày; đổi ngôn ngữ không được dựng lại chúng,
    // vì thời gian mở bán được ghép theo tên
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate]);

  const totalSteps = enableCustomQuestions ? 5 : 4;
  // khi không có bước câu hỏi tùy chỉnh chỉ còn 4 bước, nên bước vượt quá sẽ lùi về bước cuối
  const currentStep = enableCustomQuestions ? stepIndex : Math.min(stepIndex, 4);

  /** Tạo chuỗi JSON ảnh chụp toàn bộ dữ liệu form (cho phép ghi đè từng trường) để so sánh phát hiện thay đổi. */
  const getFormSnapshotString = (
    overrides?: Partial<Record<string, unknown>>
  ) => {
    return JSON.stringify({
      title: overrides?.title ?? title,
      category: overrides?.category ?? category,
      locationType: overrides?.locationType ?? locationType,
      locationName: overrides?.locationName ?? locationName,
      city: overrides?.city ?? city,
      ward: overrides?.ward ?? ward,
      address: overrides?.address ?? address,
      posterImage: overrides?.posterImage ?? posterImage,
      bannerImage: overrides?.bannerImage ?? bannerImage,
      description: overrides?.description ?? description,
      galleryImages: overrides?.galleryImages ?? galleryImages,
      organizerName: overrides?.organizerName ?? organizerName,
      organizerInfo: overrides?.organizerInfo ?? organizerInfo,
      organizerLogo: overrides?.organizerLogo ?? organizerLogo,
      startDate: overrides?.startDate ?? startDate,
      endDate: overrides?.endDate ?? endDate,
      showtimes: overrides?.showtimes ?? showtimes,
      tickets: overrides?.tickets ?? tickets,
      isPrivate: overrides?.isPrivate ?? isPrivate,
      confirmationMessage: overrides?.confirmationMessage ?? confirmationMessage,
      enableCustomQuestions: overrides?.enableCustomQuestions ?? enableCustomQuestions,
      questionScope: overrides?.questionScope ?? questionScope,
      questions: overrides?.questions ?? questions,
      accountHolder: overrides?.accountHolder ?? accountHolder,
      accountNumber: overrides?.accountNumber ?? accountNumber,
      bankName: overrides?.bankName ?? bankName,
      bankBranch: overrides?.bankBranch ?? bankBranch,
      businessType: overrides?.businessType ?? businessType,
      taxName: overrides?.taxName ?? taxName,
      taxAddress: overrides?.taxAddress ?? taxAddress,
      taxCode: overrides?.taxCode ?? taxCode,
    });
  };

  // nạp TOÀN BỘ dữ liệu sự kiện hiện có khi có eventId
  // lấy tài khoản nhận tiền từ payment-service (/api/payments/organizer-payout-account) và chi tiết sự kiện từ event-service
  useEffect(() => {
    if (!eventId) return;
    let isMounted = true;

    /** Nạp tài khoản nhận tiền, hồ sơ ban tổ chức và chi tiết sự kiện (có phương án dự phòng lấy vé từ ticket-service), rồi đổ vào state của form và tạo ảnh chụp ban đầu. */
    const loadAllEventDetails = async () => {
      try {
        const cachedUser = getCachedUserProfile();
        const currentUserId = cachedUser?.id || cachedUser?.keycloakId;

        // 1. lấy tài khoản nhận tiền thật từ payment-service qua organizerApi
        let payoutAccount: ApiPayoutFields | null = null;
        let orgProfile: ApiOrganizerProfile | null = null;
        if (currentUserId) {
          try {
            const [pRes, oRes] = await Promise.all([
              organizerApi.getPayoutAccount(currentUserId).catch(() => null),
              organizerApi.getOrganizerProfile(currentUserId).catch(() => null)
            ]);
            payoutAccount = pRes as ApiPayoutFields | null;
            orgProfile = oRes as ApiOrganizerProfile | null;
          } catch (e) {
            console.warn("Could not fetch payout profile from payment-service:", e);
          }
        }

        // 2. lấy chi tiết sự kiện từ event-service qua eventApi
        const ev = (await eventApi.getEventById(eventId)) as ApiEvent | null;
        if (!isMounted || !ev) return;

        // các trường của bước 1
        const loadedTitle = ev.title || t("Sự kiện HaloTicket");
        const loadedCategory = ev.categoryName || ev.category || t("Nhạc sống");
        const loadedLocType = (ev.locationType as "offline" | "online") || "offline";
        const loadedLocName = ev.locationName || "";
        const loadedCity = ev.city || "TP. Hồ Chí Minh";
        const loadedWard = ev.ward || "Phường Bến Nghé";
        const loadedAddress = ev.address || "";
        const loadedPoster = ev.thumbnailUrl || ev.posterImage || ev.image || null;
        const loadedBanner = ev.bannerUrl || ev.posterImage || ev.image || null;
        const loadedDesc = ev.descriptionText || ev.description || "";

        let loadedGallery: string[] = [];
        if (Array.isArray(ev.galleryImages)) {
          loadedGallery = ev.galleryImages;
        } else if (typeof ev.galleryImages === "string") {
          try {
            loadedGallery = JSON.parse(ev.galleryImages);
          } catch {
            // ignore
          }
        }

        // các trường ban tổ chức (dự phòng từ hồ sơ organizerApi hoặc người dùng đã lưu đệm)
        const loadedOrgName = ev.organizerName || ev.organizer?.name || orgProfile?.name || orgProfile?.organizerName || cachedUser?.fullName || "";
        const loadedOrgInfo = ev.organizerInfo || ev.organizer?.description || orgProfile?.description || "";
        const loadedOrgLogo = ev.organizerLogo || ev.organizer?.avatar || orgProfile?.avatar || orgProfile?.organizerLogo || null;

        // bước 2: thời gian và vé
        const loadedStart = ev.startTime || ev.startDate ? formatDatetimeLocal((ev.startTime || ev.startDate) as string) : "";
        const loadedEnd = ev.endTime || ev.endDate ? formatDatetimeLocal((ev.endTime || ev.endDate) as string) : "";

        if (Array.isArray(ev.showtimes) && ev.showtimes.length > 0) {
          const mappedShowtimes = ev.showtimes.map((st) => ({
            id: st.id || Date.now().toString(),
            name: st.name || t("Suất diễn"),
            startTime: st.startTime ? formatDatetimeLocal(st.startTime) : "",
            endTime: st.endTime ? formatDatetimeLocal(st.endTime) : "",
            saleStartTime: st.saleStartTime ? formatDatetimeLocal(st.saleStartTime) : "",
            saleEndTime: st.saleEndTime ? formatDatetimeLocal(st.saleEndTime) : ""
          }));
          setShowtimes(mappedShowtimes);
        }

        let loadedTickets: TicketItem[] = [];
        const rawT = ev.ticketCategories || ev.tickets;
        let parsedRawT: ApiTicketType[] = [];
        if (typeof rawT === "string") {
          try {
            const parsed = JSON.parse(rawT);
            if (Array.isArray(parsed)) parsedRawT = parsed;
          } catch {
            // ignore
          }
        } else if (Array.isArray(rawT)) {
          parsedRawT = rawT;
        }

        // loại bỏ các đối tượng suất diễn bị lưu nhầm thành vé
        const showtimeNames = (ev.showtimes || []).map((s) => (s.name || "").trim().toLowerCase());
        const cleanedRawT = parsedRawT.filter((tc) => {
          const tcName = (tc.name || "").trim().toLowerCase();
          const looksLikeShowtime = tc.startTime && !tc.price && !tc.minPerOrder;
          const matchesShowtime = showtimeNames.length > 0 && showtimeNames.includes(tcName) && !tc.minPerOrder && !tc.description;
          return !looksLikeShowtime && !matchesShowtime;
        });

        const targetList = cleanedRawT;
        if (targetList.length > 0) {
          const uniqueRawT = targetList.filter((tc, index, self) =>
            index === self.findIndex((t) => (t.name || "").trim().toLowerCase() === (tc.name || "").trim().toLowerCase())
          );
          loadedTickets = uniqueRawT.map((tc, i) => ({
            id: String(tc.id || `tc_${i}_${Date.now()}`),
            name: tc.name || t("Hạng vé"),
            price: typeof tc.price === "number" ? tc.price : (parseFloat(String(tc.price).replace(/[^0-9]/g, "")) || 0),
            isFree: Boolean(tc.price === 0 || tc.price === "0" || tc.isFree),
            ...issuedQuantityFields(tc),
            minPerOrder: tc.minPerOrder ?? 1,
            maxPerOrder: tc.maxPerOrder ?? 5,
            description: tc.description || "",
          }));
        }

        // dự phòng: lấy từ ticket-service nếu rỗng
        if (loadedTickets.length === 0) {
          try {
            const fetchedTypes = await ticketApi.getTicketTypesByEventId(eventId);
            if (Array.isArray(fetchedTypes) && fetchedTypes.length > 0) {
              loadedTickets = fetchedTypes
                .filter((tt: ApiTicketType) => tt.status !== "HIDDEN")
                .map((tt: ApiTicketType, i: number) => ({
                  id: String(tt.id || `tc_${i}_${Date.now()}`),
                  name: tt.name || t("Hạng vé"),
                  price: typeof tt.price === "number" ? tt.price : (parseFloat(String(tt.price).replace(/[^0-9]/g, "")) || 0),
                  isFree: tt.isFree ?? (tt.price === 0 || tt.price === "0"),
                  ...issuedQuantityFields(tt),
                  minPerOrder: tt.minPerOrder ?? 1,
                  maxPerOrder: tt.maxPerOrder ?? 5,
                  description: tt.description || "",
                }));
            }
          } catch (e) {
            console.warn("Could not fetch ticket types from ticket-service:", e);
          }
        }

        // bước 3: cài đặt
        const loadedIsPrivate = typeof ev.isPrivate === "boolean" ? ev.isPrivate : false;
        const loadedConfMsg = ev.confirmationMessage || "";
        const loadedEnableQuestions = typeof ev.enableCustomQuestions === "boolean" ? ev.enableCustomQuestions : false;

        // bước 4: câu hỏi
        const loadedQScope: "order" | "ticket" = ev.questionScope === "ticket" ? "ticket" : "order";
        let loadedQuestions: CustomQuestionItem[] = [];
        const rawQ = ev.customQuestions || ev.questions;
        if (typeof rawQ === "string") {
          try {
            const parsed = JSON.parse(rawQ);
            if (Array.isArray(parsed)) loadedQuestions = parsed;
          } catch {
            // ignore
          }
        } else if (Array.isArray(rawQ)) {
          loadedQuestions = rawQ;
        }

        // bước 5: thông tin thanh toán và hóa đơn VAT thật, lấy trực tiếp từ event-service và payment-service
        const loadedAccHolder =
          ev.accountHolder ||
          ev.bankAccountHolder ||
          ev.paymentInfo?.accountHolder ||
          payoutAccount?.accountHolder ||
          payoutAccount?.bankAccountHolder ||
          orgProfile?.bankAccountHolder ||
          orgProfile?.accountHolder ||
          "";

        const loadedAccNum =
          ev.accountNumber ||
          ev.bankAccountNumber ||
          ev.paymentInfo?.accountNumber ||
          payoutAccount?.accountNumber ||
          payoutAccount?.bankAccountNumber ||
          orgProfile?.bankAccountNumber ||
          orgProfile?.accountNumber ||
          "";

        const loadedBankName =
          ev.bankName ||
          ev.paymentInfo?.bankName ||
          payoutAccount?.bankName ||
          orgProfile?.bankName ||
          "Vietcombank";

        const loadedBankBranch =
          ev.bankBranch ||
          ev.paymentInfo?.bankBranch ||
          payoutAccount?.bankBranch ||
          orgProfile?.bankBranch ||
          "";

        const loadedBizType: "individual" | "company" =
          (ev.businessType || ev.paymentInfo?.businessType || payoutAccount?.businessType || orgProfile?.businessType) === "company"
            ? "company"
            : "individual";

        const loadedTaxName =
          ev.taxName ||
          ev.paymentInfo?.taxName ||
          payoutAccount?.taxName ||
          orgProfile?.taxName ||
          "";

        const loadedTaxAddress =
          ev.taxAddress ||
          ev.paymentInfo?.taxAddress ||
          payoutAccount?.taxAddress ||
          orgProfile?.businessAddress ||
          orgProfile?.taxAddress ||
          "";

        const loadedTaxCode =
          ev.taxCode ||
          ev.paymentInfo?.taxCode ||
          payoutAccount?.taxCode ||
          orgProfile?.taxCode ||
          "";

        const loadedStatus = (ev.eventApprovalStatus || ev.approvalStatus || ev.status || "PENDING").toUpperCase();
        setEventStatus(loadedStatus);

        const loadedReason = ev.rejectionReason || "";
        const loadedNotesRaw = ev.rejectionNotes || "";
        const parsedNotes = parseRejectionNotes(loadedNotesRaw);
        const loadedRejectedFields = parsedNotes.flaggedFields;

        setRejectionReasonText(loadedReason);
        setRejectionNotesText(parsedNotes.noteText);
        setRejectedFields(loadedRejectedFields);
        setRejectedQuotes(parsedNotes.flaggedQuotes);
        if (loadedStatus === "REJECTED") {
          // mở form ở mục đầu tiên mà quản trị viên đã đánh dấu, để ban tổ chức thấy ngay chỗ cần sửa
          const firstFlagged = flaggedStepsFor(loadedRejectedFields, loadedEnableQuestions)[0];
          if (firstFlagged) setCurrentStep(firstFlagged);
        }

        // cập nhật state của form bằng dữ liệu thật từ các dịch vụ backend
        setTitle(loadedTitle);
        setCategory(loadedCategory);
        setLocationType(loadedLocType);
        setLocationName(loadedLocName);
        setCity(loadedCity);
        setWard(loadedWard);
        setAddress(loadedAddress);
        setPosterImage(loadedPoster);
        setBannerImage(loadedBanner);
        setDescription(loadedDesc);
        setGalleryImages(loadedGallery);
        setOrganizerName(loadedOrgName);
        setOrganizerInfo(loadedOrgInfo);
        setOrganizerLogo(loadedOrgLogo);

        setStartDate(loadedStart);
        setEndDate(loadedEnd);
        setTickets(loadedTickets);

        setIsPrivate(loadedIsPrivate);
        setConfirmationMessage(loadedConfMsg);
        setEnableCustomQuestions(loadedEnableQuestions);

        setQuestionScope(loadedQScope);
        setQuestions(loadedQuestions);

        setAccountHolder(loadedAccHolder);
        setAccountNumber(loadedAccNum);
        setBankName(loadedBankName);
        setBankBranch(loadedBankBranch);
        setBusinessType(loadedBizType);
        setTaxName(loadedTaxName);
        setTaxAddress(loadedTaxAddress);
        setTaxCode(loadedTaxCode);

        // dựng ảnh chụp ban đầu
        const snap = JSON.stringify({
          title: loadedTitle,
          category: loadedCategory,
          locationType: loadedLocType,
          locationName: loadedLocName,
          city: loadedCity,
          ward: loadedWard,
          address: loadedAddress,
          posterImage: loadedPoster,
          bannerImage: loadedBanner,
          description: loadedDesc,
          galleryImages: loadedGallery,
          organizerName: loadedOrgName,
          organizerInfo: loadedOrgInfo,
          organizerLogo: loadedOrgLogo,
          startDate: loadedStart,
          endDate: loadedEnd,
          tickets: loadedTickets,
          isPrivate: loadedIsPrivate,
          confirmationMessage: loadedConfMsg,
          enableCustomQuestions: loadedEnableQuestions,
          questionScope: loadedQScope,
          questions: loadedQuestions,
          accountHolder: loadedAccHolder,
          accountNumber: loadedAccNum,
          bankName: loadedBankName,
          bankBranch: loadedBankBranch,
          businessType: loadedBizType,
          taxName: loadedTaxName,
          taxAddress: loadedTaxAddress,
          taxCode: loadedTaxCode,
        });
        setInitialSnapshot(snap);
      } catch (err) {
        console.error("Failed to load event details for edit:", err);
      }
    };

    loadAllEventDetails();
    return () => {
      isMounted = false;
    };
  }, [eventId]);

  // tiêu đề các bước thay đổi theo enableCustomQuestions
  const stepTitles = enableCustomQuestions
    ? [
        t("1. Thông tin sự kiện"),
        t("2. Thời gian & Loại vé"),
        t("3. Cài đặt"),
        t("4. Thông tin đăng ký"),
        t("5. Thông tin thanh toán"),
      ]
    : [
        t("1. Thông tin sự kiện"),
        t("2. Thời gian & Loại vé"),
        t("3. Cài đặt"),
        t("4. Thông tin thanh toán"),
      ];

  /** Kiểm tra bước 1 (tên sự kiện, địa chỉ chi tiết khi tổ chức trực tiếp); hợp lệ thì sang bước 2. */
  const handleStep1Next = () => {
    const errs: Step1Errors = {};
    if (!title.trim()) errs.title = t("Vui lòng nhập tên sự kiện");
    if (!address.trim() && locationType === "offline") errs.address = t("Vui lòng nhập địa chỉ chi tiết");
    setStep1Errors(errs);
    if (Object.keys(errs).length > 0) return;
    setCurrentStep(2);
  };

  /** Kiểm tra bước 2 (thời gian bắt đầu, kết thúc, ít nhất một loại vé); hợp lệ thì sang bước 3. */
  const handleStep2Next = () => {
    // sự kiện đã duyệt có thể đang diễn ra nên không bắt giờ bắt đầu ở tương lai
    const errs: Step2Errors = validateTimeAndTickets({ startDate, endDate, showtimes, tickets, requireFutureStart: false }, t);
    setStep2Errors(errs);
    if (hasErrors(errs)) return;
    setCurrentStep(3);
  };

  /** Mở hộp thoại sửa với hạng vé được chọn. */
  const handleOpenEditTicketModal = (ticket: TicketItem) => {
    setEditingTicket(ticket);
    setShowAddTicketModal(true);
  };

  /** Xóa hạng vé theo id khỏi danh sách. */
  const handleDeleteTicket = (ticketId: string) => {
    setTickets((prev) => prev.filter((t) => t.id !== ticketId));
  };

  /** Lưu hạng vé từ hộp thoại: thay vé đang sửa hoặc thêm vé mới, rồi đóng hộp thoại. */
  const handleSaveTicket = (ticketData: TicketItem) => {
    if (editingTicket) {
      setTickets((prev) => prev.map((t) => (t.id === editingTicket.id ? ticketData : t)));
    } else {
      setTickets((prev) => [...prev, ticketData]);
    }
    setShowAddTicketModal(false);
    setEditingTicket(null);
  };

  /** Thêm một câu hỏi khảo sát mặc định, không bắt buộc, vào cuối danh sách. */
  const handleAddQuestion = () => {
    const newQ: CustomQuestionItem = {
      id: `q-${Date.now()}`,
      title: t("Câu hỏi khảo sát mới"),
      description: "",
      type: "text",
      isRequired: false,
    };
    setQuestions((prev) => [...prev, newQ]);
  };

  /** Xóa câu hỏi theo id khỏi danh sách. */
  const handleDeleteQuestion = (qId: string) => {
    setQuestions((prev) => prev.filter((q) => q.id !== qId));
  };

  // xử lý cập nhật sự kiện (chỉ lưu và báo cho quản trị viên khi dữ liệu thật sự thay đổi)
  /**
   * Lưu thay đổi của sự kiện: bỏ qua nếu form không đổi so với ảnh chụp ban đầu, kiểm tra số lượng vé không thấp hơn số đã bán và đang giữ,
   * tải ảnh lên, cập nhật sự kiện, lưu tài khoản nhận tiền và làm mới ảnh chụp. Khi server trả lỗi đồng bộ vé (502) thì sự kiện vẫn đã lưu nhưng báo lỗi.
   */
  const handleUpdateEvent = async () => {
    const currentSnap = getFormSnapshotString();

    if (initialSnapshot && currentSnap === initialSnapshot) {
      showToast(t("ℹKhông có thông tin nào thay đổi. Hệ thống không lưu dữ liệu."), "info");
      return;
    }

    // kiểm tra lại thời gian, vé và thời gian bán trước khi lưu, vì người dùng có thể bấm lưu mà không đi qua bước 2
    const timeAndTicketErrors = validateTimeAndTickets({ startDate, endDate, showtimes, tickets, requireFutureStart: false }, t);
    if (hasErrors(timeAndTicketErrors)) {
      setStep2Errors(timeAndTicketErrors);
      setCurrentStep(2);
      showToast(timeAndTicketErrors.sales || timeAndTicketErrors.tickets || timeAndTicketErrors.endDate || timeAndTicketErrors.startDate || t("Thông tin thời gian hoặc vé chưa hợp lệ."), "error");
      return;
    }

    const tooLow = tickets.find((tk) => {
      const min = getMinIssuedQuantity(tk);
      return min !== undefined && Number(tk.totalQuantity) < min;
    });
    if (tooLow) {
      showToast(t("tickets.quantity.belowSoldHeld", { name: tooLow.name, min: getMinIssuedQuantity(tooLow), sold: tooLow.soldQuantity ?? 0, held: tooLow.heldQuantity ?? 0 }), "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const uploadedPoster = await ensureS3Url(posterImage, "events/posters");
      const uploadedBanner = await ensureS3Url(bannerImage, "events/banners");
      const uploadedLogo = await ensureS3Url(organizerLogo, "organizers/logos");

      const ticketsToSave = normalizeTicketsForSave(tickets);
      const payload: Record<string, unknown> = {
        eventId,
        title,
        categoryName: category,
        category,
        locationType,
        locationName,
        city,
        ward,
        address,
        thumbnailUrl: uploadedPoster,
        posterImage: uploadedPoster,
        bannerUrl: uploadedBanner,
        description,
        galleryImages,
        organizerName,
        organizerInfo,
        organizerLogo: uploadedLogo,
        startTime: startDate ? (startDate.length === 16 ? startDate + ":00" : startDate) : undefined,
        endTime: endDate ? (endDate.length === 16 ? endDate + ":00" : endDate) : undefined,
        showtimes: showtimes.length > 0 ? showtimes.map(st => ({
          ...st,
          tickets: tickets.length > 0 ? ticketsToSave : st.tickets
        })) : undefined,
        ticketCategories: ticketsToSave,
        tickets: ticketsToSave,
        isPrivate,
        confirmationMessage,
        enableCustomQuestions,
        questionScope,
        customQuestions: questions,
        questions,
        accountHolder,
        accountNumber,
        bankName,
        bankBranch,
        businessType,
        taxName,
        taxAddress,
        taxCode,
        status: eventStatus,
      };

      // 1. cập nhật chi tiết sự kiện ở event-service
      const eventApiWithUpdate = eventApi as unknown as { updateEvent?: (id: string, p: unknown) => Promise<unknown> };
      let syncFailed = false;
      if (eventId && typeof eventApiWithUpdate.updateEvent === "function") {
        try {
          await eventApiWithUpdate.updateEvent(eventId, payload);
        } catch (updateErr) {
          // 502 TICKETS_SYNC_FAILED: sự kiện ĐÃ được lưu, nên vẫn lưu phần còn lại nhưng báo lỗi chứ không báo thành công
          if (parseEventSaveFailure(updateErr)?.kind !== "ticketsSyncFailed") throw updateErr;
          syncFailed = true;
        }
      } else {
        await eventApi.createEventApprovalRequest(payload);
      }

      // 2. lưu và đồng bộ tài khoản nhận tiền trực tiếp ở payment-service
      const cachedUser = getCachedUserProfile();
      const currentUserId = cachedUser?.id || cachedUser?.keycloakId;
      if (accountHolder && accountNumber) {
        await organizerApi.savePayoutAccount({
          organizerUserId: currentUserId,
          accountHolder,
          accountNumber,
          bankName,
          bankBranch,
          businessType,
          taxName,
          taxCode,
          taxAddress,
        });
      }

      // 3. cập nhật ảnh chụp ban đầu cho khớp trạng thái hiện tại
      setInitialSnapshot(currentSnap);

      // 4. hiện thông báo thành công cho ban tổ chức (báo lỗi nếu vé chưa đồng bộ)
      window.dispatchEvent(new Event(EVENT_TICKETS_SYNC_CHANGED));
      if (syncFailed) {
        showToast(t("tickets.sync.savedNotSynced"), "error");
        return;
      }
      showToast(t("Cập nhật thông tin sự kiện thành công! Đã gửi thông báo đến Admin."), "success");
    } catch (err) {
      console.error("Failed to update event details:", err);
      const failure = parseEventSaveFailure(err);
      if (failure) {
        // Form giữ nguyên. Lỗi đồng bộ nghĩa là sự kiện ĐÃ được lưu: banner ở layout đề nghị "Đồng bộ lại"
        showToast(eventSaveFailureMessage(failure, t), "error");
        return;
      }
      showToast(isForbiddenError(err) ? t("Bạn không có quyền thực hiện thao tác này") : t("Cập nhật thông tin thất bại, vui lòng thử lại."), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  /** Thu hồi yêu cầu duyệt của sự kiện, chuyển nó về bản nháp và hiện thông báo. */
  const handleCancelApproval = async () => {
    if (!eventId) return;
    setIsCancellingApproval(true);
    try {
      await eventApi.cancelApprovalRequest(eventId);
      setEventStatus("DRAFT");
      setShowCancelApprovalModal(false);
      showToast(t("Đã hủy yêu cầu duyệt thành công. Sự kiện đã chuyển về trạng thái Bản nháp."), "success");
    } catch (err) {
      console.error("Failed to cancel approval request:", err);
      showToast(t("Hủy yêu cầu duyệt thất bại, vui lòng thử lại."), "error");
    } finally {
      setIsCancellingApproval(false);
    }
  };

  const isRejected = eventStatus === "REJECTED";
  const flaggedSteps = isRejected ? flaggedStepsFor(rejectedFields, enableCustomQuestions) : [];
  const flaggedFieldsHere = isRejected ? fieldsOnStep(rejectedFields, currentStep, enableCustomQuestions) : [];
  const quoteView = { title, description };
  const isLastStep = currentStep >= totalSteps;
  const isQuestionStep = enableCustomQuestions && currentStep === 4;

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-200">
      {/* Thông báo nổi thành công, thông tin hoặc lỗi */}
      {toastMsg && (
        <div
          className={`fixed top-20 right-6 z-50 px-5 py-3.5 rounded-2xl shadow-2xl font-bold text-xs md:text-sm flex items-center gap-3 border transition-all animate-in fade-in slide-in-from-top-4 duration-300 ${
            toastMsg.type === "success"
              ? "bg-emerald-900/90 text-emerald-100 border-emerald-700 shadow-emerald-950/40"
              : toastMsg.type === "info"
              ? "bg-blue-900/90 text-blue-100 border-blue-700 shadow-blue-950/40"
              : "bg-rose-900/90 text-rose-100 border-rose-700 shadow-rose-950/40"
          }`}
        >
          {toastMsg.type === "success" && <FiCheckCircle className="w-5 h-5 text-emerald-400 shrink-0" />}
          {toastMsg.type === "info" && <FiInfo className="w-5 h-5 text-blue-400 shrink-0" />}
          {toastMsg.type === "error" && <FiAlertCircle className="w-5 h-5 text-rose-400 shrink-0" />}
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* Thanh tiêu đề và điều khiển trạng thái */}
      <div className="app-bg-card border app-border rounded-2xl p-5 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base md:text-lg font-black app-text-main">{title}</h2>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase font-mono border ${
                eventStatus === "PENDING"
                  ? "bg-amber-500/10 text-amber-500 border-amber-500/20"
                  : eventStatus === "APPROVED"
                  ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                  : eventStatus === "UPDATE_PENDING"
                  ? "bg-indigo-500/10 text-indigo-500 border-indigo-500/20"
                  : eventStatus === "REJECTED"
                  ? "bg-rose-500/10 text-rose-500 border-rose-500/20"
                  : "bg-slate-500/10 text-slate-400 border-slate-500/20"
              }`}
            >
              {eventStatus === "PENDING"
                ? t("Chờ duyệt (PENDING)")
                : eventStatus === "UPDATE_PENDING"
                ? t("Chờ duyệt cập nhật (UPDATE PENDING)")
                : eventStatus === "APPROVED"
                ? t("Đã duyệt (APPROVED)")
                : eventStatus === "REJECTED"
                ? changesRequested ? t("Yêu cầu chỉnh sửa") : t("Bị từ chối (REJECTED)")
                : eventStatus}
            </span>
          </div>
          <p className="text-xs app-text-muted">
            {t("Chỉnh sửa thông tin chi tiết sự kiện và đồng bộ dữ liệu với hệ thống quản trị")}
          </p>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto justify-end">
          {eventStatus === "PENDING" && (
            <button
              type="button"
              disabled={isSubmitting || isCancellingApproval}
              onClick={() => setShowCancelApprovalModal(true)}
              className="px-4 py-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-extrabold shadow-sm transition-all cursor-pointer flex items-center gap-2"
            >
              <FiRotateCcw className="w-4 h-4" />
              <span>{t("Hủy yêu cầu duyệt")}</span>
            </button>
          )}

          {/* Nút cập nhật luôn khả dụng */}
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleUpdateEvent}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow-md transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50"
          >
            <FiRefreshCw className={`w-4 h-4 ${isSubmitting ? "animate-spin" : ""}`} />
            <span>{t("Cập nhật thông tin")}</span>
          </button>
        </div>
      </div>

      {/* Khung cảnh báo nổi bật khi sự kiện bị từ chối (REJECTED) */}
      {eventStatus === "REJECTED" && (
        <div className="p-5 rounded-2xl bg-rose-500/10 border-2 border-rose-500/40 text-rose-600 dark:text-rose-400 space-y-2.5 animate-in fade-in">
          <div className="flex items-center gap-2 font-extrabold text-sm md:text-base">
            <FiAlertCircle className="w-5 h-5 shrink-0 text-rose-500" />
            <span>{changesRequested ? t("Yêu cầu chỉnh sửa") : t("Sự kiện đã bị từ chối phê duyệt!")}</span>
          </div>
          {rejectionReasonText && (
            <p className="text-xs font-semibold whitespace-pre-line">
              <strong>{changesRequested ? t("Nội dung cần chỉnh sửa") : t("Lý do chính từ chối")}:</strong> {rejectionReasonText}
            </p>
          )}
          {rejectionNotesText && (
            <p className="text-xs">
              <strong>{t("Ghi chú hướng dẫn từ Admin")}:</strong> {rejectionNotesText}
            </p>
          )}
          {rejectedFields.length > 0 && (
            <div className="pt-2 border-t border-rose-500/20 text-xs font-bold flex items-center gap-2 flex-wrap">
              <span>{t("Các mục bị Admin đánh dấu lỗi (cần chỉnh sửa)")}:</span>
              {rejectedFields.map((f) => (
                <span key={f} className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] uppercase font-mono shadow-xs">
                  {f === "posterImage" ? t("Poster & Banner") : f === "title" ? t("Tên & Mô tả") : f === "dates" ? t("Thời gian") : f === "tickets" ? t("Danh sách Hạng vé") : f === "location" ? t("Địa điểm") : t("Thanh toán")}
                </span>
              ))}
              {flaggedSteps.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCurrentStep(flaggedSteps[0])}
                  className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/50 bg-white/70 dark:bg-transparent text-rose-700 dark:text-rose-300 text-[11px] font-bold cursor-pointer hover:bg-rose-500/10"
                >
                  <FiArrowRightCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  {t("Đi tới mục cần sửa")}
                </button>
              )}
            </div>
          )}
          {rejectedQuotes.length > 0 && (
            <div className="pt-2 border-t border-rose-500/20 text-xs space-y-1.5">
              <p className="font-bold">{t("Đoạn nội dung cần sửa")}:</p>
              <ul className="space-y-1.5">
                {rejectedQuotes.map((quote) => {
                  const status = quoteStatus(quote, quoteView);
                  return (
                    <li key={`${quote.field}|${quote.text}`} className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-bold uppercase opacity-70">{quote.field === "title" ? t("Tên sự kiện") : t("Mô tả")}</span>
                      <q className="px-1.5 py-0.5 rounded bg-rose-500/15 font-semibold break-words">{quote.text}</q>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${status === "still" ? "bg-rose-600 text-white" : "bg-emerald-600 text-white"}`}>
                        {status === "still" ? t("Còn trong nội dung") : t("Đã sửa")}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Thanh các bước */}
      <CreateEventStepper
        stepTitles={stepTitles}
        currentStep={currentStep}
        onStepClick={(stepNum) => setCurrentStep(stepNum)}
        flaggedSteps={flaggedSteps}
      />

      {flaggedFieldsHere.length > 0 && (
        <div role="note" className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300 space-y-1">
          <p className="font-extrabold flex items-center gap-2">
            <FiAlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            {t("Admin đánh dấu mục này cần chỉnh sửa")}: {flaggedFieldsHere.map((id) => t(flagLabel(id))).join(", ")}
          </p>
          {rejectionNotesText && <p>{rejectionNotesText}</p>}
        </div>
      )}

      {/* Bước 1: thông tin sự kiện (gồm tên, thông tin và logo ban tổ chức) */}
      {currentStep === 1 && (
        <Step1EventInfo
          title={title}
          setTitle={setTitle}
          category={category}
          setCategory={setCategory}
          locationType={locationType}
          setLocationType={setLocationType}
          locationName={locationName}
          setLocationName={setLocationName}
          city={city}
          setCity={setCity}
          ward={ward}
          setWard={setWard}
          address={address}
          setAddress={setAddress}
          posterImage={posterImage}
          setPosterImage={setPosterImage}
          bannerImage={bannerImage}
          setBannerImage={setBannerImage}
          description={description}
          setDescription={setDescription}
          galleryImages={galleryImages}
          setGalleryImages={setGalleryImages}
          organizerName={organizerName}
          setOrganizerName={setOrganizerName}
          organizerInfo={organizerInfo}
          setOrganizerInfo={setOrganizerInfo}
          organizerLogo={organizerLogo}
          setOrganizerLogo={setOrganizerLogo}
          errors={step1Errors}
          onSaveDraft={handleUpdateEvent}
          onNext={handleStep1Next}
        />
      )}

      {/* Bước 2: thời gian và vé */}
      {currentStep === 2 && (
        <Step2TicketsAndTime
          startDate={startDate}
          setStartDate={setStartDate}
          endDate={endDate}
          setEndDate={setEndDate}
          tickets={tickets}
          showtimes={showtimes}
          setShowtimes={setShowtimes}
          errors={step2Errors}
          onOpenAddTicketModal={() => {
            setEditingTicket(null);
            setShowAddTicketModal(true);
          }}
          onEditTicket={handleOpenEditTicketModal}
          onDeleteTicket={handleDeleteTicket}
          onSaveDraft={handleUpdateEvent}
          onBack={() => setCurrentStep(1)}
          onNext={handleStep2Next}
        />
      )}

      {/* Bước 3: cài đặt */}
      {currentStep === 3 && (
        <Step3Settings
          isPrivate={isPrivate}
          setIsPrivate={setIsPrivate}
          confirmationMessage={confirmationMessage}
          setConfirmationMessage={setConfirmationMessage}
          enableCustomQuestions={enableCustomQuestions}
          setEnableCustomQuestions={setEnableCustomQuestions}
          onBack={() => setCurrentStep(2)}
          onNext={() => setCurrentStep(4)}
        />
      )}

      {/* Bước 4: câu hỏi (chỉ hiển thị khi bật câu hỏi khảo sát) */}
      {isQuestionStep && (
        <Step4CustomQuestions
          enableCustomQuestions={enableCustomQuestions}
          setEnableCustomQuestions={setEnableCustomQuestions}
          questionScope={questionScope}
          setQuestionScope={setQuestionScope}
          questions={questions}
          setQuestions={setQuestions}
          onAddQuestion={handleAddQuestion}
          onDeleteQuestion={handleDeleteQuestion}
          onBack={() => setCurrentStep(3)}
          onNext={() => setCurrentStep(5)}
        />
      )}

      {/* Bước 5 (hoặc bước 4 nếu tắt câu hỏi): thông tin thanh toán và hóa đơn VAT */}
      {isLastStep && (
        <Step5PaymentInfo
          accountHolder={accountHolder}
          setAccountHolder={setAccountHolder}
          accountNumber={accountNumber}
          setAccountNumber={setAccountNumber}
          bankName={bankName}
          setBankName={setBankName}
          bankBranch={bankBranch}
          setBankBranch={setBankBranch}
          businessType={businessType}
          setBusinessType={setBusinessType}
          taxName={taxName}
          setTaxName={setTaxName}
          taxAddress={taxAddress}
          setTaxAddress={setTaxAddress}
          taxCode={taxCode}
          setTaxCode={setTaxCode}
          errors={step5Errors}
          isSubmitting={isSubmitting}
          onSaveDraft={handleUpdateEvent}
          onBack={() => setCurrentStep(enableCustomQuestions ? 4 : 3)}
          onSubmit={handleUpdateEvent}
        />
      )}

      {/* Hộp thoại thêm hoặc sửa vé */}
      {showAddTicketModal && (
        <AddTicketModal
          initialTicket={editingTicket}
          onClose={() => {
            setShowAddTicketModal(false);
            setEditingTicket(null);
          }}
          onSave={handleSaveTicket}
        />
      )}

      {/* Hộp thoại gửi thành công */}
      {isSubmitted && <SuccessSubmittedModal title={title} />}

      {/* Hộp thoại xác nhận: hoàn tác yêu cầu duyệt */}
      <ConfirmModal
        isOpen={showCancelApprovalModal}
        title={t("Hủy yêu cầu duyệt sự kiện")}
        message={t(
          'Bạn có chắc chắn muốn hủy yêu cầu duyệt cho sự kiện "{{title}}"? Sự kiện sẽ được chuyển về trạng thái Bản nháp để bạn có thể tiếp tục chỉnh sửa.',
          { title: title || "" }
        )}
        confirmText={t("Hủy yêu cầu duyệt")}
        cancelText={t("Đóng")}
        type="warning"
        isLoading={isCancellingApproval}
        onConfirm={handleCancelApproval}
        onCancel={() => setShowCancelApprovalModal(false)}
      />
    </div>
  );
};

export default EventEditInfo;
