import { LanguageSwitcher } from "@/components/common/LanguageSwitcher";
import { useTranslation } from "react-i18next";
import React from "react";
import { Link } from "react-router-dom";
import {
  FiPhone,
  FiMail,
  FiMapPin
} from "react-icons/fi";
import { CheckInAppLinks } from "@/components/common/CheckInAppLinks";
import facebook from "@/assets/brands/facebook.svg";
import instagram from "@/assets/brands/instagram.svg";
import tiktok from "@/assets/brands/tiktok.svg";
import linkedin from "@/assets/brands/linkedin.svg";

/** Chân trang chung: thông tin liên hệ, liên kết hỗ trợ, mạng xã hội, tải ứng dụng và đổi ngôn ngữ. */
export const Footer: React.FC = () => {
  const { t: translate } = useTranslation();
  return (
    <footer className="app-bg-footer border-t app-border pt-12 pb-8 transition-colors duration-300">
      <div className="container mx-auto px-4 md:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-12">
          {/* Column 1: Contact Info */}
          <div className="space-y-4">
            <div>
              <h4 className="font-bold app-text-main mb-2">Hotline</h4>
              <p className="text-xs app-text-muted flex items-center gap-1.5 mb-1">
                <FiPhone className="w-3.5 h-3.5 app-text-brand" />
                <span>{translate("Thứ 2 - Chủ Nhật (8:00 - 23:00)")}</span>
              </p>
              <a
                href="tel:19006408"
                className="app-text-brand font-black text-xl hover:opacity-80 transition-opacity cursor-pointer"
              >
                1900.6408
              </a>
            </div>

            <div>
              <h4 className="font-bold app-text-main mb-1">Email</h4>
              <p className="text-xs app-text-muted flex items-center gap-1.5">
                <FiMail className="w-3.5 h-3.5 app-text-brand" />
                <a
                  href="mailto:support@haloticket.vn"
                  className="app-hover-text-brand transition-colors cursor-pointer"
                >
                  support@haloticket.vn
                </a>
              </p>
            </div>

            <div>
              <h4 className="font-bold app-text-main mb-1">{translate("Văn phòng chính")}</h4>
              <p className="text-xs app-text-muted leading-relaxed flex items-start gap-1.5">
                <FiMapPin className="w-4 h-4 app-text-brand shrink-0 mt-0.5" />
                <span>
                  {translate("Tầng 12, Tòa nhà Viettel, 285 Cách Mạng Tháng Tám, Phường Hòa Hưng, TP. Hồ Chí Minh")}</span>
              </p>
            </div>
          </div>

          {/* Column 2: Customer & Organizer Terms */}
          <div className="space-y-6">
            <div>
              <h4 className="font-bold app-text-main mb-3">{translate("Dành cho Khách hàng")}</h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <Link to="#" className="app-hover-text-brand transition-colors cursor-pointer">
                    {translate("Điều khoản sử dụng cho khách hàng")}</Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-bold app-text-main mb-3">{translate("Dành cho Ban Tổ chức")}</h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <Link to="#" className="app-hover-text-brand transition-colors cursor-pointer">
                    {translate("Điều khoản sử dụng cho ban tổ chức")}</Link>
                </li>
              </ul>
            </div>
          </div>

          {/* Column 3: About Company & Policies */}
          <div>
            <h4 className="font-bold app-text-main mb-3">{translate("Về công ty chúng tôi")}</h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link to="#" className="app-hover-text-brand transition-colors cursor-pointer">
                  {translate("Quy chế hoạt động")}</Link>
              </li>
              <li>
                <Link to="#" className="app-hover-text-brand transition-colors cursor-pointer">
                  {translate("Chính sách bảo mật thông tin")}</Link>
              </li>
              <li>
                <Link to="#" className="app-hover-text-brand transition-colors cursor-pointer">
                  {translate("Cơ chế giải quyết tranh chấp/ khiếu nại")}</Link>
              </li>
              <li>
                <Link to="#" className="app-hover-text-brand transition-colors cursor-pointer">
                  {translate("Chính sách bảo mật thanh toán")}</Link>
              </li>
              <li>
                <Link to="#" className="app-hover-text-brand transition-colors cursor-pointer">
                  {translate("Chính sách đổi trả và kiểm hàng")}</Link>
              </li>
              <li>
                <Link to="#" className="app-hover-text-brand transition-colors cursor-pointer">
                  {translate("Điều kiện vận chuyển và giao nhận")}</Link>
              </li>
              <li>
                <Link to="#" className="app-hover-text-brand transition-colors cursor-pointer">
                  {translate("Phương thức thanh toán")}</Link>
              </li>
            </ul>
          </div>

          {/* Column 4: App Download & Social Links */}
          <div className="space-y-6">
            <div>
              <h4 className="mb-2.5 text-xs font-bold app-text-main">{translate("Ứng dụng check-in cho Ban tổ chức")}</h4>
              <CheckInAppLinks />
            </div>
            <div>
              <h4 className="mb-2 text-xs font-bold app-text-main">{translate("Theo dõi chúng tôi")}</h4>
              <div className="mb-4 flex items-center gap-3">
                {[
                  { name: "Facebook", icon: facebook },
                  { name: "Instagram", icon: instagram },
                  { name: "TikTok", icon: tiktok },
                  { name: "LinkedIn", icon: linkedin },
                ].map(channel => (
                  <a key={channel.name} href="#" aria-label={channel.name}
                    className="grid size-7 place-items-center rounded-md transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-blue-500">
                    <img src={channel.icon} alt="" className="size-5 object-contain" />
                  </a>
                ))}
              </div>
              <div className="flex items-center gap-2.5">
                <h4 className="text-xs font-bold app-text-main">{translate("Ngôn ngữ")}</h4>
                <LanguageSwitcher direction="up" />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="pt-6 border-t app-border text-center text-xs app-text-muted flex flex-col md:flex-row items-center justify-between gap-3">
          <p>{translate("© 2026 HaloTicket Platform. Tất cả quyền được bảo lưu.")}</p>
          <div className="flex items-center gap-4 app-text-muted">
            <Link to="#" className="app-hover-text-brand cursor-pointer">{translate("Bảo mật")}</Link>
            <span>•</span>
            <Link to="#" className="app-hover-text-brand cursor-pointer">{translate("Điều khoản")}</Link>
            <span>•</span>
            <Link to="#" className="app-hover-text-brand cursor-pointer">{translate("Sơ đồ trang")}</Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
