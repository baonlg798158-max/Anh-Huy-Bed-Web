"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Archive,
  Barcode,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  Search,
  Upload,
  Download,
} from "lucide-react";
import { AdminApiError, adminApi } from "@/lib/admin-api";
import { formatDateTime, formatVnd, getProductStatusMeta } from "@/lib/format";
import type { AdminProductDetailDto, Category } from "@/lib/types";
import { productFileApi, saveFile } from "@/lib/product-file-api";

const STATUS_OPTIONS = [
  { value: "ALL", label: "Tất cả trạng thái" },
  { value: "ACTIVE", label: "Đang bán (ACTIVE)" },
  { value: "DRAFT", label: "Bản nháp (DRAFT)" },
  { value: "ARCHIVED", label: "Đã lưu trữ (ARCHIVED)" },
];

export default function AdminProductsPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<AdminProductDetailDto[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalItems, setTotalItems] = useState(0);

  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState("ALL");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [archivingId, setArchivingId] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    void adminApi
      .listCategories()
      .then(setCategories)
      .catch(() => {
        // non-blocking for category filter dropdown
      });
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listProducts({
        q: appliedSearch || undefined,
        categoryId: categoryId ? Number(categoryId) : undefined,
        status,
        page,
        size: 15,
      });
      setProducts(res.items ?? []);
      setTotalItems(res.totalItems ?? 0);
      setTotalPages(res.totalPages ?? 0);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.detail
          : "Không thể tải danh sách sản phẩm."
      );
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, categoryId, status, page]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  function handleSearchSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPage(0);
    setAppliedSearch(searchInput.trim());
  }

  async function handleArchive(product: AdminProductDetailDto) {
    if (
      !window.confirm(
        `Lưu trữ sản phẩm "${product.name}"? Sản phẩm sẽ chuyển sang trạng thái ARCHIVED và ẩn khỏi Storefront.`
      )
    ) {
      return;
    }
    setArchivingId(product.id);
    setError(null);
    try {
      await adminApi.archiveProduct(product.id);
      await loadProducts();
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.detail
          : "Không thể lưu trữ sản phẩm."
      );
    } finally {
      setArchivingId(null);
    }
  }

  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <main className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">
            Sản phẩm &amp; Biến thể SKU
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Quản lý danh mục sản phẩm, trạng thái bán, biến thể kích thước/màu và giá vốn.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={() => {
              setExporting(true);
              productFileApi.export().then(saveFile).catch(() => setError("Không xuất được file.")).finally(() => setExporting(false));
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--text-primary)] hover:bg-slate-50 disabled:opacity-60"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {exporting ? "Đang xuất..." : "Xuất file"}
          </button>
          <Link
            href="/catalog/products/import"
            className="inline-flex h-9 items-center gap-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--text-primary)] hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Nhập file
          </Link>
          <Link
            href="/catalog/products/labels"
            className="inline-flex h-9 items-center gap-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--text-primary)] hover:bg-slate-50"
          >
            <Barcode className="h-4 w-4" aria-hidden="true" />
            In tem mã vạch
          </Link>
          <Link
            href="/catalog/categories"
            className="inline-flex h-9 items-center rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--text-primary)] hover:bg-slate-50"
          >
            Danh mục
          </Link>
          <Link
            href="/catalog/products/new"
            className="inline-flex h-9 items-center gap-1.5 rounded bg-[var(--brand-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--brand-primary-hover)]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Thêm sản phẩm</span>
          </Link>
        </div>
      </header>

      {/* Filters */}
      <form
        onSubmit={handleSearchSubmit}
        className="grid gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-2 lg:grid-cols-12"
      >
        <div className="lg:col-span-5">
          <label htmlFor="prod-search" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Tìm theo tên hoặc slug
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]"
              aria-hidden="true"
            />
            <input
              id="prod-search"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Nhập tên sản phẩm hoặc slug..."
              className="h-9 w-full rounded border border-[var(--border-subtle)] pl-9 pr-3 text-sm"
            />
          </div>
        </div>

        <div className="lg:col-span-3">
          <label htmlFor="prod-cat" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Danh mục
          </label>
          <select
            id="prod-cat"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(0);
            }}
            className="h-9 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm"
          >
            <option value="">Tất cả danh mục</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="prod-status" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Trạng thái
          </label>
          <select
            id="prod-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(0);
            }}
            className="h-9 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end lg:col-span-2">
          <button
            type="submit"
            className="h-9 w-full rounded bg-[var(--brand-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--brand-primary-hover)]"
          >
            Lọc dữ liệu
          </button>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-danger)]" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Table */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3 text-xs text-[var(--text-secondary)]">
          <span>
            Tổng số: <strong className="text-[var(--text-primary)]">{totalItems}</strong> sản phẩm
          </span>
          <span>
            Trang {totalPages > 0 ? page + 1 : 0} / {totalPages}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-[var(--text-secondary)]">
              <tr className="border-b border-[var(--border-subtle)]">
                <th className="px-4 py-2.5 font-medium">Sản phẩm</th>
                <th className="px-4 py-2.5 font-medium">Danh mục</th>
                <th className="px-4 py-2.5 font-medium">Biến thể (SKU)</th>
                <th className="px-4 py-2.5 font-medium">Khoảng giá</th>
                <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                <th className="px-4 py-2.5 font-medium">Cập nhật</th>
                <th className="px-4 py-2.5 text-right font-medium">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Đang tải sản phẩm...
                    </span>
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                    Không tìm thấy sản phẩm nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                products.map((p) => {
                  const st = getProductStatusMeta(p.status);
                  const activeVariants = (p.variants ?? []).filter((v) => v.active);
                  const prices = (p.variants ?? []).map((v) => v.priceVnd);
                  const minPrice = prices.length > 0 ? Math.min(...prices) : null;
                  const maxPrice = prices.length > 0 ? Math.max(...prices) : null;

                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <Link
                          href={`/catalog/products/${p.id}`}
                          className="font-medium text-[var(--brand-primary)] hover:underline"
                        >
                          {p.name}
                        </Link>
                        <div className="font-mono text-xs text-[var(--text-secondary)]">
                          {p.slug}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-[var(--text-secondary)]">
                        {categoryMap.get(p.categoryId) ?? `#${p.categoryId}`}
                      </td>
                      <td className="px-4 py-2.5 text-xs">
                        <span className="font-medium text-[var(--text-primary)]">
                          {activeVariants.length}
                        </span>
                        <span className="text-[var(--text-secondary)]">
                          {" "}
                          / {(p.variants ?? []).length} SKU
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-xs font-medium text-[var(--text-primary)]">
                        {minPrice == null
                          ? "Chưa có SKU"
                          : minPrice === maxPrice
                            ? formatVnd(minPrice)
                            : `${formatVnd(minPrice)} – ${formatVnd(maxPrice)}`}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${st.className}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-[var(--text-secondary)]">
                        {formatDateTime(p.updatedAt)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/catalog/products/${p.id}`}
                            aria-label={`Chỉnh sửa ${p.name}`}
                            className="inline-flex h-8 items-center gap-1 rounded border border-[var(--border-subtle)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Sửa</span>
                          </Link>
                          {p.status !== "ARCHIVED" && (
                            <button
                              type="button"
                              onClick={() => void handleArchive(p)}
                              disabled={archivingId === p.id}
                              aria-label={`Lưu trữ ${p.name}`}
                              className="inline-flex h-8 items-center gap-1 rounded border border-red-200 px-2.5 text-xs font-medium text-[var(--status-danger)] hover:bg-red-50 disabled:opacity-50"
                            >
                              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Lưu trữ</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-4 py-3">
            <button
              type="button"
              disabled={page <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="inline-flex h-8 items-center gap-1 rounded border border-[var(--border-subtle)] px-3 text-xs font-medium disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>Trang trước</span>
            </button>
            <span className="text-xs text-[var(--text-secondary)]">
              Trang {page + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex h-8 items-center gap-1 rounded border border-[var(--border-subtle)] px-3 text-xs font-medium disabled:opacity-40"
            >
              <span>Trang sau</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
