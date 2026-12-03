import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AdminModal } from '../../../../components/admin/AdminModal';
import { FiMapPin, FiUsers, FiHome } from 'react-icons/fi';
import { CustomSelect } from '@/components/common/CustomSelect';

/** Dữ liệu biểu mẫu thêm hoặc sửa địa điểm. */
export interface VenueFormData {
  id?: string;
  name: string;
  address: string;
  city: string;
  ward?: string;
  capacity: number;
  type?: 'indoor' | 'outdoor' | 'hybrid';
  verified: boolean;
  isPublic?: boolean;
}

/** Props của hộp thoại địa điểm: trạng thái mở, hàm đóng, hàm gửi (trả về `true` nếu lưu thành công) và địa điểm đang sửa. */
interface VenueModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: VenueFormData) => Promise<boolean>;
  editingVenue?: VenueFormData | null;
}

/** Hộp thoại thêm hoặc sửa địa điểm; đặt lại biểu mẫu mỗi khi mở lại hoặc đổi địa điểm đang sửa. */
export const VenueModal: React.FC<VenueModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  editingVenue,
}) => {
  const { t: translate } = useTranslation();
  const defaultFormData: VenueFormData = {
    name: '',
    address: '',
    city: 'TP. Hồ Chí Minh',
    ward: '',
    capacity: 1000,
    type: 'indoor',
    verified: true,
    isPublic: true,
  };

  const [formData, setFormData] = useState<VenueFormData>(editingVenue || defaultFormData);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const submitLock = useRef(false);
  const [prevEditingVenue, setPrevEditingVenue] = useState(editingVenue);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

  if (editingVenue !== prevEditingVenue || isOpen !== prevIsOpen) {
    setPrevEditingVenue(editingVenue);
    setPrevIsOpen(isOpen);
    setFormData(editingVenue || defaultFormData);
    setError("");
  }

  /** Kiểm tra tên, địa chỉ, thành phố và sức chứa rồi gửi; khóa chống gửi hai lần và chỉ đóng hộp thoại khi lưu thành công. */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLock.current) return;
    if (!formData.name.trim() || !formData.address.trim() || !formData.city.trim() ||
      !Number.isFinite(formData.capacity) || formData.capacity < 0 || !Number.isInteger(formData.capacity)) {
      setError(translate("Vui lòng nhập tên, địa chỉ, thành phố và sức chứa hợp lệ."));
      return;
    }
    submitLock.current = true;
    setPending(true);
    setError("");
    try {
      if (await onSubmit(formData)) onClose();
      else setError(translate("Không thể lưu địa điểm. Vui lòng thử lại."));
    } catch {
      setError(translate("Không thể lưu địa điểm. Vui lòng thử lại."));
    } finally {
      submitLock.current = false;
      setPending(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AdminModal
      title={editingVenue ? translate('Chỉnh Sửa Địa Điểm') : translate('Thêm Địa Điểm Chính Thức')}
      subtitle={editingVenue ? translate('Cập nhật thông tin địa điểm trong hệ thống') : translate('Thêm địa điểm mới vào hệ thống')}
      icon={<FiHome className="w-5 h-5 text-blue-600 dark:text-blue-400" />}
      onClose={() => { if (!submitLock.current) onClose(); }}
      pending={pending}
      maxWidth="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Tên địa điểm */}
        <div>
          <label htmlFor="venue-name" className="block text-sm font-semibold app-text-main mb-1.5">
            {translate("Tên địa điểm")} <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <FiHome className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 app-text-muted" />
            <input
              id="venue-name"
              type="text"
              required
              placeholder={translate("VD: Trung Tâm Hội Nghị Gem Center")}
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full pl-10 pr-4 py-2 min-h-9 rounded-md app-bg-card border app-border app-text-main text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
            />
          </div>
        </div>

        {/* Địa chỉ */}
        <div>
          <label htmlFor="venue-address" className="block text-sm font-semibold app-text-main mb-1.5">
            {translate("Địa chỉ chi tiết")} <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <FiMapPin className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 app-text-muted" />
            <input
              id="venue-address"
              type="text"
              required
              placeholder={translate("VD: 8 Nguyễn Bỉnh Khiêm, Đa Kao, Quận 1")}
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              className="w-full pl-10 pr-4 py-2 min-h-9 rounded-md app-bg-card border app-border app-text-main text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
            />
          </div>
        </div>

        {/* Thành phố và sức chứa */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="venue-city" className="block text-sm font-semibold app-text-main mb-1.5">
              {translate("Tỉnh / Thành phố")}
            </label>
            <input
              id="venue-city"
              type="text"
              required
              placeholder={translate("VD: TP. Hồ Chí Minh, Hà Nội")}
              value={formData.city}
              onChange={(e) => setFormData({ ...formData, city: e.target.value })}
              className="w-full px-4 py-2 min-h-9 rounded-md app-bg-card border app-border app-text-main text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
            />
          </div>

          <div>
            <label htmlFor="venue-capacity" className="block text-sm font-semibold app-text-main mb-1.5">
              {translate("Sức chứa tối đa (người)")}
            </label>
            <div className="relative">
              <FiUsers className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 app-text-muted" />
              <input
                id="venue-capacity"
                type="number"
                min="0"
                step="1"
                required
                value={formData.capacity}
                onChange={(e) => setFormData({ ...formData, capacity: Number(e.target.value) })}
                className="w-full pl-10 pr-4 py-2 min-h-9 rounded-md app-bg-card border app-border app-text-main text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
              />
            </div>
          </div>
        </div>

        {/* Loại, phạm vi và trạng thái xác minh địa điểm */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="venue-scope" className="block text-sm font-semibold app-text-main mb-1.5">
              {translate("Phân loại địa điểm")}
            </label>
            <CustomSelect
              value={formData.isPublic !== false ? 'public' : 'private'}
              onChange={(val) => setFormData({ ...formData, isPublic: val === 'public' })}
              options={[
                { value: "public", label: translate("Địa điểm công cộng") },
                { value: "private", label: translate("Địa điểm riêng (BTC)") }
              ]}
              className="w-full"
            />
          </div>

          <div>
            <label htmlFor="venue-type" className="block text-sm font-semibold app-text-main mb-1.5">
              {translate("Loại hình")}
            </label>
            <CustomSelect
              value={formData.type || 'indoor'}
              onChange={(val) => setFormData({ ...formData, type: val as 'indoor' | 'outdoor' | 'hybrid' })}
              options={[
                { value: "indoor", label: translate("Trong nhà (Indoor)") },
                { value: "outdoor", label: translate("Ngoài trời (Outdoor)") },
                { value: "hybrid", label: translate("Phức hợp (Hybrid)") }
              ]}
              className="w-full"
            />
          </div>

          <div>
            <label htmlFor="venue-verified" className="block text-sm font-semibold app-text-main mb-1.5">
              {translate("Trạng thái Xác minh")}
            </label>
            <CustomSelect
              value={formData.verified ? 'true' : 'false'}
              onChange={(val) => setFormData({ ...formData, verified: val === 'true' })}
              options={[
                { value: "true", label: translate("Đã xác minh (Official)") },
                { value: "false", label: translate("Chờ xác minh (Unverified)") }
              ]}
              className="w-full"
            />
          </div>
        </div>

        {error && <p role="alert" aria-label={translate("Không thể lưu địa điểm")} className="rounded-lg border border-red-500/30 p-3 text-sm text-red-600">{error}</p>}

        {/* Thao tác của hộp thoại */}
        <div className="flex justify-end gap-3 pt-4 border-t app-border">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="px-5 py-2.5 text-sm font-bold rounded-lg border app-border app-text-muted hover:bg-[var(--bg-subnav)] transition-colors cursor-pointer"
          >
            {translate("Hủy bỏ")}
          </button>
          <button
            type="submit"
            disabled={pending}
            className="px-5 py-2.5 text-sm font-extrabold rounded-lg bg-blue-600 hover:bg-blue-500 text-white shadow-md transition-all active:scale-95 cursor-pointer"
          >
            {pending ? translate("Đang lưu...") : editingVenue ? translate('Cập Nhật') : translate('Lưu Địa Điểm')}
          </button>
        </div>
      </form>
    </AdminModal>
  );
};

export default VenueModal;
