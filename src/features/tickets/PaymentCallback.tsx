import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FiCheckCircle, FiClock, FiXCircle, FiRefreshCw } from "react-icons/fi";
import { paymentApi } from "@/services/paymentApi";
import { bookingApi } from "@/services/bookingApi";
import { marketplaceApi } from "@/services/marketplaceApi";
import { PATHS } from "@/routes/paths";

/** Trang đích sau khi cổng thanh toán chuyển về: kiểm tra mã phản hồi VNPay, xác nhận với payment-service, nếu là đơn mua lại vé thì chờ chuyển quyền sở hữu, rồi chuyển sang chi tiết đơn. */
export default function PaymentCallback() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const vnpResponseCode = searchParams.get("vnp_ResponseCode");
  const vnpTransactionStatus = searchParams.get("vnp_TransactionStatus");
  const isVnPay = vnpResponseCode !== null || searchParams.has("vnp_TxnRef");
  const bookingIdParam = isVnPay ? searchParams.get("vnp_TxnRef") : searchParams.get("bookingId");

  const [status, setStatus] = useState<"verifying" | "success" | "pending" | "error">("verifying");
  const [message, setMessage] = useState(t("Hệ thống đang xác thực giao dịch thanh toán..."));

  useEffect(() => {
    let isMounted = true;
    const showPending = (detail: string) => {
      if (isMounted) {
        setStatus("pending");
        setMessage(detail);
      }
    };
    const reconciliationMessage = t("Chưa thể xác nhận giao dịch VNPay với HaloTicket. Nếu tài khoản đã bị trừ tiền, hãy kiểm tra lại giao dịch này và giữ mã giao dịch để đối soát.");

    /** Thực hiện chuỗi xác thực thanh toán (thăm dò tối đa 10 lần, và 20 lần cho chuyển vé), cập nhật trạng thái và thông báo; không cập nhật nếu component đã gỡ. */
    async function processCallback() {
      try {
        let isResale = false;
        try {
          const pending = JSON.parse(localStorage.getItem("haloticket_pending_order") || "{}");
          isResale = pending.kind === "RESALE" && pending.bookingId === bookingIdParam;
        } catch {
          isResale = false;
        }

        if (isVnPay && vnpResponseCode && vnpResponseCode !== "00") {
          if (isMounted) {
            setStatus("error");
            setMessage(t("Thanh toán không thành công. Mã lỗi từ VNPay: {{code}}", { code: vnpResponseCode }));
          }
          return;
        }

        if (!bookingIdParam) throw new Error(t("Thiếu mã giao dịch thanh toán"));

        let targetCode = bookingIdParam;
        if (isVnPay) {
          if (vnpResponseCode !== "00" || vnpTransactionStatus !== "00") {
            showPending(reconciliationMessage);
            return;
          }
          const booking = await bookingApi.getBookingById(bookingIdParam);
          if (booking?.id === bookingIdParam) {
            isResale = false;
            targetCode = booking.bookingCode || bookingIdParam;
          } else {
            const purchase = await marketplaceApi.getResalePurchaseStatus(bookingIdParam).catch(() => null);
            if (purchase?.transactionId !== bookingIdParam) {
              showPending(t("Chưa tìm thấy đơn tương ứng trong phiên hiện tại. Hãy đăng nhập bằng tài khoản đã đặt vé để kiểm tra lại. Nếu đã bị trừ tiền, hãy giữ mã giao dịch để đối soát."));
              return;
            }
            isResale = true;
          }
          if (!isMounted) return;
          const confirmation = await paymentApi.confirmVnPayReturn(searchParams);
          if (confirmation?.RspCode !== "00" && confirmation?.RspCode !== "02") {
            showPending(reconciliationMessage);
            return;
          }
        }

        // Với vé bán lại, trạng thái giao dịch do marketplace-service xác nhận.
        let paymentCompleted = isVnPay && isResale;
        for (let attempt = 0; attempt < 10 && !paymentCompleted && isMounted; attempt += 1) {
          const verification = await paymentApi.verifyPaymentStatus(bookingIdParam);
          paymentCompleted = Boolean(verification && ["COMPLETED", "PAID", "SUCCESS"].includes(verification.status));
          if (!paymentCompleted) await new Promise((resolve) => window.setTimeout(resolve, 1000));
        }
        if (!paymentCompleted) {
          // chưa xác nhận kịp không có nghĩa là thất bại: tiền có thể đã trừ, hệ thống sẽ cập nhật đơn sau
          if (isMounted) {
            setStatus("pending");
            setMessage(t("Giao dịch đang được xử lý. Nếu tài khoản của bạn đã bị trừ tiền, đơn sẽ được cập nhật trong ít phút và bạn không cần thanh toán lại. Hãy kiểm tra lại trong mục Vé của tôi."));
          }
          return;
        }

        if (isResale) {
          if (isMounted) setMessage(t("Thanh toán thành công. Đang chuyển quyền sở hữu vé..."));
          let transferCompleted = false;
          for (let attempt = 0; attempt < 20 && !transferCompleted && isMounted; attempt += 1) {
            const purchase = await marketplaceApi.getResalePurchaseStatus(bookingIdParam);
            if (["REFUND_PENDING", "REFUNDED", "CANCELLED", "EXPIRED"].includes(purchase.status)) {
              showPending(t("Giao dịch chuyển vé không hoàn tất. Hãy kiểm tra trạng thái hoàn tiền."));
              return;
            }
            transferCompleted = purchase.status === "COMPLETED";
            if (!transferCompleted) await new Promise((resolve) => window.setTimeout(resolve, 1000));
          }
          if (!transferCompleted) {
            if (isMounted) {
              setStatus("pending");
              setMessage(t("Vé đang được chuyển quyền. Vui lòng kiểm tra lại sau."));
            }
            return;
          }
        }

        if (!isVnPay && !isResale && isMounted) {
          const bookingResp = await bookingApi.getBookingById(bookingIdParam);
          targetCode = bookingResp?.bookingCode || bookingIdParam;
        }

        if (isMounted) {
          setStatus("success");
          setMessage(isResale ? t("Vé mới đã được cấp vào Vé của tôi.") : t("Xác thực thanh toán thành công!"));
          localStorage.removeItem("haloticket_pending_order");
        }
        setTimeout(() => {
          if (isMounted) navigate(PATHS.ORDER_DETAIL(targetCode));
        }, 1200);

      } catch (err) {
        if (isMounted) {
          if (isVnPay && vnpResponseCode === "00") {
            showPending(reconciliationMessage);
            return;
          }
          setStatus("error");
          setMessage(err instanceof Error ? err.message : t("Không thể xác thực giao dịch. Vui lòng thử lại."));
        }
      }
    }

    processCallback();
    return () => {
      isMounted = false;
    };
  }, [searchParams, isVnPay, vnpResponseCode, vnpTransactionStatus, bookingIdParam, navigate, t]);

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center p-6 app-bg-page app-text-main font-sans">
      <div className="w-full max-w-md app-bg-card border app-border rounded-3xl p-8 shadow-2xl text-center space-y-6">
        {status === "verifying" && (
          <div className="space-y-4">
            <div className="w-16 h-16 rounded-full bg-blue-500/10 text-blue-600 mx-auto flex items-center justify-center">
              <FiRefreshCw className="w-8 h-8 animate-spin text-blue-600" />
            </div>
            <h2 className="text-lg font-black uppercase tracking-wider app-text-main">{t("Xử lý thanh toán")}</h2>
            <p className="text-xs app-text-sub leading-relaxed">{message}</p>
          </div>
        )}

        {status === "success" && (
          <div className="space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-500/10 text-emerald-500 mx-auto flex items-center justify-center animate-bounce">
              <FiCheckCircle className="w-8 h-8" />
            </div>
            <h2 className="text-lg font-black uppercase tracking-wider text-emerald-500">{t("Thanh toán thành công!")}</h2>
            <p className="text-xs app-text-sub leading-relaxed">{message}</p>
          </div>
        )}

        {status === "pending" && (
          <div className="space-y-4">
            <div className="w-16 h-16 rounded-full bg-amber-500/10 text-amber-500 mx-auto flex items-center justify-center">
              <FiClock className="w-8 h-8" />
            </div>
            <h2 className="text-lg font-black uppercase tracking-wider text-amber-500">{t("Giao dịch đang được xử lý")}</h2>
            <p className="text-xs app-text-sub leading-relaxed">{message}</p>

            <div className="flex flex-col sm:flex-row gap-2 justify-center">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-5 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs shadow-md transition-all cursor-pointer"
              >
                {t("Kiểm tra lại")}
              </button>
              <button
                type="button"
                onClick={() => navigate(PATHS.MY_TICKETS)}
                className="px-5 py-3 rounded-2xl app-bg-main border app-border app-text-main font-extrabold text-xs transition-all cursor-pointer"
              >
                {t("Xem vé của tôi")}
              </button>
            </div>
          </div>
        )}

        {status === "error" && (
          <div className="space-y-4">
            <div className="w-16 h-16 rounded-full bg-rose-500/10 text-rose-500 mx-auto flex items-center justify-center">
              <FiXCircle className="w-8 h-8" />
            </div>
            <h2 className="text-lg font-black uppercase tracking-wider text-rose-500">{t("Thanh toán thất bại")}</h2>
            <p className="text-xs app-text-sub leading-relaxed">{message}</p>

            <button
              type="button"
              onClick={() => navigate("/checkout")}
              className="px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs shadow-md transition-all cursor-pointer"
            >
              {t("Thử lại thanh toán")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
