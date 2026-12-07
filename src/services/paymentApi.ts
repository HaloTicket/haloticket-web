import axiosClient from "./axiosClient";
import type {
  PaymentCreateRequest,
  PaymentResponse,
  VnPayUrlResponse,
  VietQrPayloadResponse,
} from "@/types";

export const paymentApi = {
  /** Chuyển các tham số của VNPay sang backend để kiểm tra chữ ký. */
  confirmVnPayReturn: async (params: URLSearchParams): Promise<Record<string, string>> => {
    const vnpayParams = new URLSearchParams([...params].filter(([key]) => key.startsWith("vnp_")));
    return axiosClient.get<unknown, Record<string, string>>(`/payments/vnpay/ipn?${vnpayParams.toString()}`);
  },
  /** Tạo bản ghi thanh toán mới. Ném lại lỗi nếu gọi API thất bại; trả về `null` nếu phản hồi không hợp lệ. */
  createPayment: async (request: PaymentCreateRequest): Promise<PaymentResponse | null> => {
    try {
      const response: unknown = await axiosClient.post("/payments", request);
      if (response && typeof response === "object") {
        return response as PaymentResponse;
      }
      return null;
    } catch (err) {
      console.error("Failed to create payment:", err);
      throw err;
    }
  },

  /** Tạo URL thanh toán VNPay cho một số tiền (kèm nội dung và mã đặt vé tùy chọn). Trả về `null` nếu phản hồi không có `paymentUrl`. */
  createVnPayUrl: async (amount: number, orderInfo?: string, bookingId?: string): Promise<string | null> => {
    try {
      const params = new URLSearchParams();
      params.append("amount", amount.toString());
      if (orderInfo) params.append("orderInfo", orderInfo);
      if (bookingId) params.append("bookingId", bookingId);

      const response: unknown = await axiosClient.post(`/payments/vnpay/create-url?${params.toString()}`);
      if (response && typeof response === "object" && "paymentUrl" in response) {
        return (response as VnPayUrlResponse).paymentUrl;
      }
      return null;
    } catch (err) {
      console.error("Failed to generate VNPay URL:", err);
      throw err;
    }
  },

  /** Tạo dữ liệu mã VietQR cho đơn đặt vé. Trả về `null` nếu phản hồi không hợp lệ; ném lại lỗi khi gọi API thất bại. */
  createVietQrPayload: async (
    amount: number,
    bookingCode: string,
    bookingId: string
  ): Promise<VietQrPayloadResponse | null> => {
    try {
      const params = new URLSearchParams();
      params.append("amount", amount.toString());
      if (bookingCode) params.append("bookingCode", bookingCode);
      params.append("bookingId", bookingId);

      const response: unknown = await axiosClient.post(`/payments/vietqr/create-payload?${params.toString()}`);
      if (response && typeof response === "object") {
        return response as VietQrPayloadResponse;
      }
      return null;
    } catch (err) {
      console.error("Failed to create VietQR payload:", err);
      throw err;
    }
  },

  /** Tạo URL thanh toán MoMo cho một số tiền (kèm nội dung và mã đặt vé tùy chọn). Trả về `null` nếu thiếu `paymentUrl`. */
  createMoMoUrl: async (amount: number, orderInfo?: string, bookingId?: string): Promise<string | null> => {
    try {
      const params = new URLSearchParams();
      params.append("amount", amount.toString());
      if (orderInfo) params.append("orderInfo", orderInfo);
      if (bookingId) params.append("bookingId", bookingId);

      const response: unknown = await axiosClient.post(`/payments/momo/create-url?${params.toString()}`);
      if (response && typeof response === "object" && "paymentUrl" in response) {
        return (response as { paymentUrl: string }).paymentUrl;
      }
      return null;
    } catch (err) {
      console.error("Failed to generate MoMo URL:", err);
      throw err;
    }
  },

  /** Tạo URL thanh toán ZaloPay cho một số tiền (kèm nội dung và mã đặt vé tùy chọn). Trả về `null` nếu thiếu `paymentUrl`. */
  createZaloPayUrl: async (amount: number, orderInfo?: string, bookingId?: string): Promise<string | null> => {
    try {
      const params = new URLSearchParams();
      params.append("amount", amount.toString());
      if (orderInfo) params.append("orderInfo", orderInfo);
      if (bookingId) params.append("bookingId", bookingId);

      const response: unknown = await axiosClient.post(`/payments/zalopay/create-url?${params.toString()}`);
      if (response && typeof response === "object" && "paymentUrl" in response) {
        return (response as { paymentUrl: string }).paymentUrl;
      }
      return null;
    } catch (err) {
      console.error("Failed to generate ZaloPay URL:", err);
      throw err;
    }
  },

  /** Tạo URL thanh toán ShopeePay cho một số tiền (kèm nội dung và mã đặt vé tùy chọn). Trả về `null` nếu thiếu `paymentUrl`. */
  createShopeePayUrl: async (amount: number, orderInfo?: string, bookingId?: string): Promise<string | null> => {
    try {
      const params = new URLSearchParams();
      params.append("amount", amount.toString());
      if (orderInfo) params.append("orderInfo", orderInfo);
      if (bookingId) params.append("bookingId", bookingId);

      const response: unknown = await axiosClient.post(`/payments/shopeepay/create-url?${params.toString()}`);
      if (response && typeof response === "object" && "paymentUrl" in response) {
        return (response as { paymentUrl: string }).paymentUrl;
      }
      return null;
    } catch (err) {
      console.error("Failed to generate ShopeePay URL:", err);
      throw err;
    }
  },

  /** Kiểm tra trạng thái thanh toán của một đơn đặt vé (thêm tham số thời gian để tránh cache). Trả về `null` nếu lỗi. */
  verifyPaymentStatus: async (bookingId: string): Promise<PaymentResponse | null> => {
    try {
      const response: unknown = await axiosClient.get(`/payments/verify/${bookingId}?_t=${Date.now()}`);
      if (response && typeof response === "object") {
        return response as PaymentResponse;
      }
      return null;
    } catch (err) {
      console.error("Failed to verify payment status:", err);
      return null;
    }
  },

};
