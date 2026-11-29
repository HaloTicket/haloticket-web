import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FiBell, FiCheck } from "react-icons/fi";
import { toast } from "sonner";
import { PATHS } from "@/routes/paths";
import { organizerProfileApi } from "@/services/organizerProfileApi";

export function CreatorFollowButton({ profileId, authenticated }: { profileId: string; authenticated: boolean }) {
  const [following, setFollowing] = useState(false);
  const [loading, setLoading] = useState(authenticated);
  const [failed, setFailed] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!authenticated) return;
    let current = true;
    organizerProfileApi.getFollowState(profileId)
      .then((state) => { if (current) setFollowing(state.following); })
      .catch(() => { if (current) setFailed(true); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [authenticated, profileId]);

  const toggle = async () => {
    if (!authenticated) {
      sessionStorage.setItem("haloticket_auth_redirect", location.pathname + location.search);
      navigate(PATHS.LOGIN);
      return;
    }
    setLoading(true);
    try {
      const state = failed ? await organizerProfileApi.getFollowState(profileId)
        : await organizerProfileApi.setFollowing(profileId, !following);
      setFollowing(state.following);
      setFailed(false);
    } catch {
      toast.error("Không thể cập nhật theo dõi. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <button type="button" aria-pressed={following} disabled={loading}
      className={`inline-flex min-h-10 shrink-0 items-center justify-center gap-2 self-start rounded-xl border px-4 text-sm font-bold sm:self-center ${following
        ? "app-border app-bg-card app-text-brand"
        : "border-transparent bg-blue-600 text-white hover:bg-blue-700"} disabled:opacity-60`}
      title="Nhận thông báo bài viết mới và nhắc sự kiện sắp mở bán"
      onClick={() => void toggle()}>
      {following ? <FiCheck className="size-4" aria-hidden="true" /> : <FiBell className="size-4" aria-hidden="true" />}
      {failed ? "Thử tải lại theo dõi" : following ? "Đang theo dõi" : "Theo dõi"}
    </button>
  );
}
