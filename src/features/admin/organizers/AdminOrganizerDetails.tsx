import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AdminConfirmModal } from "@/components/admin/AdminConfirmModal";
import { PATHS } from "@/routes/paths";
import { adminOrganizerApi, type AdminOrganizerDetail, type OrganizerEvent } from "@/services/adminOrganizerApi";
import { ModerationCard } from "../components/ModerationCard";
import { OrganizerDecisionDialog, OrganizerHeader, OrganizerLogo, OrganizerStatusBadge } from "./OrganizerPresentation";
import { formatOrganizerDate } from "./organizerFormatting";
import "@/components/blog/management/blogManagement.css";
import "./adminOrganizers.css";

const tabs = [["overview", "Tổng quan"], ["members", "Thành viên"], ["events", "Sự kiện"], ["history", "Lịch sử hoạt động"]] as const;
const labels: Record<string, string> = {
  OWNER: "Chủ sở hữu", ADMIN: "Quản trị tổ chức", MANAGER: "Quản lý", STAFF: "Nhân viên",
  ACTIVE: "Hoạt động", INVITED: "Đã mời", PENDING: "Chờ xử lý", REVOKED: "Đã thu hồi",
  DECLINED: "Đã từ chối", DRAFT: "Bản nháp", UPDATE_PENDING: "Cần xem xét cập nhật",
  APPROVED: "Đã duyệt", REJECTED: "Bị từ chối", ON_SALE: "Đang mở bán", PAUSED: "Tạm dừng bán vé",
  CLOSED: "Đã đóng bán vé", NOT_ON_SALE: "Chưa mở bán", CREATED: "Thành lập Ban tổ chức",
  SUSPENDED: "Đình chỉ hoạt động", RESTORED: "Khôi phục hoạt động",
};

function DetailList({ items }: { items: [string, ReactNode][] }) {
  return <dl className="divide-y divide-[var(--app-border)] px-4">{items.map(([label, value]) =>
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 py-2.5" key={label}>
      <dt className="text-sm app-text-muted">{label}</dt>
      <dd className="min-w-0 whitespace-pre-wrap break-words text-sm font-medium">{value || "—"}</dd>
    </div>,
  )}</dl>;
}

function DetailTable({ headers, children, empty }: { headers: string[]; children: ReactNode; empty: string }) {
  return <div className="blog-management-table-scroll" role="region" tabIndex={0}>
    <table className="blog-management-table min-w-[38rem]">
      <thead><tr>{headers.map(header => <th scope="col" key={header}>{header}</th>)}</tr></thead>
      <tbody>{children || <tr><td colSpan={headers.length} className="app-text-muted">{empty}</td></tr>}</tbody>
    </table>
  </div>;
}

