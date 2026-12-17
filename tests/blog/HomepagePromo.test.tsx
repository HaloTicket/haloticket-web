// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { it, expect, vi } from "vitest";
import { PromoBanner } from "@/features/events/components/PromoBanner";
import { homepageAds } from "@/features/events/homepageAds";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (value: string) => value }) }));

it("dùng ảnh đầy đủ và mở đúng bài blog cho từng quảng cáo mặc định", () => {
  render(<>{homepageAds.map(ad => <PromoBanner key={ad.id} imageUrl={ad.adsImageUrl}
    description={ad.adsDescription} buttonUrl={ad.adsButtonUrl} />)}</>);
  const expected = [
    ["/ads/green-sm.png", "/blog/uu-dai-green-sm-di-su-kien"],
    ["/ads/vib-visa.png", "/blog/uu-dai-mo-the-vib-visa-mua-ve"],
    ["/ads/shopeepay.png", "/blog/uu-dai-shopeepay-mua-ve"],
  ];
  const links = screen.getAllByRole("link");
  expect(links).toHaveLength(expected.length);
  links.forEach((link, i) => {
    expect(link).toHaveAttribute("href", expected[i][1]);
    expect(link.querySelector("img")).toHaveAttribute("src", expected[i][0]);
  });
});
