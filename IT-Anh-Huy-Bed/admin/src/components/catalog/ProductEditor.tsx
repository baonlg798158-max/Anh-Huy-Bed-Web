"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  PowerOff,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { AdminApiError, adminApi } from "@/lib/admin-api";
import { formatVnd, getProductStatusMeta, slugify } from "@/lib/format";
import ProductMediaManager from "./ProductMediaManager";
import VariantGenerator from "./VariantGenerator";
import GroupPriceTable from "./GroupPriceTable";
import ImageUploader from "@/components/media/ImageUploader";
import { can, useAdminUser } from "@/lib/admin-user";
import type {
  AdminProductDetailDto,
  AdminVariantDto,
  Category,
  ProductStatus,
} from "@/lib/types";

interface ProductEditorProps {
  mode: "create" | "edit";
  productId?: number;
}

interface VariantFormState {
  id: number | null;
  sku: string;
  barcode: string;
  sizeLabel: string;
  colorLabel: string;
  thicknessLabel: string;
  materialLabel: string;
  priceVnd: string;
  compareAtVnd: string;
  costVnd: string;
  imageUrl: string;
  weightGrams: string;
  active: boolean;
}

const EMPTY_VARIANT: VariantFormState = {
  id: null,
  sku: "",
  barcode: "",
  sizeLabel: "",
  colorLabel: "",
  thicknessLabel: "",
  materialLabel: "",
  priceVnd: "0",
  compareAtVnd: "",
  costVnd: "0",
  imageUrl: "",
  weightGrams: "",
  active: true,
};

