import { useTranslation } from "react-i18next";
import { Layers, Lock, Pencil, ShieldCheck, Trash2 } from "lucide-react";
import {
  BlogColGroup,
  BlogResizeHandle,
  BlogSortHeader,
  BlogTableState,
} from "@/components/blog/management/BlogManagementTable";
import { useResizableColumns } from "@/components/blog/management/useResizableColumns";
import {
  VENUE_PRIVATE,
  VENUE_PUBLIC,
  venueFormatBadgeClass,
  venueFormatLabel,
  venueScopeBadgeClass,
  venueVerificationBadgeClass,
  venueVerificationLabel,
  type AdminVenue,
  type VenueSort,
  type VenueSortKey,
} from "./adminVenueModel";
import "./venueTable.css";

const pillBadgeBase = "inline-block max-w-full truncate rounded-full border px-2 py-0.5 align-middle text-[11px] font-semibold";
const VENUE_COL_MIN_WIDTHS = [48, 120, 120, 92, 100, 96, 124, 104, 172] as const;

const columns = [
  { label: "STT", size: "index", resizableOnly: true },
  { label: "Tên địa điểm", size: "name" },
  { label: "Địa chỉ chi tiết", size: "address" },
  { label: "Sức chứa", size: "capacity" },
  { label: "Số sự kiện", size: "events" },
  { label: "venue.format", size: "format" },
  { label: "Loại địa điểm", size: "type" },
  { label: "Trạng thái", size: "verified" },
  { label: "Thao tác", size: "actions", fixed: true },
] as const;

interface VenueTableProps {
  venues: AdminVenue[];
  busyId: string | null;
  sort: VenueSort | null;
  onSort: (key: VenueSortKey) => void;
  onRequestVerify: (venue: AdminVenue) => void;
  onOpenSeatmap: (venue: AdminVenue) => void;
  onEdit: (venue: AdminVenue) => void;
  onDelete: (venue: AdminVenue) => void;
  page: number;
  pageSize: number;
  loading: boolean;
  error?: string;
  emptyLabel?: string;
  stateAction?: React.ReactNode;
}

