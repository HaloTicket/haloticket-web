import axiosClient from "./axiosClient";

export interface SaleWindow {
  id: string;
  title: string;
  thumbnailUrl?: string;
  bannerUrl?: string;
  locationName?: string;
  opensAt: string | null;
  startsAt?: string;
  nextChange?: string;
  open: boolean;
  minPrice: number | null;
}

export interface SaleFeed {
  serverTime: string;
  upcoming: SaleWindow[];
  recent: SaleWindow[];
  refreshAt?: string;
}

const path = (id: string) => `/events/${encodeURIComponent(id)}/sale-reminder`;
export const saleApi = {
  feed: () => axiosClient.get<unknown, SaleFeed>("/events/sale-openings"),
  window: (id: string) => axiosClient.get<unknown, { serverTime: string; sale: SaleWindow | null }>(
    `/events/${encodeURIComponent(id)}/sale-window`),
  subscribed: (id: string) => axiosClient.get<unknown, boolean>(path(id)),
  subscribe: (id: string) => axiosClient.put<unknown, boolean>(path(id)),
  cancel: (id: string) => axiosClient.delete<unknown, boolean>(path(id)),
};
