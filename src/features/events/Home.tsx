import { homepageAds } from "./homepageAds";
import { SaleOpenings } from "./components/SaleOpenings";
import { useTranslation } from "react-i18next";
import React, { useState, useEffect } from "react";
import { HeroCarousel } from "./components/HeroCarousel";
import { FeaturedStars } from "./components/FeaturedStars";
import { SpecialEvents } from "./components/SpecialEvents";
import { TrendingEvents } from "./components/TrendingEvents";
import { ResaleTicketsSection } from "./components/ResaleTicketsSection";
import { CategorySection } from "./components/CategorySection";
import { PromoBanner } from "./components/PromoBanner";
import { HomepageBlog } from "./components/HomepageBlog";
import { DestinationsSection } from "./components/DestinationsSection";
import { eventApi, type EventApiData } from "@/services/eventApi";
import { adminConfigApi } from "@/services/adminConfigApi";
import type { Banner, Category, EventSection } from "@/types/adminConfig";
import { FiMusic } from "react-icons/fi";

/** Props của trang chủ: banner và các khu vực dùng để xem trước khi cấu hình, thay cho dữ liệu tải từ API. */
interface HomeProps {
  previewBanners?: Banner[];
  previewSections?: EventSection[];
}

/** Trang chủ: tải sự kiện, danh mục, banner và các khu vực (section) từ API rồi dựng theo cấu hình của quản trị; nếu chưa có cấu hình thì dùng bố cục mặc định. */
export const Home: React.FC<HomeProps> = ({ previewBanners, previewSections }) => {
  const { t: translate } = useTranslation();
  const [allEvents, setAllEvents] = useState<EventApiData[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [sections, setSections] = useState<EventSection[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  useEffect(() => {
    eventApi.getAllEvents().then((data) => {
      if (data && data.length > 0) setAllEvents(data);
    });

    adminConfigApi.getCategories().then(res => {
      const cats = Array.isArray(res) ? res : (res as { data?: Category[] } | null)?.data;
      if (Array.isArray(cats)) setCategories(cats);
    }).catch(() => {});

    if (!previewBanners) {
      adminConfigApi.getBanners().then(res => {
        const data = Array.isArray(res) ? res : res?.data;
        if (data?.length) setBanners(data);
      }).catch(() => {});
    }

    if (!previewSections) {
      adminConfigApi.getEventSections().then(res => {
        const data = Array.isArray(res) ? res : res?.data;
        if (data?.length) setSections(data);
      }).catch(() => {});
    }
  }, [previewBanners, previewSections]);

  const displayBanners = previewBanners || banners;
  const displaySections = previewSections || sections;

  // bố cục tĩnh dự phòng khi không có cấu hình từ DB
  const isDefaultFallback = displaySections.length === 0;
  const hasSaleOpeningsSection = displaySections.some(section => section.type === "sale_openings");
  const hasBlogSection = displaySections.some(section => section.type === "blog");
  const destinationIndex = displaySections.findIndex(section => section.type === "locations");

  /** Dựng thành phần giao diện tương ứng với loại ({@code type}) của một khu vực; loại không hỗ trợ thì trả về {@code null}. */
  const renderSection = (section: EventSection) => {
    switch (section.type) {
      case "sale_openings":
        return <SaleOpenings key={section.id} />;
      case "featured":
      case "featured_artists":
        return <FeaturedStars key={section.id} title={section.title} limit={section.limit} events={allEvents} />;
      case "ads":
        return (
          <PromoBanner 
            key={section.id} 
            title={section.title}
            subtitle={section.adsSubtitle}
            description={section.adsDescription}
            imageUrl={section.adsImageUrl}
            buttonText={section.adsButtonText}
            buttonUrl={section.adsButtonUrl}
          />
        );
      case "resale":
        return <ResaleTicketsSection key={section.id} title={section.title} limit={section.limit} />;
      case "locations":
        return <DestinationsSection key={section.id} title={section.title} events={allEvents} />;
      case "blog":
        return <HomepageBlog key={section.id} />;
      case "trending":
        return <TrendingEvents key={section.id} title={section.title} limit={section.limit} events={allEvents} />;
      case "upcoming":
      case "weekend_events":
      case "month_events":
        return <SpecialEvents key={section.id} title={section.title} limit={section.limit} events={allEvents} />;
      case "categories": {
        const catName = section.title.replace(/^\s*Theo thể loại\s*:\s*/i, "").trim();
        const normalizedTarget = catName.toLowerCase();
        const names = normalizedTarget === "thể thao & thể loại khác"
          ? ["thể thao", "khác"]
          : [normalizedTarget];
        const matched = categories.filter(c => names.includes(c.name.toLowerCase()));
        const catEvents = allEvents.filter(e =>
          matched.some(c => c.id === e.categoryId) ||
          (e.categoryName && names.includes(e.categoryName.toLowerCase()))
        );
        
        if (catEvents.length > 0) {
           return (
             <CategorySection
               key={section.id}
               title={catName}
               icon={<FiMusic className="w-5 h-5" />}
               seeMoreLink={names.length === 1 && matched[0]?.slug ? `/category/${matched[0].slug}` : undefined}
               events={catEvents.slice(0, section.limit || 4)}
             />
           );
        }
        return null;
      }
      default:
        return null;
    }
  };

  return (
    <div className={`app-bg-page ${previewSections ? "min-h-0" : "min-h-screen"} pb-16 transition-colors duration-300`}>
      <div className="w-full max-w-[1340px] mx-auto px-6 md:px-12 lg:px-16 pt-6 space-y-10">
        <HeroCarousel customBanners={displayBanners} />
        {(isDefaultFallback || !hasSaleOpeningsSection) && <SaleOpenings />}

        {isDefaultFallback ? (
          <>
            <FeaturedStars />
            <SpecialEvents />
            <TrendingEvents />
            <ResaleTicketsSection />
            {renderSection(homepageAds[0])}
            
            {allEvents.filter((e) => e.categoryName === "Nhạc sống" || e.categoryId === "cat-001").length > 0 && (
              <CategorySection
                title={translate("Nhạc sống")}
                icon={<FiMusic className="w-5 h-5" />}
                seeMoreLink="/category/music"
                events={allEvents.filter((e) => e.categoryName === "Nhạc sống" || e.categoryId === "cat-001")}
              />
            )}
            
            {renderSection(homepageAds[1])}
            <DestinationsSection events={allEvents} />
            <HomepageBlog />
            {renderSection(homepageAds[2])}
          </>
        ) : (
          <>
            {displaySections.map((section, index) => (
              <React.Fragment key={section.id}>
                {renderSection(section)}
                {!hasBlogSection && index === destinationIndex && <HomepageBlog />}
              </React.Fragment>
            ))}
            {!hasBlogSection && destinationIndex < 0 && <HomepageBlog />}
          </>
        )}
      </div>
    </div>
  );
};

export default Home;
