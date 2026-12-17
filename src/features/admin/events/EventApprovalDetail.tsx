import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  FileText,
  Info,
  LayoutGrid,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";

import { AdminDataState } from "@/components/admin/AdminDataState";
import { ModerationCard } from "@/features/admin/components/ModerationCard";
import { SesiScanRiskCard } from "@/features/admin/components/SesiScanRiskCard";
import { SeatCanvas } from "@/features/organizer/event-manage/components/seating/SeatCanvas";
import { getLocale } from "@/i18n";
import { aiApi } from "@/services/aiApi";
import { eventApi } from "@/services/eventApi";
import { PATHS } from "@/routes/paths";
import { ticketApi } from "@/services/ticketApi";
import type { SeatLayoutApiResponse } from "@/types";
import type { AiRiskScoreResponse, RiskEvidence } from "@/types/ai";
import type { CanvasSettings, Seat, StageElement, StructureElement, ZoneBlock } from "@/types/seating";
import { getAiErrorMessage } from "@/utils/aiErrors";
import { approvalListUrl, displayApprovalStatus, normalizeApprovalEvents } from "@/utils/approvalModel";
import type { ApprovalEventRecord } from "@/utils/approvalModel";
import { buildRejectionNotes, quotesFromRisk } from "@/utils/rejectionFeedback";
import { evidenceQuotes, highlightEvidence } from "@/utils/riskHighlight";
import { DEFAULT_CANVAS_SETTINGS } from "@/utils/seatMapHelpers";
import { formatQuantity, getInitialQuantity, getRemainingQuantity } from "@/utils/ticketQuantities";
import { EventApprovalActions } from "./EventApprovalActions";
import { EventModerationHistory } from "./EventModerationHistory";
import {
  MAX_EVENT_SERIALIZED_NOTES_CHARS,
  associateTicketsForShowtimes,
  computeShowtimeSummary,
  evaluateVenueCollision,
  formatEventDate,
  resolveEventCreatedTimestamp,
  resolveHumanSubmitter,
  resolveRequestType,
  resolveTicketStatusLabel,
  summarizeSeatLayout,
  type ShowtimeSaleState,
} from "./eventApprovalHelpers";

const EVENT_MODERATION_CHECKLIST = [
  "Tiêu đề và nội dung phù hợp với chính sách",
  "Thông tin thời gian, địa điểm chính xác",
  "Hạng vé, giá vé và số lượng hợp lệ",
  "Hình ảnh sử dụng rõ ràng, hợp lệ",
  "Không chứa nội dung nhạy cảm, lừa đảo",
  "Hồ sơ Ban tổ chức và thanh toán hợp lệ",
];

const TOOL_BUTTON =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border border-slate-200/90 app-bg-card px-3.5 py-1.5 text-xs font-bold app-text-main shadow-xs hover:border-blue-400 dark:border-zinc-700 cursor-pointer";

