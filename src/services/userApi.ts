import axiosClient from "./axiosClient";
import { getKeycloakSession } from "@/services/keycloakSession";
import type { UserProfile, UserProfileUpdateRequest, JwtPayload } from "@/types";
export type { UserProfile, UserProfileUpdateRequest, JwtPayload };

const USER_CACHE_KEY = "haloticket_user_profile";
let inFlightProfilePromise: Promise<UserProfile> | null = null;

/** Giải mã phần payload của JWT (base64url, hỗ trợ ký tự Unicode) mà không kiểm tra chữ ký. Trả về `null` nếu token sai định dạng. */
export function parseJwt(token: string): JwtPayload | null {
  try {
    const base64Url = token.split(".")[1];
    if (!base64Url) return null;
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(jsonPayload) as JwtPayload;
  } catch {
    return null;
  }
}

/** Lấy hồ sơ người dùng từ localStorage; nếu không có thì dựng tạm từ thông tin trong access token. Trả về `null` khi cả hai đều không dùng được. */
export function getCachedUserProfile(): UserProfile | null {
  try {
    const raw = localStorage.getItem(USER_CACHE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // chuyển sang cách dự phòng bên dưới
  }

  // dự phòng: suy ra từ access_token nếu có thể
  const token = getKeycloakSession().getCurrentToken();
  if (token) {
    const payload = parseJwt(token);
    if (payload) {
      return {
        id: payload.sub,
        keycloakId: payload.sub,
        email: payload.email || "user@haloticket.vn",
        fullName: payload.name || payload.preferred_username || "Khách hàng HaloTicket",
        gender: "OTHER",
        status: "ACTIVE",
        roles: payload.realm_access?.roles || ["CUSTOMER"],
      };
    }
  }
  return null;
}

/** Lưu hồ sơ người dùng vào localStorage; khi `notify` là true thì phát sự kiện `user-updated` để các thành phần giao diện cập nhật. */
export function setCachedUserProfile(profile: UserProfile, notify = false): void {
  try {
    localStorage.setItem(USER_CACHE_KEY, JSON.stringify(profile));
    if (notify) {
      window.dispatchEvent(new Event("user-updated"));
    }
  } catch {
    // ignore
  }
}

export const userApi = {
  /** Tìm người nhận quà tặng theo email (đã cắt khoảng trắng). */
  findGiftRecipient: (email: string) =>
    axiosClient.get<unknown, { userId: string; email: string; fullName: string }>(
      `/users/gift-recipient?email=${encodeURIComponent(email.trim())}`,
    ),

  /** Tra cứu người dùng theo id Keycloak; trả về `null` nếu không tìm thấy hoặc lỗi. */
  getUserByKeycloakId: async (id: string): Promise<{ userId: string; fullName: string | null } | null> => {
    try {
      const response = await axiosClient.get<unknown, { userId: string; fullName: string | null }>(
        `/users/by-keycloak-id?id=${encodeURIComponent(id)}`
      );
      return response as { userId: string; fullName: string | null };
    } catch {
      return null;
    }
  },
  /** Đồng bộ người dùng hiện tại từ backend (`/users/me`), lưu vào cache và báo cho giao diện biết. */
  syncCurrentUser: async (): Promise<UserProfile> => {
    const response = await axiosClient.get<unknown, UserProfile>("/users/me");
    setCachedUserProfile(response, true);
    return response;
  },

  /** Lấy hồ sơ người dùng hiện tại. Gộp các lần gọi đồng thời vào một yêu cầu, và dùng hồ sơ trong cache khi API lỗi. */
  getProfile: async (): Promise<UserProfile> => {
    // dùng lại yêu cầu đang chạy nếu đã có
    if (inFlightProfilePromise) {
      return inFlightProfilePromise;
    }

    inFlightProfilePromise = (async () => {
      try {
        const response = await axiosClient.get<unknown, UserProfile>("/users/me");
        if (response && response.email) {
          setCachedUserProfile(response, false);
          return response;
        }
      } catch (error) {
        console.warn("Could not fetch user profile from API, falling back to cached profile:", error);
      } finally {
        inFlightProfilePromise = null;
      }

      const cached = getCachedUserProfile();
      if (cached) return cached;

      return null as unknown as UserProfile;
    })();

    return inFlightProfilePromise;
  },

  /** Cập nhật hồ sơ người dùng; ném lỗi nếu phản hồi không hợp lệ. */
  updateProfile: async (data: UserProfileUpdateRequest): Promise<UserProfile> => {
    const response = await axiosClient.put<unknown, UserProfile>("/users/me", data);
    if (response && response.email) {
      setCachedUserProfile(response, true);
      return response;
    }
    throw new Error("Không thể cập nhật thông tin. Vui lòng thử lại.");
  },

  /** Đổi mật khẩu của người dùng hiện tại. */
  changePassword: async (payload: { currentPassword: string; newPassword: string; otp?: string }): Promise<void> => {
    return axiosClient.put<unknown, void>("/users/me/password", payload);
  },
};
