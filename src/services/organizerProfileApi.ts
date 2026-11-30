import axios from "axios";
import { CONFIG } from "@/config";
import axiosClient from "./axiosClient";
import type { BlogPostSummary } from "@/types/blog";
import type {
  CreatorDirectoryItem,
  CreatorProfileKind,
  MyOrganizationItem,
  OrganizerMemberItem,
  OrganizerInvitationItem,
  OrganizerPublicEventsPage,
  OrganizerPublicPostsPage,
  OrganizerPublicProfile,
} from "@/types/interaction";

const FALLBACK_EVENT_IMAGE = "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=600&q=80";

function resolveBlogMediaUrl(url?: string | null): string | null | undefined {
  if (!url) return url;
  const prefix = "/api/blog/media/";
  return url.startsWith(prefix)
    ? CONFIG.API_BASE_URL.replace(/\/+$/, "") + url.slice("/api".length)
    : url;
}

function normalizeBlogPost(post: BlogPostSummary): BlogPostSummary {
  return {
    ...post,
    coverImage: resolveBlogMediaUrl(post.coverImage),
    thumbnail: resolveBlogMediaUrl(post.thumbnail),
  };
}

export interface OrganizationEventAssignment {
  eventId: string;
  eventTitle: string;
  role: string | null;
  independent: boolean;
}

export interface OrganizationPayload {
  name?: string;
  description?: string;
  logo?: string;
  coverImage?: string;
  profileKind?: CreatorProfileKind;
  contactInformation?: string;
}

function organizationInvitationUrl(organizerId: string, id: string) {
  return "/organizer/organizations/" + encodeURIComponent(organizerId) + "/invitations/" + encodeURIComponent(id);
}