export function VenueTable({
  venues, busyId, onRequestVerify, onOpenSeatmap, onEdit, onDelete,
  page, pageSize, loading, error, emptyLabel, stateAction, sort, onSort,
}: VenueTableProps) {
  const { t, i18n } = useTranslation();
  const formatNumber = new Intl.NumberFormat(i18n.resolvedLanguage === "en" ? "en-US" : "vi-VN");
  const { tableRef, widths, tableClassName, tableStyle, resizeHandleProps } = useResizableColumns(
    columns.length,
    VENUE_COL_MIN_WIDTHS,
  );

  return (
    <div className="blog-management-table-scroll venue-table-scroll" role="region" aria-label={t("Danh sách địa điểm")} tabIndex={0}>
      <table ref={tableRef} style={tableStyle} className={`blog-management-table venue-table ${tableClassName}`} aria-busy={loading}>
        {widths ? <BlogColGroup widths={widths} /> : (
          <colgroup>
            {columns.map((column) => <col key={column.size} className={`venue-col-${column.size}`} />)}
          </colgroup>
        )}
        <thead>
          <tr>
            {columns.map((column, index) => {
              const className = `venue-col-${column.size}`;
              const label = t(column.label);
              if ("fixed" in column) return <th scope="col" key={column.size} className={className}>{label}</th>;
              if ("resizableOnly" in column) {
                return (
                  <th scope="col" key={column.size} className={className}>
                    {label}
                    <BlogResizeHandle {...resizeHandleProps(index, label)} />
                  </th>
                );
              }
              const key = column.size;
              return (
                <BlogSortHeader key={key} className={className}
                  direction={sort?.key === key ? sort.direction : undefined}
                  onSort={() => onSort(key)}
                  resizeHandle={<BlogResizeHandle {...resizeHandleProps(index, label)} />}>
                  {label}
                </BlogSortHeader>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {loading || error || venues.length === 0 ? (
            <BlogTableState columns={columns.length} loading={loading} error={error} title={emptyLabel}>
              {stateAction}
            </BlogTableState>
          ) : venues.map((venue, index) => {
            const privateVenue = venue.isPublic === false;
            const rawFormat = venueFormatLabel(venue.type);
            const formatText = rawFormat ? t(rawFormat) : "—";
            const type = t(privateVenue ? VENUE_PRIVATE : VENUE_PUBLIC);
            const verified = t(venueVerificationLabel(venue));
            const locality = [venue.ward, venue.city].filter(Boolean).join(", ");
            return (
              <tr key={venue.id}>
                <td className="text-center font-semibold tabular-nums">{page * pageSize + index + 1}</td>
                <td>
                  <p className="line-clamp-2 font-semibold [overflow-wrap:anywhere]" title={venue.name}>{venue.name}</p>
                </td>
                <td>
                  <p className="line-clamp-2 font-semibold [overflow-wrap:anywhere]" title={venue.address || undefined}>
                    {venue.address || t("Chưa cập nhật")}
                  </p>
                  {locality && <p className="mt-0.5 truncate text-xs font-normal app-text-muted" title={locality}>{locality}</p>}
                </td>
                <td className="venue-col-capacity tabular-nums">
                  <p className="truncate" title={venue.capacityKnown ? `${formatNumber.format(venue.capacity)} ${t("chỗ")}` : undefined}>
                    {venue.capacityKnown ? `${formatNumber.format(venue.capacity)} ${t("chỗ")}` : "—"}
                  </p>
                </td>
                <td className="venue-col-events tabular-nums">
                  <p className="truncate" title={venue.eventsHostedKnown ? `${formatNumber.format(venue.eventsHosted)} ${t("sự kiện")}` : undefined}>
                    {venue.eventsHostedKnown ? formatNumber.format(venue.eventsHosted) : "—"}
                  </p>
                </td>
                <td className="venue-col-format">
                  {rawFormat ? (
                    <span className={`${pillBadgeBase} ${venueFormatBadgeClass(venue.type)}`} title={formatText}>
                      {formatText}
                    </span>
                  ) : (
                    <span className="text-xs app-text-muted">—</span>
                  )}
                </td>
                <td>
                  <span className={`${pillBadgeBase} ${venueScopeBadgeClass(venue.isPublic)}`} title={type}>
                    {type}
                  </span>
                </td>
                <td>
                  <span className={`${pillBadgeBase} ${venueVerificationBadgeClass(venue)}`} title={verified}>
                    {verified}
                  </span>
                </td>
                <td>
                  <div className="venue-row-actions flex items-center justify-end">
                    {privateVenue ? (
                      <span
                        className="inline-flex min-h-[1.85rem] items-center gap-1 rounded-lg border border-dashed app-border px-2 text-[11px] font-medium whitespace-nowrap app-text-muted"
                        title={t("Địa điểm riêng tư của Ban tổ chức - không thể tạo Sơ đồ mẫu")}
                      >
                        <Lock size={12} aria-hidden="true" />
                        <span>{t("SeatMap riêng")}</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenSeatmap(venue)}
                        className="inline-flex min-h-[1.85rem] cursor-pointer items-center gap-1 rounded-lg bg-blue-600 px-2.5 text-xs font-bold whitespace-nowrap text-white shadow-xs transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-blue-500 dark:bg-blue-500 dark:hover:bg-blue-600"
                        title={t("Quản lý danh sách và thiết kế Sơ đồ ghế (SeatMap) cho địa điểm này")}
                      >
                        <Layers size={13} aria-hidden="true" />
                        <span>{t("SeatMap")}</span>
                      </button>
                    )}
                    {!privateVenue && !venue.verified && (
                      <button type="button" onClick={() => onRequestVerify(venue)} disabled={busyId !== null}
                        className="blog-management-icon app-text-brand" aria-label={t("Xác minh địa điểm này")} title={t("Xác minh địa điểm này")}>
                        <ShieldCheck size={16} aria-hidden="true" />
                      </button>
                    )}
                    <button type="button" onClick={() => onEdit(venue)}
                      className="blog-management-icon app-text-brand" aria-label={t("Chỉnh sửa địa điểm")} title={t("Chỉnh sửa địa điểm")}>
                      <Pencil size={16} aria-hidden="true" />
                    </button>
                    <button type="button" onClick={() => onDelete(venue)}
                      className="blog-management-icon text-[var(--color-danger)]" aria-label={t("Xóa địa điểm khỏi hệ thống")} title={t("Xóa địa điểm khỏi hệ thống")}>
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