const SALE_STATE_META: Record<ShowtimeSaleState, { label: string; className: string }> = {
  on_sale: {
    label: "Đang bán vé",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300",
  },
  upcoming: {
    label: "Sắp mở bán",
    className: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300",
  },
  ended: {
    label: "Ngừng bán online",
    className: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300",
  },
  sold_out: {
    label: "Hết vé",
    className: "border-slate-200 bg-slate-100 text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  },
  unknown: {
    label: "Chưa mở bán",
    className: "border-slate-200 bg-slate-100 text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  },
};

/** Lấy tên khu từ trường {@code zoneName} khi bản ghi dùng tên trường khác. */
function altZoneName(zone: object): string | undefined {
  const value = (zone as { zoneName?: unknown }).zoneName;
  return typeof value === "string" ? value : undefined;
}

function formatTicketPrice(price: unknown, freeLabel: string, unknownLabel: string): string {
  if (typeof price === "number" && Number.isFinite(price)) {
    return price === 0 ? freeLabel : `${price.toLocaleString(getLocale())} đ`;
  }
  return unknownLabel;
}

function TicketTierTable({ tickets }: { tickets: Record<string, unknown>[] }) {
  const { t } = useTranslation();
  return (
    <div className="overflow-x-auto rounded-xl border app-border">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="border-b app-border bg-[#EEF4FC]/80 text-left font-bold app-text-main dark:bg-[var(--bg-table-header)]">
            <th className="px-3 py-2">{t("Hạng vé")}</th>
            <th className="px-3 py-2 text-right">{t("Giá vé")}</th>
            <th className="px-3 py-2 text-right">{t("Số lượng")}</th>
            <th className="px-3 py-2 text-right">{t("Trạng thái")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
          {tickets.map((ticket, tIdx) => {
            const qty = getInitialQuantity(ticket) ?? getRemainingQuantity(ticket);
            const rawStatus = typeof ticket.statusText === "string" && ticket.statusText.trim()
              ? ticket.statusText.trim()
              : typeof ticket.status === "string" && ticket.status.trim()
                ? ticket.status.trim()
                : typeof ticket.ticketTypeStatus === "string" && ticket.ticketTypeStatus.trim()
                  ? ticket.ticketTypeStatus.trim()
                  : null;
            const statusLabel = rawStatus ? resolveTicketStatusLabel(rawStatus) : null;
            return (
              <tr key={typeof ticket.id === "string" ? ticket.id : tIdx} className="app-bg-card">
                <td className="px-3 py-2 font-semibold app-text-main">{String(ticket.name || t("Hạng vé"))}</td>
                <td className="px-3 py-2 text-right font-bold tabular-nums text-blue-600 dark:text-blue-400">
                  {formatTicketPrice(ticket.price, t("Miễn phí"), t("Chưa cập nhật"))}
                </td>
                <td className="px-3 py-2 text-right font-semibold tabular-nums app-text-main">
                  {qty !== undefined ? formatQuantity(qty, t("Chưa cập nhật")) : "—"}
                </td>
                <td className="px-3 py-2 text-right">
                  {statusLabel ? (
                    <span className="inline-flex rounded-md border app-border app-bg-subnav px-2 py-0.5 text-[11px] font-semibold app-text-muted">
                      {t(statusLabel, { defaultValue: statusLabel })}
                    </span>
                  ) : (
                    <span className="app-text-muted">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Trang chi tiết hồ sơ duyệt sự kiện: thông tin sự kiện, SesiScan, trùng lịch địa điểm, sơ đồ ghế, suất diễn/hạng vé, mô tả và thao tác duyệt. */
export function EventApprovalDetail() {
  const { eventId } = useParams<{ eventId: string }>();
  return <EventApprovalWorkspace key={eventId ?? ""} eventId={eventId} />;
}

function EventApprovalWorkspace({ eventId }: { eventId?: string }) {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const organizerId = new URLSearchParams(location.search).get("organizer");
  const listUrl = organizerId
    ? `${PATHS.ADMIN_ORGANIZERS}/${encodeURIComponent(organizerId)}?tab=events`
    : approvalListUrl(location.search);

  const [event, setEvent] = useState<ApprovalEventRecord | null>(null);
  const [allEvents, setAllEvents] = useState<ApprovalEventRecord[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error" | "missing">("loading");
  const [resolvedId, setResolvedId] = useState<string | undefined>();

  const [riskScore, setRiskScore] = useState<AiRiskScoreResponse | null>(null);
  const [isAnalyzingRisk, setIsAnalyzingRisk] = useState(false);
  const [riskError, setRiskError] = useState<string | null>(null);

  const [seatLayout, setSeatLayout] = useState<SeatLayoutApiResponse | null>(null);
  const [seatLayoutState, setSeatLayoutState] = useState<"loading" | "ready" | "error">("loading");
  const [showSeatMapModal, setShowSeatMapModal] = useState(false);

  const [infoOpen, setInfoOpen] = useState(true);
  const [seatMapOpen, setSeatMapOpen] = useState(false);
  const [showtimesOpen, setShowtimesOpen] = useState(true);
  const [expandedShowtimes, setExpandedShowtimes] = useState<Record<string, boolean>>({});
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const [sharedNote, setSharedNote] = useState("");

  const [descEl, setDescEl] = useState<HTMLDivElement | null>(null);
  const [descClips, setDescClips] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const descHeaderRef = useRef<HTMLDivElement>(null);

  const requestVersion = useRef(0);
  const seatLayoutVersion = useRef(0);
  const riskVersion = useRef(0);
  const riskInFlightRef = useRef(false);

  const loadSeatLayout = useCallback(async (targetId: string) => {
    const version = ++seatLayoutVersion.current;
    setSeatLayoutState("loading");
    try {
      const layout = await ticketApi.getSeatLayoutByEventId(targetId, { strict: true });
      if (version !== seatLayoutVersion.current) return;
      if (layout && (layout.draftJson || (layout.zones && layout.zones.length > 0))) {
        setSeatLayout(layout);
      } else {
        setSeatLayout(null);
      }
      setSeatLayoutState("ready");
    } catch {
      if (version === seatLayoutVersion.current) {
        setSeatLayout(null);
        setSeatLayoutState("error");
      }
    }
  }, []);

  const loadEvent = useCallback(async () => {
    const version = ++requestVersion.current;
    try {
      const data = await eventApi.getApprovalEvents("ALL");
      const normalized = normalizeApprovalEvents(data);
      let found = normalized.find((item) => item.id === eventId) ?? null;
      if (!found && organizerId && eventId) {
        const draft = await eventApi.getEventById(eventId);
        if (draft?.eventApprovalStatus === "DRAFT") found = normalizeApprovalEvents([draft])[0] ?? null;
      }
      if (version !== requestVersion.current) return;
      setAllEvents(normalized);
      setEvent(found);
      setResolvedId(eventId);
      setState(found ? "ready" : "missing");
      if (found) {
        void loadSeatLayout(found.id);
      } else {
        setSeatLayout(null);
        setSeatLayoutState("ready");
      }
    } catch {
      if (version !== requestVersion.current) return;
      setResolvedId(eventId);
      setState("error");
    }
  }, [eventId, loadSeatLayout, organizerId]);

  const runRiskAssessment = useCallback(async (targetEvent: ApprovalEventRecord, refresh = false) => {
    if (riskInFlightRef.current && refresh) return;
    const version = ++riskVersion.current;
    riskInFlightRef.current = true;
    setIsAnalyzingRisk(true);
    setRiskError(null);
    try {
      const score = await aiApi.analyzeRiskScore(
        targetEvent.id,
        targetEvent.title || "",
        targetEvent.description || "",
        targetEvent.organizerName || "",
        { refresh },
      );
      if (version !== riskVersion.current) return;
      if (!score || typeof score.risk_score !== "number" || !score.risk_level) {
        throw { response: { status: 502, data: { code: "AI_GENERATION_FAILED" } } };
      }
      setRiskScore(score);
    } catch (error) {
      if (version !== riskVersion.current) return;
      console.error("Risk assessment failed:", error);
      // Lỗi được hiển thị, không bao giờ hiện như điểm 0 màu xanh.
      setRiskScore(null);
      setRiskError(getAiErrorMessage(error));
    } finally {
      if (version === riskVersion.current) {
        riskInFlightRef.current = false;
        setIsAnalyzingRisk(false);
      }
    }
  }, []);

  useEffect(() => {
    const activeRequestVersion = requestVersion;
    const activeSeatLayoutVersion = seatLayoutVersion;
    const activeRiskVersion = riskVersion;
    let cancelled = false;
    queueMicrotask(() => { if (!cancelled) void loadEvent(); });
    return () => {
      cancelled = true;
      activeRequestVersion.current += 1;
      activeSeatLayoutVersion.current += 1;
      activeRiskVersion.current += 1;
    };
  }, [loadEvent]);

  const activeEventId = event?.id;
  useEffect(() => {
    if (!activeEventId || !event || event.eventApprovalStatus === "DRAFT") return;
    let cancelled = false;
    queueMicrotask(() => { if (!cancelled) void runRiskAssessment(event, false); });
    return () => { cancelled = true; };
  }, [activeEventId, event, runRiskAssessment]);

  const parsedCanvasDoc = useMemo<{
    stages: StageElement[];
    structures: StructureElement[];
    seats: Seat[];
    zones: Record<string, ZoneBlock>;
    canvasSettings: CanvasSettings;
  } | null>(() => {
    if (!seatLayout) return null;
    if (seatLayout.draftJson) {
      try {
        const parsed = JSON.parse(seatLayout.draftJson);
        return {
          stages: parsed.stages || [],
          structures: parsed.structures || [],
          seats: parsed.seats || [],
          zones: parsed.zones || {},
          canvasSettings: parsed.canvasSettings || DEFAULT_CANVAS_SETTINGS,
        };
      } catch (e) {
        console.warn("Failed to parse seatLayout draftJson", e);
      }
    }
    if (seatLayout.zones && seatLayout.zones.length > 0) {
      const zMap: Record<string, ZoneBlock> = {};
      seatLayout.zones.forEach((z, idx) => {
        const id = z.id || `zone_${idx}`;
        zMap[id] = {
          id,
          name: z.name || altZoneName(z) || `${t("Khu")} ${idx + 1}`,
          color: z.colorCode || z.fillColor || "#3b82f6",
          fillColor: z.fillColor || z.colorCode || "#3b82f6",
          strokeColor: z.strokeColor || "#2563eb",
          x: z.x ?? (100 + (idx % 3) * 220),
          y: z.y ?? (180 + Math.floor(idx / 3) * 160),
          width: z.width || 200,
          height: z.height || 140,
          capacity: z.capacity || 100,
          rotation: z.rotation || 0,
          curvature: z.curvature || 12,
        };
      });
      return {
        stages: [{
          id: "stage_main",
          type: "stage",
          label: t("SÂN KHẤU CHÍNH"),
          x: 220,
          y: 40,
          width: 360,
          height: 80,
          color: "#1e293b",
          rotation: 0,
        }],
        structures: [],
        seats: [],
        zones: zMap,
        canvasSettings: DEFAULT_CANVAS_SETTINGS,
      };
    }
    return null;
  }, [seatLayout, t]);

  const rawDesc = event?.description || event?.descriptionText || "";
  const isHtmlDesc = Boolean(rawDesc && /<[a-z][\s\S]*>/i.test(rawDesc));
  const formattedDescription = useMemo(() => {
    if (!rawDesc) return "";
    if (isHtmlDesc) {
      return rawDesc.replace(/\n/g, "<br />");
    }
    return rawDesc
      .split(/\n{2,}/)
      .map((para) => `<p class="mb-3">${para.replace(/\n/g, "<br />")}</p>`)
      .join("");
  }, [rawDesc, isHtmlDesc]);

  useEffect(() => {
    if (!descEl) return;
    const measure = () => setDescClips(descEl.scrollHeight > descEl.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(descEl);
    if (descEl.firstElementChild) observer.observe(descEl.firstElementChild);
    return () => observer.disconnect();
  }, [descEl, descExpanded, rawDesc]);

  const toggleDescExpanded = () => {
    if (!descExpanded) {
      setDescExpanded(true);
      return;
    }
    flushSync(() => setDescExpanded(false));
    descHeaderRef.current?.focus({ preventScroll: true });
    descHeaderRef.current?.scrollIntoView?.({ block: "nearest" });
  };

  const renderSesiScanEvidence = (piece: RiskEvidence) => {
    if (piece.field !== "description" || !rawDesc) return null;
    return (
      <button
        type="button"
        title={t("blog.risk.jumpToEvidence")}
        onClick={() => {
          if (!descExpanded) flushSync(() => setDescExpanded(true));
          const container = descEl;
          const marks = Array.from(container?.querySelectorAll("mark") ?? []);
          const target = marks.find((mark) => mark.textContent === piece.text) ?? marks[0] ?? container;
          target?.scrollIntoView?.({ block: "center", behavior: "smooth" });
        }}
        className="inline-flex cursor-pointer items-center gap-1 rounded bg-amber-100/70 px-1.5 py-0.5 text-left text-slate-900 underline decoration-dotted underline-offset-2 hover:bg-amber-200/80 dark:bg-amber-400/20 dark:text-amber-100 dark:hover:bg-amber-400/30"
      >
        <q>{piece.text}</q>
        <ArrowUpRight className="size-3 shrink-0" aria-hidden="true" />
      </button>
    );
  };

  const backButton = (
    <Link to={listUrl} className={TOOL_BUTTON}>
      <ArrowLeft className="size-3.5" aria-hidden="true" />
      {t("Quay lại danh sách")}
    </Link>
  );

  const pageHeading = (
    <header className="space-y-1">
      <nav aria-label={t("Đường dẫn điều hướng")} className="flex flex-wrap items-center gap-x-2 text-xs font-medium app-text-muted">
        <span>{t("Quản lý sự kiện")}</span>
        <span aria-hidden="true">/</span>
        <Link to={listUrl} className="font-semibold text-blue-600 hover:underline dark:text-blue-400">
          {t("Kiểm duyệt sự kiện")}
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page" className="font-bold text-blue-600 dark:text-blue-400">
          {t("Chi tiết yêu cầu kiểm duyệt")}
        </span>
      </nav>
      <h1 className="text-xl font-extrabold tracking-tight app-text-main sm:text-2xl">
        {t("Chi tiết yêu cầu kiểm duyệt")}
      </h1>
      <p className="text-sm app-text-muted">{t("Xem thông tin sự kiện và xử lý yêu cầu kiểm duyệt.")}</p>
    </header>
  );

  if (state === "loading" || resolvedId !== eventId) {
    return (
      <div className="space-y-4">
        {pageHeading}
        <div className="flex items-center justify-between rounded-2xl border app-border app-bg-card px-3.5 py-2.5 shadow-xs">
          {backButton}
        </div>
        <AdminDataState state="loading" />
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="space-y-4">
        {pageHeading}
        <div className="flex items-center justify-between rounded-2xl border app-border app-bg-card px-3.5 py-2.5 shadow-xs">
          {backButton}
        </div>
        <AdminDataState
          state="error"
          onRetry={() => {
            setState("loading");
            void loadEvent();
          }}
          message={t("Không thể tải hồ sơ duyệt sự kiện. Vui lòng thử lại.")}
        />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="space-y-4">
        {pageHeading}
        <div className="flex items-center justify-between rounded-2xl border app-border app-bg-card px-3.5 py-2.5 shadow-xs">
          {backButton}
        </div>
        <AdminDataState
          state="empty"
          message={t("Không tìm thấy hồ sơ này hoặc bạn không có quyền xem.")}
        />
      </div>
    );
  }

  const actionable = event.eventApprovalStatus === "PENDING" || event.eventApprovalStatus === "UPDATE_PENDING";
  const requestType = resolveRequestType(event);
  const statusBadge = displayApprovalStatus(event.eventApprovalStatus);
  const organizerLabel = event.organizerName || t("Ban tổ chức");
  const submitterName = resolveHumanSubmitter(event);
  const createdTimestamp = resolveEventCreatedTimestamp(event);
  const createdTimeText = createdTimestamp ? formatEventDate(createdTimestamp) : undefined;

  const bannerSrc = event.bannerUrl || event.posterImage;
  const collision = evaluateVenueCollision(event, allEvents);
  const seatSummary = summarizeSeatLayout(seatLayout, parsedCanvasDoc?.seats ?? []);
  const showtimes = event.showtimes ?? [];
  const tickets = event.tickets ?? [];
  const associatedTickets = associateTicketsForShowtimes(showtimes, tickets);

  const riskItems = riskScore?.reason_items;
  const candidateQuotes = quotesFromRisk(riskItems);
  const hasEvidence = (riskItems ?? []).some((item) => item.status !== "not_assessed" && item.weight > 0 && (item.evidence?.length ?? 0) > 0);
  const defaultFlags = candidateQuotes.length > 0 ? ["title"] : hasEvidence ? [] : ["posterImage"];
  const estimatedSerializedLength = buildRejectionNotes(defaultFlags, sharedNote, candidateQuotes).length;
  const sidebarNoteTooLong = estimatedSerializedLength > MAX_EVENT_SERIALIZED_NOTES_CHARS;

  const riskStatus = isAnalyzingRisk
    ? "RUNNING"
    : riskError
      ? "FAILED"
      : riskScore
        ? "COMPLETE"
        : "UNSCORED";

  const seatSummaryBadge = (
    <span className="inline-flex items-center rounded-full border app-border app-bg-card px-2.5 py-0.5 text-[11px] font-semibold app-text-muted">
      {seatLayoutState === "loading"
        ? t("Đang tải...")
        : seatLayoutState === "error"
          ? t("Không tải được")
          : seatSummary.mode === "seats"
            ? t("Còn trống {{free}} · Đã giữ {{reserved}}", { free: seatSummary.free, reserved: seatSummary.reserved })
            : seatSummary.mode === "zones"
              ? t("{{zones}} khu vực · {{capacity}} chỗ", { zones: seatSummary.zoneCount, capacity: seatSummary.capacity })
              : t("Vé tự do")}
    </span>
  );

  const hasTaxOrBankInfo = Boolean(
    event.taxName
    || event.taxCode
    || event.taxAddress
    || event.businessType
    || event.accountHolder
    || event.accountNumber
    || event.bankName
    || event.bankBranch,
  );

  const requestInfoRows: Array<{ label: string; value: React.ReactNode }> = [
    {
      label: t("Loại yêu cầu"),
      value: t(requestType === "update" ? "Bản chỉnh sửa" : "Sự kiện mới"),
    },
    {
      label: t("Trạng thái"),
      value: (
        <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${statusBadge.className}`}>
          {t(statusBadge.label)}
        </span>
      ),
    },
    {
      label: t("Ban tổ chức"),
      value: organizerLabel,
    },
    {
      label: t("Người gửi"),
      value: submitterName ?? <span className="app-text-muted">{t("Chưa có thông tin")}</span>,
    },
    {
      label: t("Thời điểm tạo sự kiện"),
      value: createdTimeText ?? <span className="app-text-muted">{t("Chưa có thông tin")}</span>,
    },
    ...(event.registerNewOrganizer
      ? [{
          label: t("Đồng bộ nhận tiền"),
          value: event.draftPayoutSynced === false ? t("Chưa đồng bộ") : t("Đã đồng bộ"),
        }]
      : []),
  ];

  return (
    <div className="space-y-4 pb-24">
      {pageHeading}

      {/* Thanh công cụ gọn trên nền trắng */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border app-border app-bg-card px-3.5 py-2.5 shadow-xs">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          {backButton}
          <div className="min-w-0 space-y-0.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate font-extrabold app-text-main">{event.title}</p>
              <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${statusBadge.className}`}>
                {t(statusBadge.label)}
              </span>
            </div>
            <p className="app-text-muted">{t("Nguồn gửi: {{name}}", { name: organizerLabel })}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {createdTimeText && (
            <span className="inline-flex min-h-8 items-center rounded-full border app-border app-bg-subnav px-3 text-xs font-medium app-text-muted">
              {t("Tạo lúc: {{time}}", { time: createdTimeText })}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setState("loading");
              void loadEvent();
            }}
            className={TOOL_BUTTON}
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            {t("Làm mới")}
          </button>
        </div>
      </div>

      {/* Bố cục 2 cột desktop 68:32 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,68fr)_minmax(17rem,32fr)]">
        <main className="min-w-0 space-y-4">
          {/* 1. Banner sự kiện thật (tỷ lệ ~3.8:1, không overlay, không ảnh giả) */}
          {bannerSrc && (
            <div className="overflow-hidden rounded-2xl border app-border app-bg-card shadow-sm">
              <img
                src={bannerSrc}
                alt={event.title}
                className="aspect-[3.8/1] w-full object-cover"
              />
            </div>
          )}

          {/* 2. Kết quả kiểm duyệt SesiScan */}
          <SesiScanRiskCard
            domain="event"
            assessment={riskScore}
            status={riskStatus}
            loading={isAnalyzingRisk && !riskScore}
            refreshing={isAnalyzingRisk && Boolean(riskScore)}
            error={Boolean(riskError)}
            errorMessage={riskError}
            onRefresh={event.eventApprovalStatus === "DRAFT" ? undefined : () => { void runRiskAssessment(event, true); }}
            renderEvidence={renderSesiScanEvidence}
          />

          {/* 3. Thông tin sự kiện (mặc định mở, có thể thu gọn) */}
          <ModerationCard
            collapsible
            open={infoOpen}
            onToggle={() => setInfoOpen((prev) => !prev)}
            controlsId="event-info-panel"
            icon={<Info className="size-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />}
            title={t("Thông tin sự kiện")}
          >
            <div className="space-y-4 p-4">
              <dl className="grid gap-x-6 gap-y-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="app-text-muted">{t("Ban tổ chức")}</dt>
                  <dd className="mt-0.5 font-semibold app-text-main">{event.organizerName || t("Chưa cập nhật")}</dd>
                </div>
                <div>
                  <dt className="app-text-muted">{t("Thể loại")}</dt>
                  <dd className="mt-0.5 font-semibold app-text-main">{event.categoryName || t("Chưa cập nhật")}</dd>
                </div>
                <div>
                  <dt className="app-text-muted">{t("Địa điểm diễn ra")}</dt>
                  <dd className="mt-0.5 font-semibold app-text-main">
                    {event.locationName || event.address || t("Chưa cập nhật")}
                  </dd>
                  {event.address && event.address !== event.locationName && (
                    <dd className="mt-0.5 app-text-muted">{event.address}</dd>
                  )}
                </div>
                <div>
                  <dt className="app-text-muted">{t("Thời gian diễn ra sự kiện")}</dt>
                  <dd className="mt-0.5 font-semibold app-text-main">
                    {event.datesSummary || formatEventDate(event.startTime) || t("Chưa cập nhật")}
                  </dd>
                </div>
                <div>
                  <dt className="app-text-muted">{t("Giá vé từ")}</dt>
                  <dd className="mt-0.5 font-semibold app-text-main">
                    {formatTicketPrice(event.minPrice, t("Miễn phí"), t("Chưa cập nhật"))}
                  </dd>
                </div>
                <div>
                  <dt className="app-text-muted">{t("Mã hồ sơ")}</dt>
                  <dd className="mt-0.5 font-mono text-[11px] font-semibold app-text-main break-all">{event.id}</dd>
                </div>
              </dl>

              {event.registerNewOrganizer && (
                <div className="border-t app-border pt-3">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider app-text-muted">
                    {t("Đăng ký Ban tổ chức mới")}
                  </p>
                  <dl className="grid gap-x-6 gap-y-2.5 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="app-text-muted">{t("Thông tin liên hệ")}</dt>
                      <dd className="mt-0.5 font-semibold app-text-main break-words">
                        {event.organizerContact || t("Chưa cập nhật")}
                      </dd>
                    </div>
                    <div>
                      <dt className="app-text-muted">{t("Mô tả Ban tổ chức")}</dt>
                      <dd className="mt-0.5 font-semibold whitespace-pre-wrap break-words app-text-main">
                        {event.organizerInfo || t("Chưa cập nhật")}
                      </dd>
                    </div>
                    {event.organizerLogo && (
                      <div>
                        <dt className="app-text-muted">{t("Logo Ban tổ chức")}</dt>
                        <dd className="mt-1">
                          <img
                            className="size-12 rounded-md border app-border object-cover"
                            alt={event.organizerName || t("Ban tổ chức")}
                            src={event.organizerLogo}
                          />
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              )}

              {hasTaxOrBankInfo && (
                <div className="border-t app-border pt-3">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider app-text-muted">
                    {t("Hồ Sơ Tổ Chức")}
                  </p>
                  <dl className="grid gap-x-6 gap-y-2.5 text-xs sm:grid-cols-2">
                    {[
                      [t("Đơn vị / Cá nhân"), event.taxName],
                      [t("Mã số thuế"), event.taxCode],
                      [t("Địa chỉ"), event.taxAddress],
                      [t("Loại hình"), event.businessType],
                      [t("Chủ tài khoản"), event.accountHolder],
                      [t("Số tài khoản"), event.accountNumber],
                      [t("Ngân hàng"), [event.bankName, event.bankBranch].filter(Boolean).join(" · ")],
                    ]
                      .filter((entry): entry is [string, string] => Boolean(entry[1]))
                      .map(([label, value]) => (
                        <div key={label}>
                          <dt className="app-text-muted">{label}</dt>
                          <dd className="mt-0.5 font-semibold app-text-main break-words">{value}</dd>
                        </div>
                      ))}
                  </dl>
                </div>
              )}
            </div>
          </ModerationCard>

          {/* 4. Kết quả kiểm tra trùng lịch địa điểm */}
          <section
            aria-label={t("Kiểm tra trùng lịch địa điểm")}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-xs shadow-xs ${
              collision.status === "conflict"
                ? "border-rose-200 bg-rose-50/90 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200"
                : collision.status === "clear"
                  ? "border-emerald-200 bg-emerald-50/90 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200"
                  : "border-slate-200 bg-slate-50/90 app-text-main dark:border-zinc-800 dark:bg-zinc-900/50"
            }`}
          >
            <div className="mt-0.5 shrink-0">
              {collision.status === "conflict" ? (
                <AlertTriangle className="size-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              ) : collision.status === "clear" ? (
                <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              ) : (
                <Info className="size-4 text-slate-500 dark:text-zinc-400" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="font-bold">
                {collision.status === "conflict"
                  ? t("Phát hiện trùng lịch tại địa điểm này!")
                  : collision.status === "clear"
                    ? t("Không phát hiện trùng lịch tại địa điểm này")
                    : t("Chưa đủ dữ liệu kiểm tra trùng lịch")}
              </h3>
              {collision.status === "conflict" && (
                <p className="leading-relaxed">
                  {t("Địa điểm")} <strong className="underline">{collision.venueLabel}</strong>{" "}
                  {t("đang bị trùng thời gian với sự kiện")}{" "}
                  <strong className="underline">"{collision.conflicts[0].title}"</strong>{" "}
                  ({collision.conflicts[0].timeSlot}). {t("Vui lòng kiểm tra kỹ trước khi duyệt.")}
                </p>
              )}
              {collision.status === "clear" && (
                <p className="opacity-90">
                  {t("Địa điểm")} {collision.venueLabel}{" "}
                  {t("khả dụng và không có xung đột lịch với sự kiện nào khác trong hệ thống.")}
                </p>
              )}
              {collision.status === "insufficient" && (
                <p className="app-text-muted">
                  {collision.reason === "missing_location"
                    ? t("Sự kiện chưa thiết lập địa điểm cụ thể nên chưa thể đối chiếu lịch.")
                    : collision.reason === "missing_time"
                      ? t("Sự kiện chưa có khoảng thời gian bắt đầu/kết thúc hợp lệ để đối chiếu trùng lịch.")
                      : t("Chưa thể xác nhận trống lịch do có sự kiện khác cùng địa điểm chưa đầy đủ thời gian bắt đầu/kết thúc.")}
                </p>
              )}
            </div>
          </section>

          {/* 5. Sơ đồ chỗ ngồi (mặc định đóng, kèm tóm tắt ghế trống/đã giữ hoặc lỗi tải rõ ràng) */}
          <ModerationCard
            collapsible
            open={seatMapOpen}
            onToggle={() => setSeatMapOpen((prev) => !prev)}
            controlsId="event-seatmap-panel"
            icon={<ShieldCheck className="size-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />}
            title={t("Sơ đồ chỗ ngồi (SeatMap)")}
            headerRight={seatSummaryBadge}
          >
            <div className="space-y-3 p-4">
              {seatLayoutState === "error" ? (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <p className="text-amber-800 dark:text-amber-300">
                    {t("Không tải được sơ đồ chỗ ngồi. Vui lòng thử lại.")}
                  </p>
                  <button
                    type="button"
                    onClick={() => { void loadSeatLayout(event.id); }}
                    className="cursor-pointer rounded-full border app-border app-bg-card px-3 py-1 font-bold text-blue-600 hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-950/40"
                  >
                    {t("Thử lại")}
                  </button>
                </div>
              ) : seatLayout ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs app-text-muted">
                      {seatSummary.mode === "seats"
                        ? t("{{total}} ghế ({{free}} trống, {{reserved}} đã giữ/khóa) · {{zones}} khu vực", {
                            total: seatSummary.total,
                            free: seatSummary.free,
                            reserved: seatSummary.reserved,
                            zones: seatSummary.zoneCount,
                          })
                        : t("Sự kiện có thiết kế sơ đồ ghế ngồi phân khu")}
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowSeatMapModal(true)}
                      className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-blue-200 app-bg-card px-3 text-xs font-bold text-blue-600 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-300 dark:hover:bg-blue-950/40"
                    >
                      <Eye className="size-3.5" aria-hidden="true" />
                      <span>{t("Xem Sơ đồ ghế")}</span>
                    </button>
                  </div>

                  {Boolean(seatLayout.zones?.length) && (
                    <div className="flex flex-wrap gap-2">
                      {seatLayout.zones?.map((zone, idx) => (
                        <div
                          key={zone.id || idx}
                          className="flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-medium"
                          style={{
                            borderColor: zone.colorCode || zone.strokeColor || "#3b82f6",
                            backgroundColor: `${zone.fillColor || zone.colorCode || "#3b82f6"}15`,
                          }}
                        >
                          <span
                            className="size-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: zone.colorCode || zone.fillColor || "#3b82f6" }}
                          />
                          <span className="font-bold app-text-main">{zone.name || altZoneName(zone) || t("Khu vực")}</span>
                          <span className="font-mono text-[11px] app-text-muted">({zone.capacity || 0} {t("chỗ")})</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs app-text-muted">
                  {seatLayoutState === "loading"
                    ? t("Đang tải...")
                    : t("Sự kiện không sử dụng sơ đồ ghế ngồi (Vé tự do)")}
                </p>
              )}
            </div>
          </ModerationCard>

          {/* 6. Thông tin Suất diễn & Hạng vé (thẻ ngoài mở sẵn, từng suất diễn đóng mặc định) */}
          <ModerationCard
            collapsible
            open={showtimesOpen}
            onToggle={() => setShowtimesOpen((prev) => !prev)}
            controlsId="event-showtimes-panel"
            icon={<LayoutGrid className="size-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />}
            title={t("Thông tin Suất diễn & Hạng vé")}
          >
            <div className="space-y-3 p-4">
              {showtimes.length > 0 ? (
                <div className="space-y-2.5">
                  {showtimes.map((showtime, index) => {
                    const key = showtime.id || `st-${index}`;
                    const isExpanded = Boolean(expandedShowtimes[key]);
                    const stTickets = associatedTickets.byShowtimeIndex[index] ?? [];
                    const summary = computeShowtimeSummary(showtime, stTickets);
                    const saleMeta = SALE_STATE_META[summary.saleState];
                    const scheduleText = [formatEventDate(showtime.startTime), formatEventDate(showtime.endTime)]
                      .filter(Boolean)
                      .join(" – ");
                    const saleWindowText = [formatEventDate(showtime.saleStartTime), formatEventDate(showtime.saleEndTime)]
                      .filter(Boolean)
                      .join(" – ");

                    return (
                      <div key={key} className="overflow-hidden rounded-xl border app-border app-bg-subnav">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          aria-controls={`showtime-body-${key}`}
                          onClick={() => setExpandedShowtimes((prev) => ({ ...prev, [key]: !prev[key] }))}
                          className="flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-100/70 dark:hover:bg-zinc-800/50"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold app-text-main">
                                {showtime.name || `${t("Suất diễn")} ${index + 1}`}
                              </span>
                              <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${saleMeta.className}`}>
                                {t(saleMeta.label)}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] app-text-muted">
                              {scheduleText && <span>{t("Lịch diễn:")} {scheduleText}</span>}
                              {saleWindowText && <span>{t("Mở bán:")} {saleWindowText}</span>}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2 text-[11px] font-semibold app-text-muted">
                            <span>
                              {t("{{count}} hạng vé", { count: summary.tierCount })}
                              {summary.totalQuantity !== null ? ` · ${summary.totalQuantity.toLocaleString(getLocale())} ${t("vé")}` : ""}
                            </span>
                            <ChevronDown
                              className={`size-4 transition-transform duration-150 ${isExpanded ? "rotate-180" : ""}`}
                              aria-hidden="true"
                            />
                          </div>
                        </button>

                        <div id={`showtime-body-${key}`} hidden={!isExpanded} className="border-t app-border app-bg-card p-3">
                          {isExpanded && (
                            stTickets.length > 0 ? (
                              <TicketTierTable tickets={stTickets} />
                            ) : (
                              <p className="text-xs italic app-text-muted">
                                {t("Chưa có thông tin hạng vé cho suất diễn này.")}
                              </p>
                            )
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {associatedTickets.eventWideTickets.length > 0 && (
                <div className="space-y-2">
                  {showtimes.length > 0 && (
                    <h3 className="text-xs font-bold app-text-main">{t("Hạng vé chung sự kiện")}</h3>
                  )}
                  <TicketTierTable tickets={associatedTickets.eventWideTickets} />
                </div>
              )}

              {showtimes.length === 0 && associatedTickets.eventWideTickets.length === 0 && (
                <p className="text-xs app-text-muted">{t("Sự kiện chưa có suất diễn hoặc hạng vé nào.")}</p>
              )}
            </div>
          </ModerationCard>

          {/* 7. Nội dung mô tả chi tiết sự kiện (~240px preview, mở rộng/thu gọn trực tiếp) */}
          <ModerationCard
            icon={<FileText className="size-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />}
            title={t("Nội dung mô tả chi tiết sự kiện")}
            headingId="event-description-heading"
          >
            <div ref={descHeaderRef} tabIndex={-1} className="px-4 pt-4">
              <div
                id="event-description-preview"
                ref={setDescEl}
                className={descExpanded ? undefined : "max-h-[240px] overflow-clip"}
              >
                {rawDesc && !isHtmlDesc ? (
                  <div
                    data-testid="event-description"
                    className="max-w-none text-sm leading-relaxed app-text-main break-words whitespace-pre-line"
                  >
                    {highlightEvidence(rawDesc, evidenceQuotes(riskScore?.reason_items))}
                  </div>
                ) : (
                  <div
                    data-testid="event-description"
                    className="prose dark:prose-invert max-w-none text-sm leading-relaxed app-text-main break-words whitespace-pre-line [&_img]:my-3 [&_img]:max-h-[500px] [&_img]:w-auto [&_img]:rounded-lg [&_p]:mb-3 [&_video]:max-w-full [&_video]:rounded-lg"
                    dangerouslySetInnerHTML={{ __html: formattedDescription || t("Chưa cập nhật") }}
                  />
                )}
              </div>
            </div>

            {descExpanded || descClips ? (
              <div className="mt-4 border-t border-slate-100 px-4 py-2.5 text-center dark:border-zinc-800">
                <button
                  type="button"
                  aria-controls="event-description-preview"
                  aria-expanded={descExpanded}
                  onClick={toggleDescExpanded}
                  className="inline-flex cursor-pointer items-center gap-1 px-3 py-1 text-xs font-bold text-blue-600 hover:underline dark:text-blue-400"
                >
                  <span>{t(descExpanded ? "Thu gọn nội dung" : "Xem đầy đủ nội dung")}</span>
                  {descExpanded ? (
                    <ChevronUp className="size-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="size-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            ) : (
              <div className="pb-4" />
            )}
          </ModerationCard>

          {/* Câu hỏi đăng ký (nếu có) */}
          {Boolean(event.customQuestions?.length) && (
            <ModerationCard title={t("Câu hỏi đăng ký")}>
              <div className="divide-y divide-slate-100 px-4 py-2 dark:divide-zinc-800">
                {event.customQuestions?.map((question, index) => (
                  <div key={typeof question.id === "string" ? question.id : index} className="py-2.5 text-xs">
                    <p className="font-semibold app-text-main">
                      {typeof question.title === "string" && question.title.trim()
                        ? question.title
                        : `${t("Câu hỏi")} ${index + 1}`}
                      {question.isRequired === true ? ` · ${t("Bắt buộc")}` : ""}
                    </p>
                    {typeof question.description === "string" && question.description.trim() && (
                      <p className="mt-0.5 app-text-muted">{question.description}</p>
                    )}
                  </div>
                ))}
              </div>
            </ModerationCard>
          )}
        </main>

        {/* Thanh bên phải: tiêu đề thẻ trơn không icon */}
        <aside className="min-w-0 space-y-4">
          <ModerationCard title={t("Thông tin yêu cầu")}>
            <dl className="divide-y divide-slate-100 px-4 py-1 text-xs dark:divide-zinc-800/80">
              {requestInfoRows.map(({ label, value }) => (
                <div key={label} className="flex items-baseline justify-between gap-3 py-2">
                  <dt className="shrink-0 app-text-muted">{label}</dt>
                  <dd className="min-w-0 break-words text-right font-semibold app-text-main">{value}</dd>
                </div>
              ))}
            </dl>
          </ModerationCard>

          <ModerationCard title={t("Checklist kiểm duyệt")}>
            <ul className="space-y-1.5 px-4 py-3">
              {EVENT_MODERATION_CHECKLIST.map((item, idx) => (
                <li key={item}>
                  <label className="flex cursor-pointer items-start gap-2.5 py-0.5 text-xs leading-snug app-text-main">
                    <input
                      type="checkbox"
                      checked={Boolean(checkedItems[idx])}
                      onChange={(e) => setCheckedItems((prev) => ({ ...prev, [idx]: e.target.checked }))}
                      className="mt-0.5 accent-[var(--color-brand-primary)]"
                    />
                    <span>{t(item)}</span>
                  </label>
                </li>
              ))}
            </ul>
          </ModerationCard>

          {actionable && (
            <ModerationCard title={t("Ghi chú kiểm duyệt")}>
              <div className="space-y-2 p-4">
                <p className="text-[11px] leading-relaxed app-text-muted">
                  {t("Tùy chọn. Chỉ gửi cho Ban tổ chức khi chọn \"Yêu cầu chỉnh sửa\" hoặc \"Từ chối duyệt\"; không lưu khi phê duyệt.")}
                </p>
                <label htmlFor="event-moderation-note" className="sr-only">
                  {t("Ghi chú kiểm duyệt")}
                </label>
                <div className="relative">
                  <textarea
                    id="event-moderation-note"
                    rows={3}
                    value={sharedNote}
                    placeholder={t("Nhập ghi chú cho quá trình kiểm duyệt...")}
                    onChange={(e) => setSharedNote(e.target.value)}
                    className="w-full rounded-xl border app-border app-bg-page px-3 py-2 pb-6 text-xs app-text-main placeholder:app-text-muted focus:border-blue-500 focus:outline-none"
                  />
                  <span className={`pointer-events-none absolute right-3 bottom-2 text-[11px] tabular-nums ${sidebarNoteTooLong ? "font-bold text-rose-600 dark:text-rose-400" : "app-text-muted"}`}>
                    {estimatedSerializedLength}/{MAX_EVENT_SERIALIZED_NOTES_CHARS}
                  </span>
                </div>
                {sidebarNoteTooLong && (
                  <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {t("Nội dung phản hồi (bao gồm ghi chú, mục đánh dấu và trích dẫn) vượt quá giới hạn {{max}} ký tự.", { max: MAX_EVENT_SERIALIZED_NOTES_CHARS })}
                  </p>
                )}
              </div>
            </ModerationCard>
          )}

          <ModerationCard title={t("Quyết định kiểm duyệt")}>
            <div className="p-4">
              <EventApprovalActions
                key={event.id}
                event={event}
                riskItems={riskScore?.reason_items}
                externalNotes={sharedNote}
                onExternalNotesChange={setSharedNote}
                onSuccess={() => navigate(listUrl)}
              />
            </div>
          </ModerationCard>

          <EventModerationHistory
            moderationHistory={event.moderationHistory}
            riskScore={riskScore}
          />
        </aside>
      </div>

      {/* Hộp thoại sơ đồ ghế với canvas tương tác thật */}
      {showSeatMapModal && seatLayout && createPortal(
        <div className="fixed inset-0 z-[99999] flex min-h-screen w-screen items-center justify-center bg-black/80 p-4 backdrop-blur-sm md:p-6">
          <div className="relative flex h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border app-border app-bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b app-border app-bg-subnav p-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <div>
                  <h3 className="text-base font-bold app-text-main">
                    {t("Sơ đồ ghế (Interactive Canvas):")} {event.title}
                  </h3>
                  <p className="text-xs app-text-muted">
                    {t("Xem trực tiếp phân khu và ghế ngồi dưới dạng Canvas 2D")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label={t("Đóng")}
                onClick={() => setShowSeatMapModal(false)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>

            <div className="relative w-full flex-1 overflow-hidden bg-slate-950">
              {parsedCanvasDoc ? (
                <SeatCanvas
                  seats={parsedCanvasDoc.seats}
                  stages={parsedCanvasDoc.stages}
                  structures={parsedCanvasDoc.structures}
                  zones={parsedCanvasDoc.zones}
                  canvasSettings={parsedCanvasDoc.canvasSettings}
                  isAttendeeMode={true}
                  selectedSeatIds={[]}
                  setSelectedSeatIds={() => {}}
                  selectedStageId={null}
                  setSelectedStageId={() => {}}
                  selectedStructureId={null}
                  setSelectedStructureId={() => {}}
                  selectedZoneId={null}
                  setSelectedZoneId={() => {}}
                  onUpdateSeats={() => {}}
                  onUpdateStages={() => {}}
                  onUpdateStructures={() => {}}
                  onUpdateZones={() => {}}
                  onDeleteSelected={() => {}}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-sm text-slate-400">
                  {t("Không thể tải sơ đồ ghế dạng Canvas")}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t app-border app-bg-subnav p-4 text-xs app-text-muted">
              <span>
                {t("Khu vực:")} {seatLayout.zones?.length || 0} | {t("Tổng chỗ:")}{" "}
                {seatLayout.zones?.reduce((sum, z) => sum + (z.capacity || 0), 0) || 0}
              </span>
              <button
                type="button"
                onClick={() => setShowSeatMapModal(false)}
                className="cursor-pointer rounded-lg border app-border app-bg-card px-4 py-2 font-bold app-text-main transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t("Đóng")}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

export default EventApprovalDetail;