export default function ProductEditor({ mode, productId }: ProductEditorProps) {
  const seeCost = can(useAdminUser(), "FINANCE_READ", "CATALOG_WRITE", "INVENTORY_WRITE");
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [product, setProduct] = useState<AdminProductDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Product info state
  const [categoryId, setCategoryId] = useState("");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [brand, setBrand] = useState("");
  const [status, setStatus] = useState<ProductStatus>("DRAFT");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [vatRate, setVatRate] = useState("10");
  const [warrantyMonths, setWarrantyMonths] = useState("0");

  const [savingProduct, setSavingProduct] = useState(false);
  const [productError, setProductError] = useState<string | null>(null);
  const [productFieldErrors, setProductFieldErrors] = useState<Record<string, string>>({});
  const [productSuccess, setProductSuccess] = useState<string | null>(null);

  // Variant form state
  const [showVariantForm, setShowVariantForm] = useState(false);
  const [variantForm, setVariantForm] = useState<VariantFormState>(EMPTY_VARIANT);
  const [savingVariant, setSavingVariant] = useState(false);
  const [variantError, setVariantError] = useState<string | null>(null);
  const [variantFieldErrors, setVariantFieldErrors] = useState<Record<string, string>>({});
  const [variantSuccess, setVariantSuccess] = useState<string | null>(null);

  // Image form state

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const cats = await adminApi.listCategories();
      setCategories(cats);

      if (mode === "edit" && productId != null) {
        const detail = await adminApi.getProduct(productId);
        setProduct(detail);
        setCategoryId(String(detail.categoryId));
        setName(detail.name);
        setSlug(detail.slug);
        setBrand(detail.brand ?? "");
        setStatus(detail.status);
        setSummary(detail.summary ?? "");
        setDescription(detail.description ?? "");
        setVatRate(String(detail.vatRate ?? 10));
        setWarrantyMonths(String(detail.warrantyMonths ?? 0));
      } else if (cats.length > 0 && !categoryId) {
        setCategoryId(String(cats[0].id));
      }
    } catch (err) {
      setLoadError(
        err instanceof AdminApiError
          ? err.detail
          : "Không thể tải dữ liệu sản phẩm."
      );
    } finally {
      setLoading(false);
    }
  }, [mode, productId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSaveProduct(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setProductError(null);
    setProductFieldErrors({});
    setProductSuccess(null);

    if (!categoryId || !name.trim() || !slug.trim()) {
      setProductError("Danh mục, tên sản phẩm và slug là bắt buộc.");
      return;
    }

    const payload = {
      categoryId: Number(categoryId),
      name: name.trim(),
      slug: slug.trim().toLowerCase(),
      brand: brand.trim() || null,
      summary: summary.trim() || null,
      description: description.trim() || null,
      specs: product?.specs ?? {},
      layers: product?.layers ?? [],
      status,
      vatRate: Math.min(100, Math.max(0, Number.parseInt(vatRate, 10) || 0)),
      warrantyMonths: Math.max(0, Number.parseInt(warrantyMonths, 10) || 0),
    };

    setSavingProduct(true);
    try {
      if (mode === "create") {
        const created = await adminApi.createProduct(payload);
        router.replace(`/catalog/products/${created.id}`);
      } else if (productId != null) {
        const updated = await adminApi.updateProduct(productId, payload);
        setProduct(updated);
        setProductSuccess("Đã lưu thông tin sản phẩm thành công.");
      }
    } catch (err) {
      if (err instanceof AdminApiError) {
        if (err.status === 409) {
          setProductError(`Xung đột dữ liệu (409): ${err.detail}`);
          setProductFieldErrors({ slug: err.detail });
        } else {
          setProductError(err.detail);
          if (err.fieldErrors) setProductFieldErrors(err.fieldErrors);
        }
      } else {
        setProductError("Không thể lưu sản phẩm.");
      }
    } finally {
      setSavingProduct(false);
    }
  }

  function openAddVariant() {
    setVariantForm(EMPTY_VARIANT);
    setVariantError(null);
    setVariantFieldErrors({});
    setVariantSuccess(null);
    setShowVariantForm(true);
  }

  function openEditVariant(v: AdminVariantDto) {
    setVariantForm({
      id: v.id,
      sku: v.sku,
      barcode: v.barcode ?? "",
      sizeLabel: v.sizeLabel ?? "",
      colorLabel: v.colorLabel ?? "",
      thicknessLabel: v.thicknessLabel ?? "",
      materialLabel: v.materialLabel ?? "",
      priceVnd: String(v.priceVnd),
      compareAtVnd: v.compareAtVnd != null ? String(v.compareAtVnd) : "",
      costVnd: String(v.costVnd),
      imageUrl: v.imageUrl ?? "",
      weightGrams: v.weightGrams != null ? String(v.weightGrams) : "",
      active: v.active,
    });
    setVariantError(null);
    setVariantFieldErrors({});
    setVariantSuccess(null);
    setShowVariantForm(true);
  }

  async function handleSaveVariant(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (productId == null) return;
    setVariantError(null);
    setVariantFieldErrors({});
    setVariantSuccess(null);

    const payload = {
      sku: variantForm.sku.trim().toUpperCase() || null,
      barcode: variantForm.barcode.trim() || null,
      sizeLabel: variantForm.sizeLabel.trim() || null,
      colorLabel: variantForm.colorLabel.trim() || null,
      thicknessLabel: variantForm.thicknessLabel.trim() || null,
      materialLabel: variantForm.materialLabel.trim() || null,
      priceVnd: Math.max(0, Number.parseInt(variantForm.priceVnd, 10) || 0),
      compareAtVnd: variantForm.compareAtVnd.trim()
        ? Number.parseInt(variantForm.compareAtVnd, 10)
        : null,
      costVnd: Math.max(0, Number.parseInt(variantForm.costVnd, 10) || 0),
      imageUrl: variantForm.imageUrl.trim() || null,
      weightGrams: variantForm.weightGrams.trim()
        ? Number.parseInt(variantForm.weightGrams, 10)
        : null,
      active: variantForm.active,
    };

    setSavingVariant(true);
    try {
      if (variantForm.id != null) {
        await adminApi.updateVariant(productId, variantForm.id, payload);
        setVariantSuccess("Đã cập nhật biến thể.");
      } else {
        await adminApi.createVariant(productId, payload);
        setVariantSuccess("Đã thêm biến thể (SKU/mã vạch tự tạo nếu để trống).");
      }
      setShowVariantForm(false);
      setVariantForm(EMPTY_VARIANT);
      const refreshed = await adminApi.getProduct(productId);
      setProduct(refreshed);
    } catch (err) {
      if (err instanceof AdminApiError) {
        if (err.status === 409) {
          setVariantError(`Trùng lặp SKU / Barcode (409): ${err.detail}`);
          const lower = err.detail.toLowerCase();
          if (lower.includes("barcode")) {
            setVariantFieldErrors({ barcode: err.detail });
          } else {
            setVariantFieldErrors({ sku: err.detail });
          }
        } else {
          setVariantError(err.detail);
          if (err.fieldErrors) setVariantFieldErrors(err.fieldErrors);
        }
      } else {
        setVariantError("Không thể lưu biến thể.");
      }
    } finally {
      setSavingVariant(false);
    }
  }

  async function handleDeactivateVariant(v: AdminVariantDto) {
    if (productId == null) return;
    if (!window.confirm(`Ngưng hoạt động biến thể SKU "${v.sku}"?`)) return;
    setVariantError(null);
    setVariantSuccess(null);
    try {
      await adminApi.deactivateVariant(productId, v.id);
      const refreshed = await adminApi.getProduct(productId);
      setProduct(refreshed);
      setVariantSuccess(`Đã vô hiệu hóa SKU ${v.sku}.`);
    } catch (err) {
      setVariantError(
        err instanceof AdminApiError
          ? err.detail
          : "Không thể vô hiệu hóa biến thể."
      );
    }
  }



  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-sm text-[var(--text-secondary)]">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        <span>Đang tải thông tin sản phẩm...</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-6 text-sm text-red-900">
        <p className="font-semibold">Không thể tải sản phẩm</p>
        <p className="mt-1">{loadError}</p>
        <Link
          href="/catalog/products"
          className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-primary)] underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Quay lại danh sách sản phẩm
        </Link>
      </div>
    );
  }

  const statusMeta = getProductStatusMeta(status);

  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div className="flex items-center gap-3">
          <Link
            href="/catalog/products"
            aria-label="Quay lại danh sách sản phẩm"
            className="inline-flex h-9 w-9 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold text-[var(--text-primary)]">
                {mode === "create"
                  ? "Thêm sản phẩm mới"
                  : product?.name ?? `Sản phẩm #${productId}`}
              </h1>
              {mode === "edit" && (
                <span className={`rounded border px-2 py-0.5 text-xs font-medium ${statusMeta.className}`}>
                  {statusMeta.label}
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              {mode === "create"
                ? "Tạo thông tin cơ bản trước, sau đó bổ sung biến thể SKU và hình ảnh."
                : `ID #${productId} · Quản lý thông tin, SKU và hình ảnh sản phẩm.`}
            </p>
          </div>
        </div>
      </header>

      {/* 1. Product Info Form */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h2 className="border-b border-[var(--border-subtle)] pb-3 text-base font-semibold text-[var(--text-primary)]">
          Thông tin sản phẩm
        </h2>

        {productError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded border border-red-300 bg-red-50 p-3 text-xs text-red-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-danger)]" aria-hidden="true" />
            <span>{productError}</span>
          </div>
        )}

        {productSuccess && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2 rounded border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>{productSuccess}</span>
          </div>
        )}

        <form className="mt-4 grid gap-4 md:grid-cols-2" onSubmit={handleSaveProduct}>
          <div>
            <label htmlFor="p-name" className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
              Tên sản phẩm *
            </label>
            <input
              id="p-name"
              type="text"
              required
              value={name}
              onChange={(e) => {
                const v = e.target.value;
                setName(v);
                if (!slugTouched) setSlug(slugify(v));
              }}
              className="h-9 w-full rounded border border-[var(--border-subtle)] px-3 text-sm"
              placeholder="Ví dụ: Nệm cao su thiên nhiên Ánh Huy Premium"
            />
          </div>

          <div>
            <label htmlFor="p-slug" className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
              Slug (URL duy nhất) *
            </label>
            <input
              id="p-slug"
              type="text"
              required
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
              }}
              className="h-9 w-full rounded border border-[var(--border-subtle)] px-3 font-mono text-xs"
              placeholder="nem-cao-su-thien-nhien-anh-huy-premium"
            />
            {productFieldErrors.slug && (
              <p className="mt-1 text-xs text-[var(--status-danger)]">{productFieldErrors.slug}</p>
            )}
          </div>

          <div>
            <label htmlFor="p-category" className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
              Danh mục *
            </label>
            <select
              id="p-category"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-9 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm"
            >
              <option value="">— Chọn danh mục —</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="p-brand" className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
                Thương hiệu
              </label>
              <input
                id="p-brand"
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="h-9 w-full rounded border border-[var(--border-subtle)] px-3 text-sm"
                placeholder="Ánh Huy Bed"
              />
            </div>

            <div>
              <label htmlFor="p-status" className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
                Trạng thái *
              </label>
              <select
                id="p-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ProductStatus)}
                className="h-9 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm"
              >
                <option value="DRAFT">Bản nháp (DRAFT)</option>
                <option value="ACTIVE">Đang bán (ACTIVE)</option>
                <option value="ARCHIVED">Lưu trữ (ARCHIVED)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="p-vat" className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
              Thuế VAT (%) — giá bán đã gồm VAT
            </label>
            <input id="p-vat" type="number" min={0} max={100} value={vatRate}
              onChange={(e) => setVatRate(e.target.value)}
              className="h-9 w-full rounded border border-[var(--border-subtle)] px-3 text-sm" />
          </div>

          <div>
            <label htmlFor="p-warranty" className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
              Bảo hành (tháng, 0 = không)
            </label>
            <input id="p-warranty" type="number" min={0} value={warrantyMonths}
              onChange={(e) => setWarrantyMonths(e.target.value)}
              className="h-9 w-full rounded border border-[var(--border-subtle)] px-3 text-sm" />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="p-summary" className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
              Mô tả ngắn
            </label>
            <input
              id="p-summary"
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="h-9 w-full rounded border border-[var(--border-subtle)] px-3 text-sm"
              placeholder="Tóm tắt nổi bật hiển thị dưới tên sản phẩm"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="p-desc" className="mb-1 block text-xs font-medium text-[var(--text-primary)]">
              Mô tả chi tiết
            </label>
            <textarea
              id="p-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded border border-[var(--border-subtle)] p-3 text-sm"
              placeholder="Thông số chất liệu, hướng dẫn bảo quản, chính sách bảo hành..."
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={savingProduct}
              className="inline-flex h-9 items-center gap-2 rounded bg-[var(--brand-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>
                {savingProduct
                  ? "Đang lưu..."
                  : mode === "create"
                    ? "Tạo sản phẩm & Tiếp tục thêm SKU"
                    : "Lưu thay đổi sản phẩm"}
              </span>
            </button>
          </div>
        </form>
      </section>

      {/* 2. Variants Manager (Edit mode only) */}
      {mode === "edit" && product && (
        <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Biến thể &amp; SKU ({product.variants.length})
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Quản lý SKU, mã vạch, kích thước, màu sắc, giá bán và giá vốn.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddVariant}
              className="inline-flex h-9 items-center gap-1.5 rounded bg-[var(--brand-primary)] px-3.5 text-xs font-medium text-white hover:bg-[var(--brand-primary-hover)]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Thêm biến thể SKU</span>
            </button>
          </div>

          {variantError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded border border-red-300 bg-red-50 p-3 text-xs text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-danger)]" aria-hidden="true" />
              <span>{variantError}</span>
            </div>
          )}

          {variantSuccess && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2 rounded border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>{variantSuccess}</span>
            </div>
          )}

          {showVariantForm && (
            <form
              onSubmit={handleSaveVariant}
              className="mt-4 rounded-md border border-[var(--brand-primary)]/30 bg-slate-50 p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {variantForm.id != null
                    ? `Chỉnh sửa biến thể #${variantForm.id}`
                    : "Thêm biến thể mới"}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowVariantForm(false)}
                  aria-label="Đóng biểu mẫu biến thể"
                  className="rounded p-1 text-[var(--text-secondary)] hover:bg-slate-200"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="v-sku" className="mb-1 block text-xs font-medium">
                    Mã SKU (duy nhất) *
                  </label>
                  <input
                    id="v-sku"
                    type="text"
                    value={variantForm.sku}
                    onChange={(e) => setVariantForm((f) => ({ ...f, sku: e.target.value }))}
                    className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 font-mono text-xs"
                    placeholder="Để trống để tự tạo"
                  />
                  {variantFieldErrors.sku && (
                    <p className="mt-1 text-xs text-[var(--status-danger)]">{variantFieldErrors.sku}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="v-barcode" className="mb-1 block text-xs font-medium">
                    Mã vạch (Barcode)
                  </label>
                  <input
                    id="v-barcode"
                    type="text"
                    value={variantForm.barcode}
                    onChange={(e) => setVariantForm((f) => ({ ...f, barcode: e.target.value }))}
                    className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 font-mono text-xs"
                    placeholder="Để trống để tự tạo"
                  />
                  {variantFieldErrors.barcode && (
                    <p className="mt-1 text-xs text-[var(--status-danger)]">{variantFieldErrors.barcode}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="v-size" className="mb-1 block text-xs font-medium">
                    Kích thước
                  </label>
                  <input
                    id="v-size"
                    type="text"
                    value={variantForm.sizeLabel}
                    onChange={(e) => setVariantForm((f) => ({ ...f, sizeLabel: e.target.value }))}
                    className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
                    placeholder="1m8 x 2m"
                  />
                </div>

                <div>
                  <label htmlFor="v-color" className="mb-1 block text-xs font-medium">
                    Màu sắc
                  </label>
                  <input
                    id="v-color"
                    type="text"
                    value={variantForm.colorLabel}
                    onChange={(e) => setVariantForm((f) => ({ ...f, colorLabel: e.target.value }))}
                    className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
                    placeholder="Kem sữa"
                  />
                </div>

                <div>
                  <label htmlFor="v-thick" className="mb-1 block text-xs font-medium">Độ dày</label>
                  <input id="v-thick" type="text" value={variantForm.thicknessLabel}
                    onChange={(e) => setVariantForm((f) => ({ ...f, thicknessLabel: e.target.value }))}
                    className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm" placeholder="15cm" />
                </div>

                <div>
                  <label htmlFor="v-material" className="mb-1 block text-xs font-medium">Chất liệu</label>
                  <input id="v-material" type="text" value={variantForm.materialLabel}
                    onChange={(e) => setVariantForm((f) => ({ ...f, materialLabel: e.target.value }))}
                    className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm" placeholder="Cao su thiên nhiên" />
                </div>

                <div>
                  <label htmlFor="v-price" className="mb-1 block text-xs font-medium">
                    Giá bán (VND) *
                  </label>
                  <input
                    id="v-price"
                    type="number"
                    min={0}
                    required
                    value={variantForm.priceVnd}
                    onChange={(e) => setVariantForm((f) => ({ ...f, priceVnd: e.target.value }))}
                    className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="v-compare" className="mb-1 block text-xs font-medium">
                    Giá gốc so sánh (VND)
                  </label>
                  <input
                    id="v-compare"
                    type="number"
                    min={0}
                    value={variantForm.compareAtVnd}
                    onChange={(e) => setVariantForm((f) => ({ ...f, compareAtVnd: e.target.value }))}
                    className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="v-cost" className="mb-1 block text-xs font-medium">
                    Giá vốn (VND) *
                  </label>
                  <input
                    id="v-cost"
                    type="number"
                    min={0}
                    required
                    value={variantForm.costVnd}
                    onChange={(e) => setVariantForm((f) => ({ ...f, costVnd: e.target.value }))}
                    className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="v-weight" className="mb-1 block text-xs font-medium">
                    Khối lượng (gram)
                  </label>
                  <input
                    id="v-weight"
                    type="number"
                    min={0}
                    value={variantForm.weightGrams}
                    onChange={(e) => setVariantForm((f) => ({ ...f, weightGrams: e.target.value }))}
                    className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-3">
                  <span className="mb-1 block text-xs font-medium">Ảnh riêng của biến thể (website đổi ảnh khi khách chọn biến thể này)</span>
                  <div className="flex flex-wrap items-start gap-3">
                    {variantForm.imageUrl ? (
                      <div className="relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={variantForm.imageUrl} alt="" className="h-20 w-20 rounded border border-[var(--border-subtle)] object-cover" />
                        <button type="button" aria-label="Bỏ ảnh biến thể" onClick={() => setVariantForm((f) => ({ ...f, imageUrl: "" }))}
                          className="absolute -right-2 -top-2 rounded-full bg-white p-0.5 shadow"><X className="h-3.5 w-3.5 text-[var(--status-danger)]" /></button>
                      </div>
                    ) : null}
                    <div className="w-56">
                      <ImageUploader folder="variants" multiple={false} compact label="Tải ảnh biến thể"
                        onUploaded={(files) => setVariantForm((f) => ({ ...f, imageUrl: files[0]?.url ?? f.imageUrl }))} />
                    </div>
                    {product && product.images.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        <span className="w-full text-xs text-[var(--text-secondary)]">hoặc chọn từ ảnh sản phẩm:</span>
                        {product.images.map((im) => (
                          <button key={im.id} type="button" onClick={() => setVariantForm((f) => ({ ...f, imageUrl: im.imageUrl }))}
                            className={`overflow-hidden rounded border-2 ${variantForm.imageUrl === im.imageUrl ? "border-[var(--brand-primary)]" : "border-transparent"}`}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={im.imageUrl} alt={im.altText ?? ""} className="h-12 w-12 object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-end pb-1.5">
                  <label htmlFor="v-active" className="flex items-center gap-2 text-xs font-medium">
                    <input
                      id="v-active"
                      type="checkbox"
                      checked={variantForm.active}
                      onChange={(e) => setVariantForm((f) => ({ ...f, active: e.target.checked }))}
                      className="h-4 w-4"
                    />
                    <span>Đang kích hoạt</span>
                  </label>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2">
                <button
                  type="submit"
                  disabled={savingVariant}
                  className="inline-flex h-9 items-center gap-1.5 rounded bg-[var(--brand-primary)] px-4 text-xs font-medium text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{savingVariant ? "Đang lưu..." : "Lưu biến thể"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowVariantForm(false)}
                  className="inline-flex h-9 items-center rounded border border-[var(--border-subtle)] bg-white px-3 text-xs font-medium"
                >
                  Hủy
                </button>
              </div>
            </form>
          )}

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-[var(--text-secondary)]">
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="px-3 py-2 font-medium">SKU / Barcode</th>
                  <th className="px-3 py-2 font-medium">Kích thước / Màu</th>
                  <th className="px-3 py-2 text-right font-medium">Giá bán</th>
                  <th className="px-3 py-2 text-right font-medium">Giá so sánh</th>
                  <th className="px-3 py-2 text-right font-medium">Giá vốn</th>
                  <th className="px-3 py-2 font-medium">Trạng thái</th>
                  <th className="px-3 py-2 text-right font-medium">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {product.variants.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-xs text-[var(--text-secondary)]">
                      Sản phẩm chưa có biến thể SKU nào.
                    </td>
                  </tr>
                ) : (
                  product.variants.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2">
                        <div className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                          {v.sku}
                        </div>
                        {v.barcode && (
                          <div className="font-mono text-[11px] text-[var(--text-secondary)]">
                            {v.barcode}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {[v.sizeLabel, v.colorLabel].filter(Boolean).join(" · ") || "Mặc định"}
                      </td>
                      <td className="px-3 py-2 text-right text-xs font-semibold">
                        {formatVnd(v.priceVnd)}
                      </td>
                      <td className="px-3 py-2 text-right text-xs text-[var(--text-secondary)]">
                        {v.compareAtVnd != null ? formatVnd(v.compareAtVnd) : "—"}
                      </td>
                      <td className="px-3 py-2 text-right text-xs text-[var(--text-secondary)]">
                        {seeCost ? formatVnd(v.costVnd) : "—"}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${
                            v.active
                              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                              : "border-slate-300 bg-slate-100 text-slate-700"
                          }`}
                        >
                          {v.active ? "Đang bán" : "Đã tắt"}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditVariant(v)}
                            aria-label={`Sửa biến thể ${v.sku}`}
                            className="inline-flex h-7 items-center gap-1 rounded border border-[var(--border-subtle)] px-2 text-xs hover:bg-slate-100"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            Sửa
                          </button>
                          {v.active && (
                            <button
                              type="button"
                              onClick={() => void handleDeactivateVariant(v)}
                              aria-label={`Vô hiệu hóa biến thể ${v.sku}`}
                              className="inline-flex h-7 items-center gap-1 rounded border border-red-200 px-2 text-xs text-[var(--status-danger)] hover:bg-red-50"
                            >
                              <PowerOff className="h-3 w-3" aria-hidden="true" />
                              Tắt
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 3. Images (upload kéo thả) + 4. tạo biến thể hàng loạt + 5. bảng giá theo nhóm khách */}
      {mode === "edit" && product && (
        <>
          <ProductMediaManager product={product} onChanged={setProduct} />
          <VariantGenerator product={product} onChanged={setProduct} />
          <GroupPriceTable product={product} />
        </>
      )}
    </main>
  );
}
