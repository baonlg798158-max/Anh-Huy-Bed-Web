"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Drawer } from "vaul";
import { SHOWROOM_EASE } from "@/components/ui/MotionPrimitives";
import {
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  RefreshCw,
  Rows3,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { getCategories, getProducts } from "@/lib/api-client";
import { ProductCard, ProductCardSkeleton } from "@/components/catalog/ProductCard";
import type {
  PageResponse,
  PublicCategory,
  PublicProductSummary,
} from "@/lib/types";

interface ProductCatalogClientProps {
  initialQuery?: string;
  initialCategory?: string;
  initialSize?: string;
  initialSort?: "newest" | "price_asc" | "price_desc";
  initialPage?: number;
  initialPrice?: string;
}

const SIZE_OPTIONS = [
  { label: "1m2 × 2m (120×200)", value: "1m2x2m" },
  { label: "1m4 × 2m (140×200)", value: "1m4x2m" },
  { label: "1m6 × 2m (160×200)", value: "1m6x2m" },
  { label: "1m8 × 2m (180×200)", value: "1m8x2m" },
  { label: "2m0 × 2m2 (200×220)", value: "2mx2m2" },
];

const PRICE_OPTIONS = [
  { label: "Dưới 1.000.000 ₫", value: "0-1000000", min: 0, max: 1_000_000 },
  { label: "1.000.000 ₫ – 3.000.000 ₫", value: "1000000-3000000", min: 1_000_000, max: 3_000_000 },
  { label: "3.000.000 ₫ – 6.000.000 ₫", value: "3000000-6000000", min: 3_000_000, max: 6_000_000 },
  { label: "6.000.000 ₫ – 10.000.000 ₫", value: "6000000-10000000", min: 6_000_000, max: 10_000_000 },
  { label: "Trên 10.000.000 ₫", value: "10000000-", min: 10_000_000, max: undefined },
];

function parsePriceRange(raw: string): { minPrice?: number; maxPrice?: number } {
  const found = PRICE_OPTIONS.find((p) => p.value === raw);
  if (found) return { minPrice: found.min, maxPrice: found.max };
  const m = raw.match(/^(\d*)-(\d*)$/);
  if (!m) return {};
  const minPrice = m[1] ? Number(m[1]) : undefined;
  const maxPrice = m[2] ? Number(m[2]) : undefined;
  return {
    minPrice: Number.isFinite(minPrice) ? minPrice : undefined,
    maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
  };
}

/**
 * Trang Bộ Sưu Tập chuẩn khung Edena (/collections/chan-ra-goi).
 * BUG FIXED: Dùng trực tiếp URL searchParams làm nguồn sự thật duy nhất ->
 * bấm chọn danh mục khác từ Header Mega-Menu hoặc gõ tìm kiếm mới khi đang ở /san-pham
 * luôn cập nhật ngay lập tức, không bao giờ bị đóng băng hay ghi đè ngược URL cũ.
 */
export function ProductCatalogClient({
  initialQuery = "",
  initialCategory = "",
  initialSize = "",
  initialSort = "newest",
  initialPage = 0,
  initialPrice = "",
}: ProductCatalogClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Read live filters directly from URL (fallback to SSR initial props on first frame)
  const q = searchParams.get("q") ?? initialQuery;
  const category = searchParams.get("category") ?? initialCategory;
  const size = searchParams.get("size") ?? initialSize;
  const price = searchParams.get("price") ?? initialPrice;
  const inStockOnly = searchParams.get("inStock") === "true";
  const rawSort = searchParams.get("sort") ?? initialSort;
  const sort: "newest" | "price_asc" | "price_desc" =
    rawSort === "price_asc" || rawSort === "price_desc" ? rawSort : "newest";
  const rawPage = searchParams.get("page");
  const page = rawPage ? Math.max(0, Number.parseInt(rawPage, 10) || 0) : initialPage;

  const [searchDraft, setSearchDraft] = useState(q);
  const [categories, setCategories] = useState<PublicCategory[]>([]);
  const [data, setData] = useState<PageResponse<PublicProductSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [cols, setCols] = useState<3 | 4>(3);

  useEffect(() => {
    setSearchDraft(q);
  }, [q]);

  const updateUrl = useCallback(
    (patch: Record<string, string | null | undefined>, resetPage = true) => {
      const sp = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === undefined || v === "" || (k === "sort" && v === "newest")) {
          sp.delete(k);
        } else {
          sp.set(k, v);
        }
      }
      if (resetPage && !("page" in patch)) {
        sp.delete("page");
      }
      const qs = sp.toString();
      router.push(qs ? `/san-pham?${qs}` : "/san-pham", { scroll: false });
    },
    [router, searchParams]
  );

  const clearAllFilters = () => {
    setSearchDraft("");
    router.push("/san-pham", { scroll: false });
  };

  useEffect(() => {
    let alive = true;
    getCategories()
      .then((cats) => {
        if (alive && Array.isArray(cats)) setCategories(cats);
      })
      .catch(() => {
        // Categories optional if offline
      });
    return () => {
      alive = false;
    };
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { minPrice, maxPrice } = parsePriceRange(price);
    try {
      const res = await getProducts({
        q: q || undefined,
        category: category || undefined,
        size: size || undefined,
        minPrice,
        maxPrice,
        inStock: inStockOnly ? true : undefined,
        sort,
        page,
        sizePage: 12,
      });
      setData(res);
    } catch {
      setError("Chưa kết nối được máy chủ danh mục sản phẩm. Bạn có thể bấm Thử lại ngay bên dưới.");
    } finally {
      setLoading(false);
    }
  }, [q, category, size, price, inStockOnly, sort, page]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const rootCats = useMemo(
    () =>
      categories
        .filter((c) => c.parentId === null)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [categories]
  );

  const activeCategoryObj = useMemo(
    () => categories.find((c) => c.slug === category) ?? null,
    [categories, category]
  );

  const subCategories = useMemo(() => {
    if (!activeCategoryObj) return [];
    const parentId =
      activeCategoryObj.parentId !== null
        ? activeCategoryObj.parentId
        : activeCategoryObj.id;
    return categories
      .filter((c) => c.parentId === parentId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [categories, activeCategoryObj]);

  const activeFilterChips = useMemo(() => {
    const chips: { key: string; label: string; onClear: () => void }[] = [];
    if (q) {
      chips.push({
        key: "q",
        label: `Từ khóa: “${q}”`,
        onClear: () => updateUrl({ q: null }),
      });
    }
    if (category) {
      chips.push({
        key: "cat",
        label: `Danh mục: ${activeCategoryObj?.name ?? category}`,
        onClear: () => updateUrl({ category: null }),
      });
    }
    if (size) {
      const szLabel = SIZE_OPTIONS.find((s) => s.value === size)?.label ?? size;
      chips.push({
        key: "size",
        label: `Size: ${szLabel}`,
        onClear: () => updateUrl({ size: null }),
      });
    }
    if (price) {
      const prLabel = PRICE_OPTIONS.find((p) => p.value === price)?.label ?? price;
      chips.push({
        key: "price",
        label: `Giá: ${prLabel}`,
        onClear: () => updateUrl({ price: null }),
      });
    }
    if (inStockOnly) {
      chips.push({
        key: "stock",
        label: "Còn hàng sẵn",
        onClear: () => updateUrl({ inStock: null }),
      });
    }
    return chips;
  }, [q, category, activeCategoryObj, size, price, inStockOnly, updateUrl]);

  const filterPanel = (
    <div className="space-y-6">
      {/* Search within collection */}
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-gold-deep)]">
          Tìm trong bộ sưu tập
        </p>
        <form
          className="mt-2 flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            updateUrl({ q: searchDraft.trim() || null });
            setMobileFilterOpen(false);
          }}
        >
          <input
            type="search"
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
            placeholder="Tên sản phẩm, Tencel, Cotton…"
            aria-label="Từ khóa lọc sản phẩm"
            className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-white px-3 text-sm outline-none focus:border-[var(--brand-primary)]"
          />
          <button
            type="submit"
            aria-label="Tìm"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-primary)] text-white hover:bg-[var(--brand-primary-hover)]"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </div>

      {/* Category Filter */}
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-gold-deep)]">
          Danh mục sản phẩm
        </p>
        <ul className="mt-2.5 space-y-1">
          <li>
            <button
              type="button"
              onClick={() => {
                updateUrl({ category: null });
                setMobileFilterOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition ${
                !category
                  ? "bg-[var(--brand-primary)] font-semibold text-white"
                  : "text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
              }`}
            >
              <span>Tất cả bộ sưu tập</span>
            </button>
          </li>
          {rootCats.map((cat) => {
            const active = category === cat.slug;
            const children = categories
              .filter((x) => x.parentId === cat.id)
              .sort((a, b) => a.sortOrder - b.sortOrder);
            return (
              <li key={cat.id}>
                <button
                  type="button"
                  onClick={() => {
                    updateUrl({ category: active ? null : cat.slug });
                    setMobileFilterOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition ${
                    active
                      ? "bg-[var(--brand-primary)] font-semibold text-white"
                      : "text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                  }`}
                >
                  <span>{cat.name}</span>
                </button>
                {children.length > 0 && (
                  <ul className="ml-3 mt-1 space-y-0.5 border-l border-[var(--border-subtle)] pl-2.5">
                    {children.map((sub) => {
                      const subActive = category === sub.slug;
                      return (
                        <li key={sub.id}>
                          <button
                            type="button"
                            onClick={() => {
                              updateUrl({ category: subActive ? cat.slug : sub.slug });
                              setMobileFilterOpen(false);
                            }}
                            className={`w-full rounded-md px-2.5 py-1.5 text-left text-xs transition ${
                              subActive
                                ? "bg-[var(--bg-dawn-soft)] font-bold text-[var(--brand-primary)]"
                                : "text-[var(--text-secondary)] hover:text-[var(--brand-primary)]"
                            }`}
                          >
                            {sub.name}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Size Filter (Edena standard mattress/bedding sizes) */}
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-gold-deep)]">
          Kích thước giường
        </p>
        <div className="mt-2.5 grid grid-cols-1 gap-1.5">
          {SIZE_OPTIONS.map((sz) => {
            const active = size === sz.value;
            return (
              <button
                key={sz.value}
                type="button"
                onClick={() => {
                  updateUrl({ size: active ? null : sz.value });
                  setMobileFilterOpen(false);
                }}
                className={`flex min-h-[38px] items-center justify-between rounded-lg border px-3 text-xs font-semibold transition ${
                  active
                    ? "border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white"
                    : "border-[var(--border-subtle)] bg-white text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                }`}
              >
                <span>{sz.label}</span>
                {active && <X className="h-3.5 w-3.5" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Price Filter */}
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-gold-deep)]">
          Khoảng giá
        </p>
        <div className="mt-2.5 space-y-1.5">
          {PRICE_OPTIONS.map((pr) => {
            const active = price === pr.value;
            return (
              <button
                key={pr.value}
                type="button"
                onClick={() => {
                  updateUrl({ price: active ? null : pr.value });
                  setMobileFilterOpen(false);
                }}
                className={`flex min-h-[38px] w-full items-center justify-between rounded-lg border px-3 text-left text-xs font-medium transition ${
                  active
                    ? "border-[var(--brand-primary)] bg-[var(--bg-dawn-soft)] font-bold text-[var(--brand-primary)]"
                    : "border-[var(--border-subtle)] bg-white text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                }`}
              >
                <span>{pr.label}</span>
                {active && <X className="h-3.5 w-3.5" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Stock Toggle */}
      <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-white p-3">
        <span className="text-xs font-semibold text-[var(--text-primary)]">
          Chỉ hiện sản phẩm còn sẵn
        </span>
        <input
          type="checkbox"
          checked={inStockOnly}
          onChange={(e) => updateUrl({ inStock: e.target.checked ? "true" : null })}
          className="h-4 w-4 accent-[var(--brand-primary)]"
        />
      </label>
    </div>
  );

  return (
    <div>
      {/* 1. Full-Bleed Architectural Collection Banner (matches Homepage Hero proportions) */}
      <section className="relative w-full overflow-hidden border-b border-[var(--border-subtle)] bg-[#121F32] text-white">
        <div className="absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/hero-bedroom.jpg"
            alt=""
            aria-hidden="true"
            className="h-full w-full object-cover object-[70%_45%] opacity-40"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#0E1A2B]/95 via-[#14243B]/88 to-[#162840]/60"
          />
        </div>

        <div className="relative z-10 mx-auto max-w-[var(--container-max)] px-4 py-8 sm:px-6 sm:py-10 lg:px-10 2xl:px-14">
          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="text-xs text-white/70">
            <ol className="flex flex-wrap items-center gap-1.5">
              <li>
                <Link href="/" className="transition hover:text-white">
                  Trang chủ
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li>
                <Link href="/san-pham" className="transition hover:text-white">
                  Bộ sưu tập
                </Link>
              </li>
              {activeCategoryObj && (
                <>
                  <li aria-hidden="true">/</li>
                  <li className="font-medium text-[#E6CA93]">
                    {activeCategoryObj.name}
                  </li>
                </>
              )}
            </ol>
          </nav>

          <div className="mt-4 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E6CA93]">
              <motion.span
                aria-hidden="true"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.36, ease: SHOWROOM_EASE }}
                className="h-px w-6 origin-left bg-[#E6CA93]"
              />
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ánh Huy Sleep Collection</span>
              </span>
            </div>
            <h1 className="font-editorial mt-2 text-2xl font-semibold leading-tight sm:text-[32px]">
              <span className="relative inline-block overflow-hidden">
                <motion.span
                  className="block"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.01, delay: 0.44 }}
                >
                  {activeCategoryObj
                    ? activeCategoryObj.name
                    : q
                      ? `Kết quả tìm kiếm “${q}”`
                      : "Chăn Ga Gối Nệm Chính Hãng"}
                </motion.span>
                <motion.span
                  aria-hidden="true"
                  initial={{ x: "-102%" }}
                  animate={{ x: ["-102%", "0%", "102%"] }}
                  transition={{
                    duration: 0.62,
                    delay: 0.16,
                    times: [0, 0.48, 1],
                    ease: [0.65, 0, 0.35, 1],
                  }}
                  className="pointer-events-none absolute inset-0 bg-[#C89B49]"
                />
              </span>
            </h1>
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.56, ease: SHOWROOM_EASE }}
              className="mt-2.5 text-sm leading-relaxed text-white/80"
            >
              {activeCategoryObj?.description ||
                "Tuyển chọn chất liệu Tencel mát lạnh, Cotton thoáng khí và nệm nâng đỡ chuẩn cột sống. Đủ kích thước từ 1m2 đến 2m2, bảo hành điện tử minh bạch."}
            </motion.p>
          </div>

          {/* Quick Horizontal Category Pill Tabs */}
          {rootCats.length > 0 && (
            <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => updateUrl({ category: null })}
                className={`shrink-0 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  !category
                    ? "bg-[#C89B49] text-[#0D1726]"
                    : "border border-white/20 bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                Tất cả
              </button>
              {rootCats.map((c) => {
                const isAct =
                  category === c.slug || activeCategoryObj?.parentId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => updateUrl({ category: c.slug })}
                    className={`shrink-0 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                      isAct
                        ? "bg-[#C89B49] text-[#0D1726]"
                        : "border border-white/20 bg-white/10 text-white hover:bg-white/20"
                    }`}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-[var(--container-max)] px-4 py-6 sm:px-6 md:py-8 lg:px-10 2xl:px-14">

      {/* Sub-category quick chips if inside a parent category */}
      {subCategories.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[var(--text-secondary)]">
            Dòng sản phẩm:
          </span>
          {subCategories.map((sub) => {
            const active = category === sub.slug;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => updateUrl({ category: active ? null : sub.slug })}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white"
                    : "border-[var(--border-subtle)] bg-white text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                }`}
              >
                {sub.name}
              </button>
            );
          })}
        </div>
      )}

      {/* 3. Main 2-Column Edena Filter + Grid Layout */}
      <div className="mt-7 grid gap-8 lg:grid-cols-12">
        {/* Desktop Sticky Filter Sidebar (Slide in from left) */}
        <motion.aside
          initial={{ opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.48, delay: 0.14, ease: SHOWROOM_EASE }}
          className="hidden lg:col-span-3 lg:block"
        >
          <div className="sticky top-[144px] rounded-xl border border-[var(--border-subtle)] bg-white p-5 shadow-[var(--shadow-xs)]">
            <div className="mb-4 flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[var(--brand-primary)]">
                <SlidersHorizontal className="h-4 w-4 text-[var(--brand-gold-deep)]" aria-hidden="true" />
                <span>Bộ lọc sản phẩm</span>
              </span>
              {activeFilterChips.length > 0 && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-xs font-semibold text-[var(--brand-sale)] hover:underline"
                >
                  Đặt lại
                </button>
              )}
            </div>
            {filterPanel}
          </div>
        </motion.aside>

        {/* Product Grid Area */}
        <div className="lg:col-span-9">
          {/* Sort & Mobile Filter Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-white px-4 py-3 shadow-[var(--shadow-xs)]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileFilterOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-page)] px-3.5 text-xs font-bold text-[var(--brand-primary)] lg:hidden"
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                <span>Lọc sản phẩm</span>
                {activeFilterChips.length > 0 && (
                  <span className="rounded-full bg-[var(--brand-primary)] px-1.5 py-0.5 text-[10px] text-white">
                    {activeFilterChips.length}
                  </span>
                )}
              </button>

              <p className="text-sm text-[var(--text-secondary)]">
                {loading ? (
                  "Đang tải sản phẩm…"
                ) : (
                  <>
                    Hiển thị{" "}
                    <strong className="text-[var(--brand-primary)]">
                      {data?.totalItems ?? 0}
                    </strong>{" "}
                    sản phẩm
                  </>
                )}
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <label
                htmlFor="catalog-sort"
                className="hidden text-xs font-semibold text-[var(--text-secondary)] sm:inline"
              >
                Sắp xếp:
              </label>
              <select
                id="catalog-sort"
                value={sort}
                onChange={(e) =>
                  updateUrl({
                    sort: e.target.value as "newest" | "price_asc" | "price_desc",
                  })
                }
                className="min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--brand-primary)]"
              >
                <option value="newest">Mới nhất</option>
                <option value="price_asc">Giá: Tăng dần</option>
                <option value="price_desc">Giá: Giảm dần</option>
              </select>

              <div
                className="hidden items-center rounded-lg border border-[var(--border-subtle)] p-0.5 xl:inline-flex"
                role="group"
                aria-label="Số cột hiển thị"
              >
                <button
                  type="button"
                  onClick={() => setCols(3)}
                  aria-pressed={cols === 3}
                  title="3 cột"
                  className={`rounded-md p-1.5 ${
                    cols === 3
                      ? "bg-[var(--brand-primary)] text-white"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  <Rows3 className="h-4 w-4 rotate-90" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setCols(4)}
                  aria-pressed={cols === 4}
                  title="4 cột"
                  className={`rounded-md p-1.5 ${
                    cols === 4
                      ? "bg-[var(--brand-primary)] text-white"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {/* Active Filter Chips (Motion popLayout) */}
          <AnimatePresence>
            {activeFilterChips.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="mt-3 flex flex-wrap items-center gap-2"
              >
                <AnimatePresence mode="popLayout">
                  {activeFilterChips.map((chip) => (
                    <motion.button
                      layout
                      initial={{ opacity: 0, scale: 0.88 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.85 }}
                      transition={{ duration: 0.2, ease: SHOWROOM_EASE }}
                      key={chip.key}
                      type="button"
                      onClick={chip.onClear}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white px-3 py-1 text-xs font-semibold text-[var(--brand-primary)] hover:border-[var(--brand-sale)] hover:text-[var(--brand-sale)]"
                    >
                      <span>{chip.label}</span>
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </motion.button>
                  ))}
                </AnimatePresence>
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-xs font-semibold text-[var(--brand-sale)] hover:underline"
                >
                  Xóa tất cả
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Grid States: Loading / Error / Empty / Products */}
          {loading ? (
            <div
              className={`mt-5 grid grid-cols-2 gap-3.5 sm:gap-5 ${
                cols === 4 ? "md:grid-cols-3 xl:grid-cols-4" : "md:grid-cols-3"
              }`}
              role="status"
              aria-label="Đang tải danh sách sản phẩm"
            >
              {Array.from({ length: 9 }).map((_, idx) => (
                <ProductCardSkeleton key={idx} />
              ))}
            </div>
          ) : error ? (
            <div className="mt-6 rounded-2xl border border-[var(--border-subtle)] bg-white p-10 text-center shadow-[var(--shadow-card)]">
              <p className="text-base font-bold text-[var(--brand-primary)]">
                Tạm thời chưa tải được danh mục sản phẩm
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">
                {error}
              </p>
              <button
                type="button"
                onClick={() => void loadProducts()}
                className="btn-cta mt-5"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Thử tải lại</span>
              </button>
            </div>
          ) : !data || data.items.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-[var(--border-subtle)] bg-white p-12 text-center shadow-[var(--shadow-card)]">
              <p className="text-lg font-bold text-[var(--brand-primary)]">
                Không tìm thấy sản phẩm phù hợp bộ lọc
              </p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Hãy thử bỏ bớt điều kiện kích thước hoặc khoảng giá để xem thêm mẫu khác.
              </p>
              {activeFilterChips.length > 0 && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="btn-cta mt-5"
                >
                  <span>Xem toàn bộ sản phẩm</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div
                className={`mt-5 grid grid-cols-2 gap-3.5 sm:gap-5 ${
                  cols === 4 ? "md:grid-cols-3 xl:grid-cols-4" : "md:grid-cols-3"
                }`}
              >
                {data.items.map((product, idx) => (
                  <motion.div
                    key={product.id}
                    initial={{ opacity: 0, y: 18, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{
                      duration: 0.4,
                      delay: Math.min(idx, 11) * 0.045,
                      ease: SHOWROOM_EASE,
                    }}
                  >
                    <ProductCard product={product} />
                  </motion.div>
                ))}
              </div>

              {/* Pagination */}
              {data.totalPages > 1 && (
                <nav
                  aria-label="Phân trang danh mục"
                  className="mt-8 flex items-center justify-center gap-2"
                >
                  <button
                    type="button"
                    disabled={page <= 0}
                    onClick={() =>
                      updateUrl({ page: page - 1 > 0 ? String(page - 1) : null }, false)
                    }
                    className="inline-flex h-10 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-3.5 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    <span>Trước</span>
                  </button>
                  <span className="px-3 text-xs font-semibold text-[var(--text-secondary)]">
                    Trang <strong className="text-[var(--brand-primary)]">{page + 1}</strong> /{" "}
                    {data.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page + 1 >= data.totalPages}
                    onClick={() => updateUrl({ page: String(page + 1) }, false)}
                    className="inline-flex h-10 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-3.5 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40"
                  >
                    <span>Sau</span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </nav>
              )}
            </>
          )}
        </div>
      </div>

      {/* 4. Edena-Style Editorial Material & Bedding Size Guide at Bottom */}
      <section className="mt-14 rounded-xl border border-[var(--border-subtle)] bg-white p-6 shadow-[var(--shadow-xs)] sm:p-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--brand-gold-deep)]">
          Cẩm nang chọn chăn ga gối nệm
        </p>
        <h2 className="font-editorial mt-1.5 text-xl font-semibold text-[var(--brand-primary)] sm:text-2xl">
          Cách chọn chất liệu &amp; kích thước chuẩn cho khí hậu Việt Nam
        </h2>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
            <h3 className="text-sm font-semibold text-[var(--brand-primary)]">
              1. Tencel (gỗ khuynh diệp tự nhiên)
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Bề mặt mát mịn như lụa, thấm hút ẩm nhanh và kháng khuẩn tự nhiên. Đặc biệt phù hợp phòng máy lạnh, làn da nhạy cảm và trẻ nhỏ.
            </p>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
            <h3 className="text-sm font-semibold text-[var(--brand-primary)]">
              2. Cotton Solid &amp; Cotton Satin
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Thoáng khí bốn mùa, bền màu khi giặt máy thường xuyên, đứng form phẳng phiu. Lựa chọn kinh tế và bền bỉ nhất cho gia đình Việt.
            </p>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
            <h3 className="text-sm font-semibold text-[var(--brand-primary)]">
              3. Chọn đúng kích thước ga bọc &amp; nệm
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Đo chính xác <strong>Rộng × Dài × Độ dày nệm</strong> (1m6×2m phổ biến nhất cho 2 người, 1m8×2m rộng rãi cho gia đình có bé nhỏ). Ga bọc nên dư chân 3–5cm so với độ dày nệm.
            </p>
          </div>
        </div>
      </section>
      </div>

      {/* Mobile Swipe-to-Dismiss Vaul Bottom Sheet Filter Drawer */}
      <Drawer.Root
        open={mobileFilterOpen}
        onOpenChange={setMobileFilterOpen}
      >
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-50 bg-[#0D1726]/55 backdrop-blur-[2px] lg:hidden" />
          <Drawer.Content
            className="fixed inset-x-0 bottom-0 z-50 flex max-h-[86dvh] flex-col rounded-t-2xl bg-white shadow-2xl outline-none lg:hidden"
          >
            <div className="mx-auto mt-2.5 h-1.5 w-11 shrink-0 rounded-full bg-[var(--border-strong)]" />
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3">
              <Drawer.Title className="text-base font-semibold text-[var(--brand-primary)]">
                Lọc sản phẩm
              </Drawer.Title>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                aria-label="Đóng bộ lọc"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">{filterPanel}</div>
            <div className="grid grid-cols-2 gap-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
              <button
                type="button"
                onClick={() => {
                  clearAllFilters();
                  setMobileFilterOpen(false);
                }}
                className="btn-line min-h-[42px] text-xs"
              >
                Đặt lại
              </button>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                className="btn-cta min-h-[42px] text-xs"
              >
                Xem kết quả
              </button>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </div>
  );
}
