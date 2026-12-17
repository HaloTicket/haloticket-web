import type { EventSection } from "@/types/adminConfig";

const definitions = [
  { id: "SEC_AD_GREEN_SM", title: "Ads GreenSM", image: "green-sm", partner: "GREEN SM | HALOTICKET", description: "Mua vé sự kiện và tìm hiểu ưu đãi di chuyển Green SM đến 50.000 đồng.", slug: "uu-dai-green-sm-di-su-kien" },
  { id: "SEC_AD_VIB", title: "Ads VIB", image: "vib-visa", partner: "VIB | HALOTICKET", description: "Tìm hiểu ưu đãi mở thẻ VIB Visa và mua vé sự kiện trên HaloTicket.", slug: "uu-dai-mo-the-vib-visa-mua-ve" },
  { id: "SEC_AD_SHOPEEPAY", title: "Ads ShopeePay", image: "shopeepay", partner: "SHOPEEPAY | HALOTICKET", description: "Cách kiểm tra ưu đãi ShopeePay giảm đến 50.000 đồng khi mua vé sự kiện.", slug: "uu-dai-shopeepay-mua-ve" },
];

export const homepageAds: EventSection[] = definitions.map(({ id, title, image, partner, description, slug }) => ({
  id, title, type: "ads", limit: 1,
  adsImageUrl: `/ads/${image}.png`,
  adsButtonUrl: `/blog/${slug}`,
  adsSubtitle: partner,
  adsDescription: description,
  adsButtonText: "Xem chi tiết",
}));
