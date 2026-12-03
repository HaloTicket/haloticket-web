import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { ImageUp, Link2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AdminModal } from "@/components/admin/AdminModal";
import { mediaApi } from "@/services/mediaApi";
import type { Category } from "@/types/adminConfig";

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const control = "blog-management-control w-full";
const button = "blog-management-control blog-management-button";
const slugify = (value: string) => value.toLowerCase().normalize("NFD")
  .replace(/\p{M}/gu, "").replaceAll("đ", "d").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export function CategoryFormModal({ category, categories, onSave, onClose }: {
  category: Category | null;
  categories: Category[];
  onSave: (payload: Partial<Category>) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    name: category?.name ?? "",
    slug: category?.slug ?? "",
    description: category?.description ?? "",
    imageUrl: category?.imageUrl ?? "",
    active: category?.active !== false && category?.status !== "INACTIVE",
  });
  const [slugEdited, setSlugEdited] = useState(!!category);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<"url" | "upload">("url");
  const [uploading, setUploading] = useState(false);
  const [uploadPreview, setUploadPreview] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const pending = saving || uploading;

  const change = <Field extends keyof typeof form>(field: Field, value: typeof form[Field]) => {
    setError("");
    setForm(current => ({ ...current, [field]: value }));
  };

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || pending) return;
    const preview = URL.createObjectURL(file);
    setUploadPreview(preview);
    setUploading(true);
    try {
      const result = (await mediaApi.uploadImage(file, "categories")) as { imageUrl?: string; data?: { imageUrl?: string } };
      const url = result?.imageUrl || result?.data?.imageUrl;
      if (!url) throw new Error("Missing uploaded URL");
      change("imageUrl", url);
    } catch {
      toast.error(t("Lỗi tải ảnh lên"));
    } finally {
      setUploadPreview("");
      URL.revokeObjectURL(preview);
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const name = form.name.trim();
    const slug = form.slug.trim();
    const others = categories.filter(item => item.id !== category?.id);
    const problem = !name ? "Vui lòng nhập tên danh mục."
      : !slug ? "Vui lòng nhập đường dẫn (slug)."
      : !slugPattern.test(slug) ? "Đường dẫn chỉ gồm chữ thường không dấu, số và dấu gạch ngang."
      : others.some(item => item.name.trim().toLowerCase() === name.toLowerCase()) ? "Đã có danh mục trùng tên."
      : others.some(item => item.slug?.toLowerCase() === slug.toLowerCase()) ? "Đã có danh mục trùng đường dẫn."
      : "";
    if (problem) {
      setError(problem);
      return;
    }

    setSaving(true);
    setError("");
    try {
      await onSave({
        name, slug, description: form.description.trim(), imageUrl: form.imageUrl.trim(),
        active: form.active, status: form.active ? "ACTIVE" : "INACTIVE",
      });
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Có lỗi xảy ra khi lưu danh mục.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminModal title={t(category ? "Sửa danh mục" : "Thêm danh mục mới")} onClose={onClose} pending={pending}>
      <form onSubmit={save} noValidate>
        <fieldset disabled={pending} className="space-y-4">
          {error && <p role="alert" className="rounded-md border app-border p-3 text-sm text-(--color-danger)">{t(error)}</p>}

          <label className="blog-filter-date">{t("Tên danh mục")}
            <input required className={control} value={form.name} placeholder={t("Ví dụ: Nhạc kịch")}
              onChange={event => {
                const name = event.target.value;
                setError("");
                setForm(current => ({ ...current, name, slug: slugEdited ? current.slug : slugify(name) }));
              }} />
          </label>
          <label className="blog-filter-date">{t("Đường dẫn (Slug)")}
            <input required className={control} value={form.slug} placeholder={t("Ví dụ: nhac-kich")}
              onChange={event => { setSlugEdited(true); change("slug", event.target.value); }} />
          </label>
          <label className="blog-filter-date">{t("Mô tả")}
            <textarea rows={3} className="w-full rounded-(--blog-control-radius) border app-border app-bg-card px-3 py-2 text-sm app-text-main"
              value={form.description} onChange={event => change("description", event.target.value)} />
          </label>

          <div className="space-y-2">
            <p className="text-xs font-semibold app-text-main">{t("Hình ảnh đại diện")}</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t("Nguồn ảnh danh mục")}>
              {([["url", Link2, "Nhập URL"], ["upload", ImageUp, "Tải ảnh lên"]] as const).map(([value, Icon, label]) => (
                <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)}
                  className={`${button} ${mode === value ? "blog-management-selected" : ""}`}>
                  <Icon size={15} aria-hidden="true" />{t(label)}
                </button>
              ))}
            </div>
            {mode === "url" ? (
              <input className={control} aria-label={t("Đường dẫn ảnh danh mục")} inputMode="url" placeholder="https://…"
                value={form.imageUrl} onChange={event => change("imageUrl", event.target.value)} />
            ) : (
              <div className="flex min-h-18 flex-wrap items-center gap-3 rounded-(--blog-control-radius) border border-dashed app-border p-3">
                {(uploadPreview || form.imageUrl) && <img src={uploadPreview || form.imageUrl} alt="" className="size-14 rounded-md object-cover" />}
                <button type="button" onClick={() => fileRef.current?.click()} className={button}>
                  {t(uploading ? "Đang tải..." : form.imageUrl ? "Thay đổi ảnh" : "Chọn ảnh để tải lên")}
                </button>
                <input type="file" accept="image/*" ref={fileRef} onChange={upload} hidden />
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-sm app-text-main">
            <input type="checkbox" checked={form.active} onChange={event => change("active", event.target.checked)}
              className="size-4 accent-(--color-brand-primary)" />
            {t("Hiển thị trên trang chủ và khi chọn danh mục")}
          </label>
        </fieldset>
        <div className="mt-4 flex flex-wrap justify-end gap-2 border-t app-border pt-4">
          <button type="button" className={button} disabled={pending} onClick={onClose}>{t("Hủy")}</button>
          <button type="submit" className={`${button} blog-management-create`} disabled={pending}>{t(saving ? "Đang lưu..." : "Lưu")}</button>
        </div>
      </form>
    </AdminModal>
  );
}
