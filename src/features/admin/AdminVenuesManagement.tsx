import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { FilterChipGroup, type FilterChipOption } from "@/components/common/FilterChip";
import {
  BlogExport,
  BlogFilterPanel,
  BlogFilterSearch,
  BlogFilterSelect,
  BlogPagination,
  BlogRefresh,
} from "@/components/blog/management/BlogManagementTable";
import "@/components/blog/management/blogManagement.css";
import { writeAdminExcel } from "@/utils/adminExcel";
import { venueApi } from "@/services/venueApi";
import type { VenueApiData } from "@/types";
import { VenueDeleteModal } from "./components/venues/VenueDeleteModal";
import { VenueModal, type VenueFormData } from "./components/venues/VenueModal";
import { VenueTable } from "./components/venues/VenueTable";
import { compareVenues, VENUE_PRIVATE, VENUE_PUBLIC, venueFormatLabel, venueVerificationLabel, type AdminVenue, type VenueSort, type VenueSortKey } from "./components/venues/adminVenueModel";
import { AdminVenueSeatmapModal } from "./components/venues/AdminVenueSeatmapModal";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";

type Status = "ALL" | "PUBLIC" | "PRIVATE" | "VERIFIED" | "UNVERIFIED";
const PAGE_SIZE = 10;

/** Chuyển dữ liệu địa điểm từ API sang `AdminVenue`, điền giá trị mặc định cho các trường thiếu. */
function mapVenue(v: VenueApiData): AdminVenue {
  return {
    id: String(v.id),
    name: v.name,
    address: v.address ?? "",
    city: v.city ?? "",
    ward: v.ward ?? "",
    capacity: v.capacity ?? 0,
    capacityKnown: v.capacity != null,
    type: v.type ? (v.type.trim().toLowerCase() as AdminVenue["type"]) : undefined,
    verified: v.verified === true,
    isPublic: v.isPublic !== false,
    organizerId: v.organizerId,
    seatmapTemplate: v.seatmapTemplate,
    eventsHosted: v.eventsHosted ?? 0,
    eventsHostedKnown: v.eventsHosted != null,
    bookings: []
  };
}

/**
 * Trang quản lý địa điểm của admin: danh sách có tìm kiếm, lọc theo trạng thái và thành phố, phân trang; thêm, sửa, xóa,
 * xác minh/bỏ xác minh địa điểm và xem mẫu sơ đồ ghế. Mỗi lần tải dùng số phiên bản để bỏ qua kết quả cũ.
 */
