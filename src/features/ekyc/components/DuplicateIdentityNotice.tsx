import { useTranslation } from "react-i18next";
import { FiAlertCircle } from "react-icons/fi";

export function DuplicateIdentityNotice({ admin = false }: { admin?: boolean }) {
  const { t } = useTranslation();

  return (
    <div role="alert" className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-100">
      <FiAlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div>
        <p className="font-bold">{t("CCCD đã được liên kết với tài khoản khác")}</p>
        <p className="mt-1">
          {admin
            ? t("Đăng nhập bằng tài khoản đã xác minh và nhờ quản trị viên cấp quyền cho tài khoản đó. Nếu bạn không nhận ra tài khoản đã liên kết, hãy liên hệ bộ phận hỗ trợ HaloTicket.")
            : t("Đăng nhập bằng tài khoản đã xác minh để tiếp tục. Nếu bạn không nhận ra tài khoản đã liên kết, hãy liên hệ bộ phận hỗ trợ HaloTicket.")}
        </p>
      </div>
    </div>
  );
}