export const organizerProfileApi = {
  getDirectory: async (): Promise<CreatorDirectoryItem[]> => {
    const { data } = await axios.get<CreatorDirectoryItem[]>("/organizers/directory", {
      baseURL: CONFIG.API_BASE_URL,
      timeout: CONFIG.TIMEOUT,
    });
    return Array.isArray(data) ? data : [];
  },

  getFollowState: async (profileId: string): Promise<{ following: boolean }> => {
    return await axiosClient.get(`/organizers/${encodeURIComponent(profileId)}/follow`) as unknown as { following: boolean };
  },

  setFollowing: async (profileId: string, following: boolean): Promise<{ following: boolean }> => {
    const url = `/organizers/${encodeURIComponent(profileId)}/follow`;
    const result = following ? await axiosClient.put(url) : await axiosClient.delete(url);
    return result as unknown as { following: boolean };
  },

  getPublicProfile: async (idOrSlug: string): Promise<OrganizerPublicProfile> => {
    const response = await axiosClient.get(`/organizers/${encodeURIComponent(idOrSlug)}/profile`);
    return response as unknown as OrganizerPublicProfile;
  },

  getPublicEvents: async (
    idOrSlug: string,
    scope: "all" | "upcoming" | "past" = "all",
    page = 0,
    pageSize = 12,
  ): Promise<OrganizerPublicEventsPage> => {
    const query = new URLSearchParams({
      scope,
      page: String(page),
      pageSize: String(pageSize),
    });
    const response = (await axiosClient.get(
      `/organizers/${encodeURIComponent(idOrSlug)}/events?${query.toString()}`,
    )) as unknown as OrganizerPublicEventsPage;
    return {
      ...response,
      items: Array.isArray(response?.items)
        ? response.items.map((item) => ({
            ...item,
            image:
              (item.bannerUrl as string | undefined) ||
              (item.thumbnailUrl as string | undefined) ||
              (item.posterImage as string | undefined) ||
              item.image ||
              FALLBACK_EVENT_IMAGE,
          }))
        : [],
    };
  },

  getPublicPosts: async (
    idOrSlug: string,
    page = 0,
    pageSize = 9,
  ): Promise<OrganizerPublicPostsPage> => {
    const query = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
    });
    const response = (await axiosClient.get(
      `/organizers/${encodeURIComponent(idOrSlug)}/posts?${query.toString()}`,
    )) as unknown as OrganizerPublicPostsPage;
    return {
      ...response,
      items: Array.isArray(response?.items) ? response.items.map(normalizeBlogPost) : [],
    };
  },

  getMyOrganizations: async (): Promise<MyOrganizationItem[]> => {
    const response = await axiosClient.get("/organizer/organizations");
    return Array.isArray(response) ? (response as MyOrganizationItem[]) : [];
  },

  getOrganization: async (organizerId: string): Promise<MyOrganizationItem> => {
    const response = await axiosClient.get(`/organizer/organizations/${encodeURIComponent(organizerId)}`);
    return response as unknown as MyOrganizationItem;
  },

  updateOrganization: async (organizerId: string, payload: OrganizationPayload): Promise<MyOrganizationItem> => {
    const response = await axiosClient.patch(`/organizer/organizations/${encodeURIComponent(organizerId)}`, payload);
    return response as unknown as MyOrganizationItem;
  },

  getOrganizationMembers: async (organizerId: string): Promise<OrganizerMemberItem[]> => {
    const response = await axiosClient.get(`/organizer/organizations/${encodeURIComponent(organizerId)}/members`);
    return Array.isArray(response) ? (response as OrganizerMemberItem[]) : [];
  },

  addOrganizationMember: async (
    organizerId: string,
    payload: { email: string; role: string; message?: string },
  ): Promise<OrganizerInvitationItem> => {
    const response = await axiosClient.post(
      `/organizer/organizations/${encodeURIComponent(organizerId)}/members`,
      payload,
    );
    return response as unknown as OrganizerInvitationItem;
  },

  listOrganizationInvitations: async (organizerId: string): Promise<OrganizerInvitationItem[]> => {
    const response = await axiosClient.get(`/organizer/organizations/${encodeURIComponent(organizerId)}/invitations`);
    return Array.isArray(response) ? (response as OrganizerInvitationItem[]) : [];
  },

  getOrganizationInvitation: async (organizerId: string, id: string): Promise<OrganizerInvitationItem> => {
    return await axiosClient.get(organizationInvitationUrl(organizerId, id)) as unknown as OrganizerInvitationItem;
  },

  respondToOrganizationInvitation: async (organizerId: string, id: string, accept: boolean): Promise<OrganizerInvitationItem> => {
    return await axiosClient.post(organizationInvitationUrl(organizerId, id) + "/respond?accept=" + accept) as unknown as OrganizerInvitationItem;
  },

  manageOrganizationInvitation: async (organizerId: string, id: string, resend: boolean): Promise<OrganizerInvitationItem> => {
    return await axiosClient.post(organizationInvitationUrl(organizerId, id) + "/manage?resend=" + resend) as unknown as OrganizerInvitationItem;
  },

  getOrganizationAssignments: async (organizerId: string, memberId: string): Promise<OrganizationEventAssignment[]> => {
    const url = "/organizer/organizations/" + encodeURIComponent(organizerId) + "/members/" + encodeURIComponent(memberId) + "/assignments";
    const rows = await axiosClient.get(url);
    return Array.isArray(rows) ? rows as OrganizationEventAssignment[] : [];
  },

  setOrganizationAssignment: async (organizerId: string, memberId: string, eventId: string, role: string | null) => {
    const url = "/organizer/organizations/" + encodeURIComponent(organizerId) + "/members/" + encodeURIComponent(memberId) + "/assignments/" + encodeURIComponent(eventId);
    await axiosClient.put(url, { role });
  },

  updateOrganizationMember: async (
    organizerId: string,
    memberId: string,
    payload: { role?: string; membershipStatus?: string },
  ): Promise<OrganizerMemberItem> => {
    const response = await axiosClient.patch(
      `/organizer/organizations/${encodeURIComponent(organizerId)}/members/${encodeURIComponent(memberId)}`,
      payload,
    );
    return response as unknown as OrganizerMemberItem;
  },

  removeOrganizationMember: async (organizerId: string, memberId: string): Promise<void> => {
    await axiosClient.delete(
      `/organizer/organizations/${encodeURIComponent(organizerId)}/members/${encodeURIComponent(memberId)}`,
    );
  },
};