export default function AdminOrganizerDetails() {
  const { organizerId = "" } = useParams();
  const [searchParams] = useSearchParams();
  const tab = tabs.find(([key]) => key === searchParams.get("tab"))?.[0] ?? "overview";
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || "vi";
  const [detail, setDetail] = useState<AdminOrganizerDetail>();
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [showDecision, setShowDecision] = useState(false);
  const [resumeEvent, setResumeEvent] = useState<OrganizerEvent>();
  const [resuming, setResuming] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    adminOrganizerApi.detail(organizerId, controller.signal).then(response => {
      if (!controller.signal.aborted) setDetail(response);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [organizerId, revision]);

  function refresh() {
    setLoading(true);
    setError(false);
    setRevision(current => current + 1);
  }

  async function confirmResume() {
    if (!resumeEvent || resuming) return;
    setResuming(true);
    try {
      await adminOrganizerApi.resumeSales(resumeEvent.id);
      toast.success(t("Đã gỡ tạm dừng bán vé cho sự kiện."));
      setResumeEvent(undefined);
      refresh();
    } catch {
      toast.error(t("Không thể mở lại bán vé cho sự kiện."));
    } finally {
      setResuming(false);
    }
  }

  const org = detail?.organizer.id === organizerId ? detail.organizer : undefined;
  const label = (code?: string | null) => code && labels[code] ? t(labels[code]) : "—";
  const date = (value?: string | null) => formatOrganizerDate(value, locale, true);
  const eventLink = (eventId: string, title?: string | null) => <Link
    className="text-brand-primary hover:underline" to={`${PATHS.ADMIN_EVENT_APPROVAL_DETAIL(eventId)}?organizer=${encodeURIComponent(organizerId)}`}>{title || t("Xem chi tiết")}</Link>;

  return <div className="blog-management-workspace min-w-0 space-y-3 pb-24">
    <OrganizerHeader detail />
    <Link to={PATHS.ADMIN_ORGANIZERS} className="blog-management-control blog-management-button inline-flex">
      <ArrowLeft size={15} aria-hidden="true" />{t("Quay lại danh sách")}
    </Link>
    {error ? <div role="alert" className="blog-management-panel space-y-3 p-4">
      <p>{t("Không thể tải chi tiết Ban tổ chức.")}</p>
      <button className="blog-management-control blog-management-button" onClick={refresh}>{t("Thử lại")}</button>
    </div> : loading || !detail || !org ? <p role="status" className="blog-management-panel p-4">{t("Đang tải")}</p> : <>
      <div className="blog-management-panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex min-w-0 items-center gap-3">
          <OrganizerLogo logoUrl={org.logoUrl} />
          <div className="min-w-0">
            <h2 className="break-words font-bold">{org.name || "—"}</h2>
            <OrganizerStatusBadge status={org.status} />
          </div>
        </div>
        <button type="button" className={`blog-management-control blog-management-button ${org.status === "ACTIVE" ? "text-red-700 dark:text-red-300" : "text-brand-primary"}`}
          onClick={() => setShowDecision(true)}>{label(org.status === "ACTIVE" ? "SUSPENDED" : "RESTORED")}</button>
      </div>
      <div className="blog-management-panel min-w-0 p-3 sm:p-4">
        <nav aria-label={t("Chi tiết Ban tổ chức")} className="mb-4 flex flex-wrap gap-x-4 border-b app-border">
          {tabs.map(([key, title]) => <Link key={key} to={{ search: key === "overview" ? "" : `?tab=${key}` }}
            preventScrollReset aria-current={tab === key ? "page" : undefined} data-blog-page-tab="">
            {t(title)}
          </Link>)}
        </nav>
        <div key={tab} className="admin-tab-panel-transition">
        {tab === "overview" && <section className="grid items-start gap-3 lg:grid-cols-2">
          <ModerationCard title={t("Thông tin chung")}>
            <DetailList items={[
              [t("Tên Ban tổ chức"), org.name], [t("Chủ sở hữu"), org.owner.name], [t("Email chủ sở hữu"), org.owner.email],
              [t("Thông tin liên hệ"), detail.contactInformation], [t("Mô tả"), detail.description],
              [t("Ngày thành lập"), date(org.createdAt)], [t("Sự kiện đầu tiên được phê duyệt"),
                detail.firstApprovedEvent && eventLink(detail.firstApprovedEvent.id, detail.firstApprovedEvent.title)],
            ]} />
          </ModerationCard>
          <ModerationCard title={t("Thống kê hoạt động")}>
            <DetailList items={[[t("Thành viên đang hoạt động"), String(org.memberCount)], [t("Sự kiện"), String(org.eventCount)]]} />
          </ModerationCard>
        </section>}
        {tab === "members" && <section>
          <DetailTable empty={t("Chưa có thành viên.")} headers={[t("STT"), t("Họ tên"), t("Email"), t("Vai trò"), t("Ngày tham gia"), t("Trạng thái")]}>
            {detail.members.length ? detail.members.map((member, index) => <tr key={member.id}>
              <td>{index + 1}</td><td>{member.person.name || "—"}</td><td>{member.person.email || "—"}</td>
              <td>{label(member.role)}</td><td>{date(member.joinedAt)}</td><td>{label(member.status)}</td>
            </tr>) : null}
          </DetailTable>
        </section>}
        {tab === "events" && <section>
          <DetailTable empty={t("Chưa có sự kiện.")} headers={[t("Sự kiện"), t("Thời gian diễn ra"), t("Trạng thái duyệt"), t("Trạng thái bán vé"), t("Thao tác")]}>
            {detail.events.length ? detail.events.map(event => <tr key={event.id}>
              <td className="font-semibold">{event.title || "—"}</td>
              <td>{date(event.startTime)}{event.endTime && <> – {date(event.endTime)}</>}</td>
              <td>{label(event.approvalStatus)}</td><td>{label(event.salesStatus)}</td>
              <td><div className="flex flex-wrap items-center gap-2">
                {eventLink(event.id)}
                {org.status === "ACTIVE" && event.salesStatus === "PAUSED" && <button type="button"
                  className="blog-management-control blog-management-button" onClick={() => setResumeEvent(event)}>{t("Mở lại bán vé")}</button>}
              </div></td>
            </tr>) : null}
          </DetailTable>
        </section>}
        {tab === "history" && <section>
          {detail.history.length ? <ol className="ms-2 border-s app-border ps-4">
            {detail.history.map(item => <li key={item.id} className="relative space-y-1 pb-4 text-sm">
              <span aria-hidden="true" className="absolute -start-[1.3125rem] top-1 size-2.5 rounded-full bg-brand-primary" />
              <p className="font-semibold">{label(item.action)}</p>
              <p className="app-text-muted">{date(item.createdAt)}{item.actor && ` · ${item.actor.name || item.actor.email || "—"}`}</p>
              {item.reason && <p className="whitespace-pre-wrap break-words">{item.reason}</p>}
            </li>)}
          </ol> : <p className="app-text-muted">{t("Chưa có lịch sử hoạt động.")}</p>}
        </section>}
        </div>
      </div>
      {showDecision && <OrganizerDecisionDialog detail={detail} onClose={() => setShowDecision(false)}
        onChanged={() => { setShowDecision(false); refresh(); }} />}
      {resumeEvent && <AdminConfirmModal title={t("Mở lại bán vé")} subtitle={resumeEvent.title || undefined}
        confirmText={t("Mở lại bán vé")} cancelText={t("Hủy")} isDanger={false} pending={resuming}
        onConfirm={() => void confirmResume()} onClose={() => setResumeEvent(undefined)}>
        <p className="text-sm app-text-muted">{t("Sự kiện sẽ nhận lượt mua mới theo lịch mở bán hiện tại.")}</p>
      </AdminConfirmModal>}
    </>}
  </div>;
}
