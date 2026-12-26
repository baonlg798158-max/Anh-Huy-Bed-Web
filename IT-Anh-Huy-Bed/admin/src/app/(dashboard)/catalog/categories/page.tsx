"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { AdminApiError, adminApi } from "@/lib/admin-api";
import { formatDateTime, slugify } from "@/lib/format";
import type { Category } from "@/lib/types";
import ImageUploader from "@/components/media/ImageUploader";

interface CategoryFormState {
  id: number | null;
  parentId: string;
  name: string;
  slug: string;
  sortOrder: string;
  active: boolean;
  imageUrl: string;
  description: string;
}

const EMPTY_FORM: CategoryFormState = {
  id: null,
  parentId: "",
  name: "",
  slug: "",
  sortOrder: "0",
  active: true,
  imageUrl: "",
  description: "",
};

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [form, setForm] = useState<CategoryFormState>(EMPTY_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await adminApi.listCategories();
      setCategories(list);
    } catch (err) {
      setLoadError(
        err instanceof AdminApiError
          ? err.detail
          : "Không thể tải danh sách danh mục."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  function startEdit(cat: Category) {
    setForm({
      id: cat.id,
      parentId: cat.parentId != null ? String(cat.parentId) : "",
      name: cat.name,
      slug: cat.slug,
      sortOrder: String(cat.sortOrder),
      active: cat.active,
      imageUrl: cat.imageUrl ?? "",
      description: cat.description ?? "",
    });
    setSlugTouched(true);
    setFormError(null);
    setFieldErrors({});
    setSuccessMsg(null);
  }

  function resetForm() {
    setForm(EMPTY_FORM);
    setSlugTouched(false);
    setFormError(null);
    setFieldErrors({});
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});
    setSuccessMsg(null);

    if (!form.name.trim() || !form.slug.trim()) {
      setFormError("Tên danh mục và slug là bắt buộc.");
      return;
    }

    const payload = {
      parentId: form.parentId ? Number(form.parentId) : null,
      name: form.name.trim(),
      slug: form.slug.trim().toLowerCase(),
      sortOrder: Number.parseInt(form.sortOrder, 10) || 0,
      active: form.active,
      imageUrl: form.imageUrl || null,
      description: form.description.trim() || null,
    };

    setSaving(true);
    try {
      if (form.id != null) {
        await adminApi.updateCategory(form.id, payload);
        setSuccessMsg(`Đã cập nhật danh mục "${payload.name}".`);
      } else {
        await adminApi.createCategory(payload);
        setSuccessMsg(`Đã tạo danh mục "${payload.name}".`);
      }
      resetForm();
      await loadCategories();
    } catch (err) {
      if (err instanceof AdminApiError) {
        if (err.status === 409) {
          setFormError(`Trùng lặp dữ liệu (409): ${err.detail}`);
          setFieldErrors({ slug: err.detail });
        } else {
          setFormError(err.detail);
          if (err.fieldErrors) setFieldErrors(err.fieldErrors);
        }
      } else {
        setFormError("Không thể lưu danh mục.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(cat: Category) {
    if (!window.confirm(`Xóa danh mục "${cat.name}" (${cat.slug})?`)) return;
    setDeletingId(cat.id);
    setFormError(null);
    setSuccessMsg(null);
    try {
      await adminApi.deleteCategory(cat.id);
      setSuccessMsg(`Đã xóa danh mục "${cat.name}".`);
      if (form.id === cat.id) resetForm();
      await loadCategories();
    } catch (err) {
      setFormError(
        err instanceof AdminApiError
          ? err.detail
          : "Không thể xóa danh mục (có thể đang được sản phẩm tham chiếu)."
      );
    } finally {
      setDeletingId(null);
    }
  }

  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">
            Quản lý Danh mục sản phẩm
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Tạo, chỉnh sửa và sắp xếp cây danh mục Mùng · Chăn · Ga · Gối · Nệm.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadCategories()}
          disabled={loading}
          className="inline-flex h-9 items-center gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--text-primary)] hover:bg-slate-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>Làm mới</span>
        </button>
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Form */}
        <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:col-span-4">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {form.id != null ? `Sửa danh mục #${form.id}` : "Thêm danh mục mới"}
            </h2>
            {form.id != null && (
              <button
                type="button"
                onClick={resetForm}
                aria-label="Hủy chỉnh sửa"
                className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Hủy
              </button>
            )}
          </div>

          {formError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded border border-red-300 bg-red-50 p-3 text-xs text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-danger)]" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2 rounded border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}

          <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="cat-name" className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
                Tên danh mục *
              </label>
              <input
                id="cat-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    name: val,
                    slug: !slugTouched ? slugify(val) : prev.slug,
                  }));
                }}
                className="h-9 w-full rounded border border-[var(--border-subtle)] px-3 text-sm"
                placeholder="Ví dụ: Nệm cao su thiên nhiên"
              />
              {fieldErrors.name && (
                <p className="mt-1 text-xs text-[var(--status-danger)]">{fieldErrors.name}</p>
              )}
            </div>

            <div>
              <label htmlFor="cat-slug" className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
                Slug (duy nhất) *
              </label>
              <input
                id="cat-slug"
                type="text"
                required
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setForm((prev) => ({ ...prev, slug: e.target.value }));
                }}
                className="h-9 w-full rounded border border-[var(--border-subtle)] px-3 font-mono text-xs"
                placeholder="nem-cao-su-thien-nhien"
              />
              {fieldErrors.slug && (
                <p className="mt-1 text-xs text-[var(--status-danger)]">{fieldErrors.slug}</p>
              )}
            </div>

            <div>
              <label htmlFor="cat-parent" className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
                Danh mục cha
              </label>
              <select
                id="cat-parent"
                value={form.parentId}
                onChange={(e) => setForm((prev) => ({ ...prev, parentId: e.target.value }))}
                className="h-9 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm"
              >
                <option value="">— Danh mục gốc —</option>
                {categories
                  .filter((c) => c.id !== form.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.slug})
                    </option>
                  ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cat-sort" className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
                  Thứ tự hiển thị
                </label>
                <input
                  id="cat-sort"
                  type="number"
                  value={form.sortOrder}
                  onChange={(e) => setForm((prev) => ({ ...prev, sortOrder: e.target.value }))}
                  className="h-9 w-full rounded border border-[var(--border-subtle)] px-3 text-sm"
                />
              </div>
              <div className="flex items-end pb-1.5">
                <label htmlFor="cat-active" className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
                  <input
                    id="cat-active"
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm((prev) => ({ ...prev, active: e.target.checked }))}
                    className="h-4 w-4 rounded border-[var(--border-subtle)]"
                  />
                  <span>Đang hiển thị</span>
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-[var(--text-primary)]">Ảnh danh mục (hiện trên website)</span>
              {form.imageUrl ? (
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={form.imageUrl} alt="" className="h-16 w-24 rounded border border-[var(--border-subtle)] object-cover" />
                  <button type="button" className="text-xs text-[var(--status-danger)] hover:underline" onClick={() => setForm((prev) => ({ ...prev, imageUrl: "" }))}>
                    Bỏ ảnh
                  </button>
                </div>
              ) : (
                <ImageUploader folder="categories" multiple={false} compact onUploaded={(files) => setForm((prev) => ({ ...prev, imageUrl: files[0]?.url ?? "" }))} />
              )}
              <textarea
                aria-label="Mô tả danh mục"
                rows={2}
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Mô tả ngắn cho trang danh mục"
                className="w-full rounded border border-[var(--border-subtle)] p-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-9 w-full items-center justify-center gap-2 rounded bg-[var(--brand-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>
                {saving
                  ? "Đang lưu..."
                  : form.id != null
                    ? "Cập nhật danh mục"
                    : "Tạo danh mục"}
              </span>
            </button>
          </form>
        </section>

        {/* Table */}
        <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:col-span-8">
          <div className="border-b border-[var(--border-subtle)] px-4 py-3">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Danh sách danh mục ({categories.length})
            </h2>
          </div>

          {loadError && (
            <div role="alert" className="m-4 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-900">
              {loadError}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-[var(--text-secondary)]">
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="px-4 py-2.5 font-medium">ID</th>
                  <th className="px-4 py-2.5 font-medium">Tên &amp; Slug</th>
                  <th className="px-4 py-2.5 font-medium">Danh mục cha</th>
                  <th className="px-4 py-2.5 text-center font-medium">Thứ tự</th>
                  <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                  <th className="px-4 py-2.5 text-right font-medium">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        Đang tải danh mục...
                      </span>
                    </td>
                  </tr>
                ) : categories.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                      Chưa có danh mục nào. Hãy tạo danh mục đầu tiên ở khung bên trái.
                    </td>
                  </tr>
                ) : (
                  categories.map((cat) => (
                    <tr key={cat.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 text-xs text-[var(--text-secondary)]">
                        #{cat.id}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-[var(--text-primary)]">{cat.name}</div>
                        <div className="font-mono text-xs text-[var(--text-secondary)]">
                          {cat.slug}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          Tạo lúc: {formatDateTime(cat.createdAt)}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-[var(--text-secondary)]">
                        {cat.parentId ? categoryNameById.get(cat.parentId) ?? `#${cat.parentId}` : "Gốc"}
                      </td>
                      <td className="px-4 py-2.5 text-center text-xs">{cat.sortOrder}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${
                            cat.active
                              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                              : "border-slate-300 bg-slate-100 text-slate-700"
                          }`}
                        >
                          {cat.active ? "Hiển thị" : "Đang ẩn"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEdit(cat)}
                            aria-label={`Sửa danh mục ${cat.name}`}
                            className="inline-flex h-8 items-center gap-1 rounded border border-[var(--border-subtle)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Sửa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(cat)}
                            disabled={deletingId === cat.id}
                            aria-label={`Xóa danh mục ${cat.name}`}
                            className="inline-flex h-8 items-center gap-1 rounded border border-red-200 px-2.5 text-xs font-medium text-[var(--status-danger)] hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Xóa</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
