import { useTranslation } from "react-i18next";
import { t as translate } from "@/i18n";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FiMail, FiAlertCircle, FiCheck, FiLoader, FiShield } from "react-icons/fi";
import { GoogleAuthButton, PasswordField } from "@/features/auth/components";
import { PATHS } from "@/routes/paths";
import { getAuthErrorMessage, type ApiError, type LocalizedError } from "@/services/authApi";

/** Thông tin đăng nhập: email, mật khẩu và mã OTP 2FA/MFA (tùy chọn). */
export interface LoginCredentials {
  email: string;
  password: string;
  otp?: string;
}

/** Props của trang đăng nhập: hàm đăng nhập bằng mật khẩu và hàm đăng nhập bằng Google. */
interface LoginProps {
  onSubmit: (credentials: LoginCredentials, onSuccess?: () => void) => Promise<void>;
  onGoogleLogin: () => Promise<void>;
  onAdminLogin?: () => Promise<void>;
}

/** Trang đăng nhập bằng email và mật khẩu hoặc Google; hiện cảnh báo khi phiên hết hạn (tham số {@code session_expired=true}). */
export default function Login({ onSubmit, onGoogleLogin, onAdminLogin }: LoginProps) {
  const { t, i18n } = useTranslation();
  const [searchParams] = useSearchParams();
  const isSessionExpired = searchParams.get("session_expired") === "true";
  const adminLogin = searchParams.get("admin") === "true";
  const isEnglish = i18n.resolvedLanguage === "en";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [otpRequired, setOtpRequired] = useState(false);
  const [error, setError] = useState<LocalizedError>();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  /** Gửi thông tin đăng nhập, bật trạng thái thành công khi xong hoặc hiện lỗi đã được địa phương hóa. */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    const trimmedOtp = otp.trim();
    if (otpRequired && !/^\d{6,8}$/.test(trimmedOtp)) {
      setError({ key: "Mã xác thực 2 bước gồm 6 đến 8 chữ số." });
      return;
    }
    setIsSuccess(false);
    setIsSubmitting(true);
    try {
      await onSubmit(
        { email: email.trim(), password, ...(otpRequired && trimmedOtp ? { otp: trimmedOtp } : {}) },
        () => setIsSuccess(true),
      );
    } catch (submitError) {
      setIsSuccess(false);
      if ((submitError as Partial<ApiError>)?.code === "OTP_REQUIRED") {
        setOtpRequired(true);
      }
      setError(getAuthErrorMessage(submitError, t("Không thể đăng nhập. Vui lòng thử lại.")));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className={`auth-panel auth-panel--login ${isSuccess ? "auth-login--success" : ""}`}>
      {isSuccess && <div className="auth-login-success" role="status" aria-live="polite">
        <div className="auth-login-success-mark"><FiCheck aria-hidden="true" /></div>
        <h2>{t("Đăng nhập thành công!")}</h2>
        <p>{t("Chào mừng bạn quay trở lại!")}</p>
      </div>}
      <div className={isSuccess ? "auth-login-content--hidden" : undefined}>
      <div className="auth-heading">
        <h1 className="auth-title">{t("Đăng nhập")}</h1>
        <p className="auth-subtitle">{t("Chào mừng bạn quay trở lại!")}</p>
      </div>

      {isSessionExpired && (
        <div className="mb-4 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center gap-2">
          <FiAlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
          <span>{t("Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.")}</span>
        </div>
      )}

      <form className="auth-form" onSubmit={handleSubmit}>

        <div>
          <label className="auth-label" htmlFor="login-email">
            Email
          </label>
          <div className="auth-input-shell">
            <div className="auth-input-icon">
              <FiMail aria-hidden="true" />
            </div>
            <input
              autoComplete="email"
              className="auth-input auth-input--icon"
              id="login-email"
              onChange={(event) => {
                setEmail(event.target.value);
                if (otpRequired) {
                  setOtpRequired(false);
                  setOtp("");
                }
              }}
              placeholder={translate("Nhập email của bạn")}
              required
              type="email"
              value={email}
            />
          </div>
        </div>

        {/* Ô mật khẩu */}
        <PasswordField
          autoComplete="current-password"
          id="login-password"
          label={translate("Mật khẩu")}
          onChange={setPassword}
          placeholder={translate("Nhập mật khẩu của bạn")}
          value={password}
        />

        {otpRequired && (
          <div>
            <label className="auth-label" htmlFor="login-otp">
              {translate("Mã xác thực 2 bước (MFA)")}
            </label>
            <div className="auth-input-shell">
              <div className="auth-input-icon">
                <FiShield aria-hidden="true" />
              </div>
              <input
                autoComplete="one-time-code"
                autoFocus
                className="auth-input auth-input--icon"
                id="login-otp"
                inputMode="numeric"
                maxLength={8}
                onChange={(event) => setOtp(event.target.value.replace(/\D/g, ""))}
                placeholder={translate("Nhập mã 6 chữ số từ ứng dụng xác thực")}
                required
                type="text"
                value={otp}
              />
            </div>
          </div>
        )}

        {/* Thông báo lỗi */}
        {error && (
          <div className="auth-error" role="alert">
            {translate(error.key, error.values)}
          </div>
        )}

        <button
          className="auth-button"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting && <FiLoader className="animate-spin mr-2" aria-hidden="true" />}
          {isSubmitting ? translate("Đang đăng nhập...") : translate("Đăng nhập")}
        </button>

        <div className="auth-link-row">
          <Link
            className="auth-link"
            to={PATHS.FORGOT_PASSWORD}
          >
            {translate("Quên mật khẩu?")}</Link>
        </div>

        <div className="auth-divider" aria-hidden="true">
          <span>{translate("HOẶC")}</span>
        </div>

        <GoogleAuthButton onClick={onGoogleLogin} />
        {adminLogin && onAdminLogin && <button className="auth-google-button" type="button"
          disabled={isSubmitting} onClick={() => {
            setError(undefined);
            setIsSubmitting(true);
            void onAdminLogin().catch((err) => {
              setError(getAuthErrorMessage(err, t("Không thể đăng nhập. Vui lòng thử lại.")));
              setIsSubmitting(false);
            });
          }}>{isEnglish ? "Sign in with Keycloak (supports OTP)" : "Đăng nhập qua Keycloak (hỗ trợ OTP)"}</button>}

        <div className="auth-switch">
          {translate("Chưa có tài khoản?")}{" "}
          <Link
            className="auth-link"
            to={PATHS.REGISTER}
          >
            {translate("Đăng ký ngay")}</Link>
        </div>
      </form>
      </div>
    </section>
  );
}