export function AdminVenuesManagement() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const translateRef = useRef(t);
  const [venues, setVenues] = useState<AdminVenue[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [refreshError, setRefreshError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState<"PUBLIC" | "PRIVATE" | "">("");
  const [verification, setVerification] = useState<"VERIFIED" | "UNVERIFIED" | "">("");
  const [city, setCity] = useState("");
  const [formatFilter, setFormatFilter] = useState("");
  const [minCapacity, setMinCapacity] = useState<number | null>(null);
  const [filterKey, setFilterKey] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [sort, setSort] = useState<VenueSort | null>(null);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [open, setOpen] = useState(false);
  const [editingFromList, setEditing] = useState<AdminVenue | null>(null);
  const linkedVenue = venues.find((venue) => venue.id === searchParams.get("venue"));
  const editing = open ? editingFromList : linkedVenue ?? null;
  const [deleting, setDeleting] = useState<AdminVenue | null>(null);
  const [verifyingVenue, setVerifyingVenue] = useState<AdminVenue | null>(null);
  const [seatmapVenue, setSeatmapVenue] = useState<AdminVenue | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const deleteLock = useRef(false);
  // ponytail: chỉ xác minh một địa điểm mỗi lần; dùng khóa theo từng dòng nếu cần xác minh đồng thời.
  const anyVerifyLock = useRef(false);
  const mounted = useRef(true);
  const loadedOnce = useRef(false);
  const requestVersion = useRef(0);
  useEffect(() => { translateRef.current = t; }, [t]);

  /**
   * Tải danh sách địa điểm từ API và cập nhật trạng thái; bỏ qua kết quả của lần gọi đã cũ hoặc khi component đã gỡ.
   * @param afterMutation true khi tải lại sau thao tác ghi (lỗi lúc này chỉ cảnh báo, không đổi sang trạng thái lỗi)
   */
  const load = useCallback(async (afterMutation = false) => {
    const version = ++requestVersion.current;
    if (!afterMutation) {
      if (loadedOnce.current) setRefreshing(true);
      else setLoadState("loading");
    }
    try {
      const data = await venueApi.getAdminVenues();
      if (!mounted.current || version !== requestVersion.current) return;
      setVenues(data.map(mapVenue));
      loadedOnce.current = true;
      setLoadState("ready");
      setRefreshError(false);
    } catch {
      if (!mounted.current || version !== requestVersion.current) return;
      if (afterMutation) {
        setRefreshError(true);
        toast.warning(translateRef.current("Thao tác đã được máy chủ chấp nhận, nhưng không thể tải lại danh sách. Hãy thử tải lại để xác nhận."), { duration: 6000 });
      } else if (loadedOnce.current) setRefreshError(true);
      else setLoadState("error");
    } finally {
      if (mounted.current && version === requestVersion.current) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    queueMicrotask(() => void load());
    return () => { mounted.current = false; };
  }, [load]);

  /** Bật hoặc tắt xác minh của một địa điểm; chỉ cho một thao tác xác minh chạy tại một thời điểm. */
  const toggle = async (venue: AdminVenue) => {
    if (anyVerifyLock.current) return;
    anyVerifyLock.current = true;
    setBusyId(venue.id);
    try {
      const updated = await venueApi.toggleVerifyVenue(venue.id);
      if (!updated) throw new Error("Verify failed");
      setVenues(current => current.map(item => item.id === venue.id ? mapVenue(updated) : item));
      toast.success(updated.verified ? t("Đã xác minh địa điểm") : t("Đã bỏ xác minh địa điểm"));
      await load(true);
    } catch { toast.error(t("Không thể thay đổi trạng thái xác minh."), { duration: 6000 }); }
    finally { anyVerifyLock.current = false; setBusyId(null); }
  };

  /**
   * Tạo mới hoặc cập nhật địa điểm từ biểu mẫu rồi tải lại danh sách.
   * @param form dữ liệu biểu mẫu
   * @returns true nếu máy chủ lưu thành công
   */
  const save = async (form: VenueFormData): Promise<boolean> => {
    const payload = {
      name: form.name.trim(),
      address: form.address.trim(),
      city: form.city.trim(),
      ward: form.ward?.trim() ?? "",
      capacity: form.capacity,
      type: form.type ?? "indoor",
      verified: form.verified,
      isPublic: form.isPublic !== false,
    };
    const saved = editing ? await venueApi.updateVenue(editing.id, payload) : await venueApi.createVenue(payload);
    if (!saved) return false;
    setVenues(current => editing
      ? current.map(item => item.id === editing.id ? mapVenue(saved) : item)
      : [mapVenue(saved), ...current]);
    await load(true);
    toast.success(editing ? t("Đã cập nhật địa điểm") : t("Đã thêm địa điểm"));
    return true;
  };

  /** Xóa địa điểm đang chờ xác nhận xóa; có khóa chống bấm lặp và ghi lỗi để hiển thị nếu thất bại. */
  const confirmDelete = async () => {
    if (!deleting || deleteLock.current) return;
    deleteLock.current = true;
    setDeletePending(true);
    setDeleteError("");
    try {
      if (!await venueApi.deleteVenue(deleting.id)) throw new Error("Delete failed");
      setVenues(current => current.filter(item => item.id !== deleting.id));
      setDeleting(null);
      await load(true);
      toast.success(t("Đã xóa địa điểm"));
    } catch { setDeleteError(t("Không thể xóa địa điểm. Vui lòng thử lại.")); }
    finally { deleteLock.current = false; setDeletePending(false); }
  };

  const locale = i18n.resolvedLanguage || "vi";
  const formatNumber = new Intl.NumberFormat(locale);
  const query = search.trim().toLocaleLowerCase(locale);
  const filtered = venues.filter(venue =>
    (!query || [venue.name, venue.address, venue.ward, venue.city].some(value => value.toLocaleLowerCase(locale).includes(query)))
    && (!city || venue.city === city)
    && (!formatFilter || (venue.type ?? "").trim().toLowerCase() === formatFilter)
    && (!scope || (venue.isPublic !== false) === (scope === "PUBLIC"))
    && (!verification || venue.verified === (verification === "VERIFIED"))
    && (minCapacity === null || (venue.capacityKnown && venue.capacity >= minCapacity)));
  if (sort) {
    const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
    filtered.sort((a, b) => compareVenues(a, b, sort, collator));
  }
  const safePage = Math.min(page, Math.max(0, Math.ceil(filtered.length / pageSize) - 1));
  const visible = filtered.slice(safePage * pageSize, (safePage + 1) * pageSize);
  const cities = [...new Set(venues.map(venue => venue.city).filter(Boolean))].sort((a, b) => a.localeCompare(b, locale));
  const selectedChips: Status[] = [scope, verification].filter((value): value is Exclude<Status, "ALL"> => Boolean(value));
  const chipOptions: (FilterChipOption & { value: Status; count: number })[] = [
    { value: "ALL", label: t("Tất cả"), count: venues.length },
    { value: "PUBLIC", label: t(VENUE_PUBLIC), count: venues.filter(venue => venue.isPublic !== false).length, semanticColor: "processing" },
    { value: "PRIVATE", label: t(VENUE_PRIVATE), count: venues.filter(venue => venue.isPublic === false).length, semanticColor: "review" },
    { value: "VERIFIED", label: t("Đã xác minh"), count: venues.filter(venue => venue.verified).length, semanticColor: "success" },
    { value: "UNVERIFIED", label: t("Chưa xác minh"), count: venues.filter(venue => !venue.verified).length, semanticColor: "failure" },
  ];
  const reset = () => {
    setSearch("");
    setCity("");
    setFormatFilter("");
    setScope("");
    setVerification("");
    setMinCapacity(null);
    setPage(0);
  };

  const sortBy = (key: VenueSortKey) => {
    setSort(current => ({
      key,
      direction: current?.key === key
        ? current.direction === "asc" ? "desc" : "asc"
        : key === "capacity" || key === "events" ? "desc" : "asc",
    }));
    setPage(0);
  };

  const exportVenues = async () => {
    if (exporting || !filtered.length) return;
    setExporting(true);
    try {
      const formatHeader = t("venue.format");
      const rows: (string | number)[][] = [
        [t("STT"), t("Tên địa điểm"), t("Địa chỉ chi tiết"), t("Thành phố"), t("Sức chứa"),
          t("Số sự kiện"), formatHeader, t("Loại địa điểm"), t("Trạng thái xác minh")],
        ...filtered.map((venue, index) => {
          const formatLabel = venueFormatLabel(venue.type);
          return [
            index + 1, venue.name, [venue.address, venue.ward].filter(Boolean).join(", "), venue.city,
            venue.capacityKnown ? venue.capacity : "",
            venue.eventsHostedKnown ? venue.eventsHosted : "",
            formatLabel ? t(formatLabel) : "",
            t(venue.isPublic === false ? VENUE_PRIVATE : VENUE_PUBLIC), t(venueVerificationLabel(venue)),
          ];
        }),
      ];
      await writeAdminExcel(rows, "Venues", "HaloTicket-Venues.xlsx");
    } catch {
      toast.error(t("Không thể xuất file Excel. Vui lòng thử lại."));
    } finally {
      setExporting(false);
    }
  };

  const loadError = loadState === "error" ? t("Không thể tải địa điểm.") : undefined;
  const emptyLabel = venues.length === 0 ? t("Chưa có địa điểm nào.") : t("Không tìm thấy địa điểm nào phù hợp.");

  return <div className="blog-management-workspace venue-management-workspace min-w-0 space-y-3 pb-24">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="space-y-2.5">
        <nav aria-label={t("Đường dẫn điều hướng")} className="flex flex-wrap items-center gap-2.5 text-xs font-semibold">
          <span className="text-brand-primary">{t("Quản lý sự kiện")}</span>
          <span aria-hidden="true" className="app-text-muted">/</span>
          <span aria-current="page">{t("Quản lý địa điểm")}</span>
        </nav>
        <div className="space-y-0.5">
          <h1 className="blog-management-page-title">{t("Quản lý địa điểm")}</h1>
          <p className="text-sm app-text-muted">{t("Quản lý địa điểm tổ chức sự kiện và sơ đồ chỗ ngồi trên hệ thống.")}</p>
        </div>
      </div>
      <button type="button" onClick={() => { setEditing(null); setOpen(true); }}
        className="blog-management-button blog-management-create">
        <Plus size={16} aria-hidden="true" />{t("Thêm địa điểm mới")}
      </button>
    </header>

    <BlogFilterPanel
      key={filterKey}
      advancedLabel={t("Bộ lọc nâng cao")}
      advancedFilters={{
        minCapacity: (
          <label className="blog-filter-date">
            <span>{t("Sức chứa tối thiểu")}</span>
            <input type="number" min={0} step={1} name="minCapacity" className="blog-management-control w-44 max-w-full" />
          </label>
        ),
      }}
      onApply={form => {
        setSearch(String(form.get("keyword") ?? ""));
        setCity(String(form.get("city") ?? ""));
        setFormatFilter(String(form.get("format") ?? ""));
        const capacity = form.get("minCapacity");
        setMinCapacity(capacity ? Number(capacity) : null);
        setPage(0);
      }}
      onClear={reset}
      chips={(
        <FilterChipGroup<Status>
          label={t("Lọc địa điểm")}
          value={selectedChips.length ? selectedChips : "ALL"}
          onChange={value => {
            if (value === "ALL") { setScope(""); setVerification(""); }
            else if (value === "PUBLIC" || value === "PRIVATE") setScope(current => current === value ? "" : value);
            else setVerification(current => current === value ? "" : value);
            setPage(0);
          }}
          options={chipOptions.map(option => ({
            ...option,
            count: loadState === "ready" ? formatNumber.format(option.count) : undefined,
            reserveCount: loadState === "loading",
          }))}
        />
      )}
    >
      <BlogFilterSearch label={t("Tìm theo tên, địa chỉ, thành phố...")} />
      <BlogFilterSelect label={t("Thành phố")} name="city">
        <option value="">{t("Tất cả thành phố")}</option>
        {cities.map(value => <option key={value} value={value}>{value}</option>)}
      </BlogFilterSelect>
      <BlogFilterSelect label={t("venue.format")} aria-label={t("Lọc theo loại hình")} name="format">
        <option value="">{t("Tất cả")}</option>
        <option value="indoor">{t("Trong nhà")}</option>
        <option value="outdoor">{t("Ngoài trời")}</option>
        <option value="hybrid">{t("Phức hợp")}</option>
      </BlogFilterSelect>
    </BlogFilterPanel>

    <section className="blog-management-panel space-y-2.5 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-extrabold tracking-tight sm:text-lg">
          {t("Danh sách địa điểm")} ({formatNumber.format(filtered.length)})
        </h2>
        <div className="flex flex-wrap gap-2">
          <BlogRefresh loading={refreshing || loadState === "loading"} onRefresh={() => void load()} />
          <BlogExport loading={exporting} disabled={refreshing || filtered.length === 0 || !!loadError}
            onExport={() => void exportVenues()} />
        </div>
      </div>

      {refreshError && (
        <div role="alert" className="rounded-lg border app-border p-3 text-sm app-text-main">
          {t("Không thể tải lại danh sách sau thao tác. Dữ liệu hiển thị có thể chưa cập nhật.")}{" "}
          <button type="button" onClick={() => void load()} disabled={refreshing} className="font-semibold underline">{t("Thử lại")}</button>
        </div>
      )}

      <VenueTable
        venues={visible}
        sort={sort}
        onSort={sortBy}
        page={safePage}
        pageSize={pageSize}
        loading={loadState === "loading"}
        error={loadError}
        emptyLabel={emptyLabel}
        busyId={busyId}
        onRequestVerify={setVerifyingVenue}
        onOpenSeatmap={setSeatmapVenue}
        onEdit={venue => { setEditing(venue); setOpen(true); }}
        onDelete={venue => { setDeleting(venue); setDeleteError(""); }}
        stateAction={loadError ? (
          <button type="button" onClick={() => void load()} className="blog-management-control blog-management-button">{t("Thử lại")}</button>
        ) : venues.length > 0 && !filtered.length ? (
          <button type="button" onClick={() => { reset(); setFilterKey(key => key + 1); }}
            className="blog-management-control blog-management-button">{t("Đặt lại bộ lọc")}</button>
        ) : undefined}
      />

      {loadState === "ready" && (
        <BlogPagination compact page={safePage} size={pageSize} total={filtered.length} itemsLabel={t("địa điểm")}
          onPage={setPage} onSize={next => { setPageSize(next); setPage(0); }} />
      )}
    </section>
    <VenueModal key={editing?.id ?? "new"} isOpen={open || !!linkedVenue} editingVenue={editing} onClose={() => {
      setOpen(false);
      setEditing(null);
      if (searchParams.has("venue")) {
        const next = new URLSearchParams(searchParams);
        next.delete("venue");
        setSearchParams(next, { replace: true });
      }
    }} onSubmit={save} />
    <VenueDeleteModal isOpen={!!deleting} venue={deleting} pending={deletePending} error={deleteError} onClose={() => { if (!deletePending) setDeleting(null); }} onConfirm={() => void confirmDelete()} />
    <AdminVenueSeatmapModal
      isOpen={!!seatmapVenue}
      venue={seatmapVenue}
      onClose={() => setSeatmapVenue(null)}
      onTemplateUpdated={() => void load(true)}
    />

    {/* Hộp thoại xác nhận xác minh */}
    {verifyingVenue && (
      <AdminConfirmModal
        title={t("Xác nhận Xác Minh Địa Điểm")}
        subtitle={t("Bạn có chắc chắn muốn xác minh địa điểm '{{name}}' là địa điểm công cộng hợp lệ của hệ thống?", { name: verifyingVenue.name })}
        confirmText={t("Xác minh ngay")}
        cancelText={t("Hủy bỏ")}
        isDanger={false}
        pending={busyId !== null}
        onClose={() => setVerifyingVenue(null)}
        onConfirm={async () => {
          const v = verifyingVenue;
          setVerifyingVenue(null);
          await toggle(v);
        }}
      >
        <div className="text-xs app-text-muted space-y-1.5 p-3 rounded-xl app-bg-subnav border app-border">
          <p>• <strong>{t("Tên địa điểm")}:</strong> {verifyingVenue.name}</p>
          <p>• <strong>{t("Địa chỉ")}:</strong> {verifyingVenue.address}, {verifyingVenue.city}</p>
          <p>• <strong>{t("Sức chứa tối đa")}:</strong> {verifyingVenue.capacity.toLocaleString("vi-VN")} {t("chỗ")}</p>
        </div>
      </AdminConfirmModal>
    )}
  </div>;
}

export default AdminVenuesManagement;
