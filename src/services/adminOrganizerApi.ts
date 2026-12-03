import axiosClient from "./axiosClient";

export type OrganizerStatus = "ACTIVE" | "SUSPENDED";
export interface OrganizerPerson { name?: string | null; email?: string | null }
export interface AdminOrganizer {
  id: string;
  name?: string | null;
  logoUrl?: string | null;
  email?: string | null;
  owner: OrganizerPerson;
  memberCount: number;
  eventCount: number;
  status: OrganizerStatus;
  createdAt?: string | null;
}
export interface OrganizerEvent {
  id: string;
  title?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  approvalStatus?: string | null;
  salesStatus: "ON_SALE" | "PAUSED" | "CLOSED" | "NOT_ON_SALE";
}
export interface AdminOrganizerDetail {
  organizer: AdminOrganizer;
  contactInformation?: string | null;
  description?: string | null;
  firstApprovedEvent?: OrganizerEvent | null;
  impact: { members: number; onSale: number; ongoing: number; pending: number };
  members: { id: string; person: OrganizerPerson; role?: string | null; joinedAt?: string | null; status?: string | null }[];
  events: OrganizerEvent[];
  history: { id: string; action: "CREATED" | "SUSPENDED" | "RESTORED"; actor?: OrganizerPerson | null; createdAt: string; reason?: string | null }[];
}

const endpoint = "/events/admin/organizers";
const detailPath = (id: string) => `${endpoint}/${encodeURIComponent(id)}`;
export const adminOrganizerApi = {
  list: (signal?: AbortSignal) => axiosClient.get<unknown, AdminOrganizer[]>(endpoint, { signal }),
  detail: (id: string, signal?: AbortSignal) => axiosClient.get<unknown, AdminOrganizerDetail>(detailPath(id), { signal }),
  decide: (id: string, action: "suspend" | "restore", reason: string, acknowledged: boolean) =>
    axiosClient.post<unknown, void>(`${detailPath(id)}/${action}`, { reason, acknowledged }),
  resumeSales: (eventId: string) => axiosClient.post<unknown, void>(`/events/${encodeURIComponent(eventId)}/sales/resume`),
};
