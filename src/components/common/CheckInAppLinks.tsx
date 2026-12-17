import { useTranslation } from "react-i18next";
import googlePlay from "@/assets/brands/google-play.svg";
import appStore from "@/assets/brands/app-store.svg";

export const CHECK_IN_APP_URL = "https://expo.dev/accounts/wunguci/projects/haloticket-mobile-app/builds/aeb6ab69-cd96-402c-bf15-d099a9078644";

const stores = [
  { name: "Google Play", caption: "Tải nội dung trên", icon: googlePlay },
  { name: "App Store", caption: "Tải về trên", icon: appStore },
];

export function CheckInAppLinks() {
  const { t } = useTranslation();
  return (
    <div className="grid w-full max-w-44 gap-2">
      {stores.map(store => (
        <a key={store.name} href={CHECK_IN_APP_URL} target="_blank" rel="noopener noreferrer"
          className="flex min-h-11 items-center gap-2.5 rounded-lg border app-border app-bg-card px-2.5 py-1.5 shadow-xs hover:border-blue-500 focus-visible:outline-2 focus-visible:outline-blue-500">
          <img src={store.icon} alt="" className="size-6 shrink-0 object-contain" />
          <span className="min-w-0">
            <span className="block text-[10px] leading-tight app-text-muted">{t(store.caption)}</span>
            <strong className="block text-sm leading-tight app-text-main">{store.name}</strong>
          </span>
        </a>
      ))}
    </div>
  );
}
