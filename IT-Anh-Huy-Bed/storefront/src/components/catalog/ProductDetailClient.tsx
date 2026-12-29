"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import useEmblaCarousel from "embla-carousel-react";
import {
  AlertCircle,
  ArrowLeft,
  BedDouble,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  MessageCircle,
  Minus,
  PackageX,
  Phone,
  Plus,
  RefreshCw,
  Ruler,
  ShieldCheck,
  ShoppingBag,
  Truck,
  ZoomIn,
  X,
} from "lucide-react";
import { SHOWROOM_EASE } from "@/components/ui/MotionPrimitives";
import {
  ApiError,
  getProductBySlug,
  getProducts,
  resolveMediaUrl,
} from "@/lib/api-client";
import { addToCart } from "@/lib/cart";
import { formatVnd } from "@/lib/format";
import {
  DIM_KEYS,
  DIM_TITLES,
  type DimKey,
  type Selection,
  bestVariantFor,
  dimValues,
  exactVariant,
  measureText,
  selectionOf,
  variantImage,
} from "@/lib/variant-config";
import { ProductVoucherPicker } from "@/components/vouchers/ProductVoucherPicker";
import { ProductCard } from "@/components/catalog/ProductCard";
import { OPEN_CHAT_EVENT } from "@/components/layout/ChatPanel";
import type {
  PublicProductDetail,
  PublicProductSummary,
  PublicVariant,
} from "@/lib/types";

interface ProductDetailClientProps {
  phone?: string;
  slug: string;
  initialProduct: PublicProductDetail | null;
  initialError?: string | null;
  initialNotFound?: boolean;
}

interface GalleryItem {
  key: string;
  url: string;
  alt: string;
  variantId: number | null;
}

export function ProductDetailClient({
  slug,
  initialProduct,
  initialError = null,
  initialNotFound = false,
  phone = "",
}: ProductDetailClientProps) {
  const router = useRouter();
  const digits = phone.replace(/[^0-9]/g, "");

  const [product, setProduct] = useState<PublicProductDetail | null>(
    initialProduct
  );
  const [loading, setLoading] = useState(
    !initialProduct && !initialError && !initialNotFound
  );
  const [error, setError] = useState<string | null>(initialError);
  const [notFound, setNotFound] = useState(initialNotFound);

  const [sel, setSel] = useState<Selection>({
    size: null,
    color: null,
    spec: null,
  });
  const [qty, setQty] = useState(1);
  const [activeImageUrl, setActiveImageUrl] = useState<string | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [tab, setTab] = useState<"desc" | "specs" | "care">("desc");
  const [related, setRelated] = useState<PublicProductSummary[]>([]);
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true });

  const loadProduct = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const detail = await getProductBySlug(slug);
      setProduct(detail);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
      } else if (err instanceof ApiError) {
        setError(err.detail);
      } else {
        setError("Không thể tải chi tiết sản phẩm. Vui lòng thử lại.");
      }
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    if (!initialProduct && !initialError && !initialNotFound) {
      void loadProduct();
    }
  }, [initialProduct, initialError, initialNotFound, loadProduct]);

  useEffect(() => {
    if (!product || product.variants.length === 0) return;
    const def =
      product.variants.find((v) => v.inStock) ?? product.variants[0];
    setSel(selectionOf(def));
  }, [product]);

  useEffect(() => {
    if (!product?.categorySlug) return;
    let alive = true;
    getProducts({
      category: product.categorySlug,
      sort: "newest",
      page: 0,
      sizePage: 5,
    })
      .then((res) => {
        if (!alive) return;
        setRelated(res.items.filter((p) => p.id !== product.id).slice(0, 4));
      })
      .catch(() => {
        // Optional related row
      });
    return () => {
      alive = false;
    };
  }, [product?.categorySlug, product?.id]);

  const activeVariant: PublicVariant | null = useMemo(() => {
    if (!product || product.variants.length === 0) return null;
    return exactVariant(product.variants, sel) ?? product.variants[0];
  }, [product, sel]);

  const gallery: GalleryItem[] = useMemo(() => {
    if (!product) return [];
    const items: GalleryItem[] = [];
    const seen = new Set<string>();

    const sorted = [...(product.images ?? [])].sort((a, b) => {
      if (a.primaryImage && !b.primaryImage) return -1;
      if (!a.primaryImage && b.primaryImage) return 1;
      return a.sortOrder - b.sortOrder;
    });

    for (const img of sorted) {
      const resolved = resolveMediaUrl(img.imageUrl);
      if (resolved && !seen.has(resolved)) {
        seen.add(resolved);
        items.push({
          key: `img-${img.id}`,
          url: resolved,
          alt: img.altText || product.name,
          variantId: img.variantId,
        });
      }
    }

    for (const v of product.variants) {
      const resolved = resolveMediaUrl(v.imageUrl);
      if (resolved && !seen.has(resolved)) {
        seen.add(resolved);
        items.push({
          key: `var-${v.id}`,
          url: resolved,
          alt: `${product.name} ${v.sizeLabel ?? ""} ${v.colorLabel ?? ""}`.trim(),
          variantId: v.id,
        });
      }
    }
    return items;
  }, [product]);

  // Auto-sync gallery image when user chooses a variant that has its own image
  useEffect(() => {
    if (!product || !activeVariant) return;
    const varUrl = resolveMediaUrl(activeVariant.imageUrl);
    if (varUrl) {
      setActiveImageUrl(varUrl);
      return;
    }
    const linked = gallery.find((g) => g.variantId === activeVariant.id);
    if (linked) {
      setActiveImageUrl(linked.url);
    }
  }, [product, activeVariant, gallery]);

  const displayImage =
    activeImageUrl ??
    (product ? resolveMediaUrl(variantImage(product, activeVariant)) : null) ??
    gallery[0]?.url ??
    null;

  if (loading) {
    return (
      <div className="mx-auto max-w-[var(--container-max)] px-4 py-10 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="skeleton-shimmer aspect-square rounded-2xl lg:col-span-6" />
          <div className="space-y-4 lg:col-span-6">
            <div className="skeleton-shimmer h-4 w-32 rounded" />
            <div className="skeleton-shimmer h-10 w-4/5 rounded" />
            <div className="skeleton-shimmer h-8 w-44 rounded" />
            <div className="skeleton-shimmer h-28 w-full rounded-xl" />
            <div className="skeleton-shimmer h-14 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-8 shadow-[var(--shadow-xs)] sm:p-10">
          <PackageX
            className="mx-auto h-11 w-11 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <h1 className="font-editorial mt-4 text-2xl font-semibold text-[var(--brand-primary)]">
            Không tìm thấy sản phẩm
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Sản phẩm này có thể đã ngừng kinh doanh hoặc đổi đường dẫn mới.
          </p>
          <Link href="/san-pham" className="btn-cta mt-6">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Quay lại bộ sưu tập</span>
          </Link>
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-8 shadow-[var(--shadow-xs)] sm:p-10">
          <AlertCircle
            className="mx-auto h-11 w-11 text-[#991B1B]"
            aria-hidden="true"
          />
          <h1 className="font-editorial mt-4 text-2xl font-semibold text-[var(--brand-primary)]">
            Chưa tải được chi tiết sản phẩm
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">{error}</p>
          <button
            type="button"
            onClick={() => void loadProduct()}
            className="btn-cta mt-6"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Thử lại</span>
          </button>
        </div>
      </div>
    );
  }

  const price = activeVariant?.priceVnd ?? 0;
  const compareAt = activeVariant?.compareAtVnd ?? null;
  const saveVnd = compareAt && compareAt > price ? compareAt - price : 0;
  const savePct =
    compareAt && compareAt > price && price > 0
      ? Math.round((saveVnd / compareAt) * 100)
      : 0;
  const canBuy = Boolean(activeVariant && activeVariant.inStock && price > 0);

  const pickDim = (key: DimKey, val: string) => {
    const best = bestVariantFor(product.variants, sel, key, val);
    if (best) setSel(selectionOf(best));
  };

  const handleAddToCart = (buyNow = false) => {
    if (!activeVariant || !canBuy) return;
    addToCart(
      {
        variantId: activeVariant.id,
        productSlug: product.slug,
        productName: product.name,
        sku: activeVariant.sku,
        sizeLabel: activeVariant.sizeLabel,
        colorLabel: activeVariant.colorLabel,
        imageUrl: variantImage(product, activeVariant),
        unitPriceVnd: activeVariant.priceVnd,
      },
      qty,
      { openDrawer: !buyNow }
    );
    if (buyNow) {
      router.push("/gio-hang");
    }
  };

  const specEntries = product.specs ? Object.entries(product.specs) : [];
  const layers = Array.isArray(product.layers) ? product.layers : [];

  return (
    <div className="mx-auto max-w-[var(--container-max)] px-4 pb-24 pt-6 sm:px-6 md:pb-12 md:pt-8 lg:px-10 2xl:px-14">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="text-xs text-[var(--text-secondary)]">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/" className="hover:text-[var(--brand-primary)]">
              Trang chủ
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href="/san-pham" className="hover:text-[var(--brand-primary)]">
              Bộ sưu tập
            </Link>
          </li>
          {product.categorySlug && (
            <>
              <li aria-hidden="true">/</li>
              <li>
                <Link
                  href={`/san-pham?category=${encodeURIComponent(product.categorySlug)}`}
                  className="hover:text-[var(--brand-primary)]"
                >
                  {product.categoryName}
                </Link>
              </li>
            </>
          )}
          <li aria-hidden="true">/</li>
          <li className="truncate font-semibold text-[var(--brand-primary)]">
            {product.name}
          </li>
        </ol>
      </nav>

      {/* Main 2-Column Edena Product Template */}
      <div className="mt-5 grid gap-8 lg:grid-cols-12 lg:gap-10">
        {/* Left: Sticky Embla Swipeable Gallery (Center Curtain Reveal) */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, clipPath: "inset(0% 10% 0% 10%)" }}
          animate={{ opacity: 1, scale: 1, clipPath: "inset(0% 0% 0% 0%)" }}
          transition={{ duration: 0.62, ease: SHOWROOM_EASE }}
          className="lg:col-span-6"
        >
          <div className="sticky top-[144px]">
            <div className="group relative aspect-square overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-white shadow-[var(--shadow-card)]">
              {gallery.length > 1 ? (
                <>
                  <div ref={emblaRef} className="h-full w-full overflow-hidden">
                    <div className="flex h-full">
                      {gallery.map((item) => (
                        <div
                          key={item.key}
                          className="relative min-w-0 flex-[0_0_100%]"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.url}
                            alt={item.alt}
                            onClick={() => {
                              setActiveImageUrl(item.url);
                              setZoomOpen(true);
                            }}
                            className="h-full w-full cursor-zoom-in object-cover"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Ảnh trước"
                    onClick={() => {
                      emblaApi?.scrollPrev();
                      const idx = emblaApi?.selectedScrollSnap() ?? 0;
                      if (gallery[idx]) setActiveImageUrl(gallery[idx].url);
                    }}
                    className="absolute left-3 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[var(--brand-primary)] opacity-0 shadow-sm backdrop-blur-xs transition group-hover:opacity-100 hover:bg-white"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Ảnh tiếp theo"
                    onClick={() => {
                      emblaApi?.scrollNext();
                      const idx = emblaApi?.selectedScrollSnap() ?? 0;
                      if (gallery[idx]) setActiveImageUrl(gallery[idx].url);
                    }}
                    className="absolute right-3 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[var(--brand-primary)] opacity-0 shadow-sm backdrop-blur-xs transition group-hover:opacity-100 hover:bg-white"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomOpen(true)}
                    aria-label="Phóng to ảnh sản phẩm"
                    className="absolute bottom-3.5 right-3.5 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-[var(--brand-primary)] shadow-sm backdrop-blur-xs hover:bg-white"
                  >
                    <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Phóng to</span>
                  </button>
                </>
              ) : displayImage ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={displayImage}
                    alt={product.name}
                    onClick={() => setZoomOpen(true)}
                    className="h-full w-full cursor-zoom-in object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <button
                    type="button"
                    onClick={() => setZoomOpen(true)}
                    aria-label="Phóng to ảnh sản phẩm"
                    className="absolute bottom-3.5 right-3.5 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-[var(--brand-primary)] shadow-sm backdrop-blur-xs hover:bg-white"
                  >
                    <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Phóng to</span>
                  </button>
                </>
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[var(--bg-page)] text-[var(--text-muted)]">
                  <BedDouble className="h-14 w-14" aria-hidden="true" />
                  <span className="text-sm">{product.name}</span>
                </div>
              )}

              {savePct > 0 && (
                <span className="absolute left-3.5 top-3.5 rounded-lg bg-[var(--brand-sale)] px-2.5 py-1 text-xs font-bold text-white shadow-sm">
                  −{savePct}%
                </span>
              )}
            </div>

            {/* Thumbnail Strip */}
            {gallery.length > 1 && (
              <div className="no-scrollbar mt-3 flex gap-2.5 overflow-x-auto pb-1">
                {gallery.map((item, idx) => {
                  const isAct = item.url === displayImage;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setActiveImageUrl(item.url);
                        emblaApi?.scrollTo(idx);
                      }}
                      aria-label={`Xem ảnh ${item.alt}`}
                      className={`h-18 w-18 shrink-0 overflow-hidden rounded-lg border-2 bg-white transition ${
                        isAct
                          ? "border-[var(--brand-primary)] ring-2 ring-[var(--brand-primary)]/15"
                          : "border-[var(--border-subtle)] opacity-75 hover:opacity-100"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.url}
                        alt={item.alt}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </motion.div>

        {/* Right: Product Info, Variant Configurator, Vouchers & Buy Box (Slide in from right) */}
        <motion.div
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.54, delay: 0.14, ease: SHOWROOM_EASE }}
          className="lg:col-span-6"
        >
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--brand-gold-deep)]">
            <span>{product.brand || "Ánh Huy Bed"}</span>
            {activeVariant?.sku && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[var(--text-muted)]">
                  SKU: {activeVariant.sku}
                </span>
              </>
            )}
          </div>

          <h1 className="font-editorial mt-1.5 text-2xl font-semibold leading-snug text-[var(--brand-primary)] sm:text-[28px]">
            {product.name}
          </h1>

          {product.summary && (
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              {product.summary}
            </p>
          )}

          {/* Price Box */}
          <div className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-white p-4 shadow-[var(--shadow-xs)]">
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="text-2xl font-bold text-[var(--brand-primary)] sm:text-[28px]">
                {price > 0 ? formatVnd(price) : "Liên hệ báo giá"}
              </span>
              {compareAt && compareAt > price && (
                <>
                  <span className="text-base text-[var(--text-muted)] line-through">
                    {formatVnd(compareAt)}
                  </span>
                  <span className="rounded-md bg-[var(--bg-sale-soft)] px-2 py-0.5 text-xs font-bold text-[var(--brand-sale)]">
                    Tiết kiệm {formatVnd(saveVnd)}
                  </span>
                </>
              )}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
              {activeVariant?.inStock ? (
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--brand-sage)]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    Còn hàng sẵn ({activeVariant.availableQuantity} sản phẩm)
                  </span>
                </span>
              ) : (
                <span className="font-semibold text-[#991B1B]">
                  Biến thể này tạm hết — vui lòng chọn kích thước/màu khác hoặc nhắn shop đặt trước
                </span>
              )}
              {measureText(activeVariant) && (
                <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                  <Ruler className="h-3.5 w-3.5 text-[var(--brand-gold-deep)]" aria-hidden="true" />
                  <span>{measureText(activeVariant)}</span>
                </span>
              )}
            </div>
          </div>

          {/* Applicable Vouchers right on PDP */}
          <div className="mt-4">
            <ProductVoucherPicker
              product={{
                id: product.id,
                categoryId: product.categoryId,
                variantIds: product.variants.map((v) => v.id),
              }}
            />
          </div>

          {/* Variant Selector Dimensions */}
          <div className="mt-5 space-y-4">
            {DIM_KEYS.map((key) => {
              const values = dimValues(product.variants, key);
              if (values.length === 0) return null;
              return (
                <div key={key}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {DIM_TITLES[key]}:{" "}
                      <span className="text-[var(--brand-gold-deep)]">
                        {sel[key] ?? "Chọn"}
                      </span>
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {values.map((val) => {
                      const active = sel[key] === val;
                      const candidate = bestVariantFor(
                        product.variants,
                        sel,
                        key,
                        val
                      );
                      const inStock = Boolean(candidate?.inStock);
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => pickDim(key, val)}
                          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold transition ${
                            active
                              ? "border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white shadow-xs"
                              : inStock
                                ? "border-[var(--border-subtle)] bg-white text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                                : "border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-muted)] line-through"
                          }`}
                        >
                          {key === "color" && candidate?.colorHex && (
                            <span
                              aria-hidden="true"
                              className="h-4 w-4 rounded-full border border-black/15"
                              style={{ backgroundColor: candidate.colorHex }}
                            />
                          )}
                          <span>{val}</span>
                          {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Quantity + Primary Actions */}
          <div className="mt-6 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex h-12 items-center rounded-xl border border-[var(--border-strong)] bg-white">
                <button
                  type="button"
                  aria-label="Giảm số lượng"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="inline-flex h-11 w-11 items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-page)]"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="w-10 text-center text-sm font-bold">{qty}</span>
                <button
                  type="button"
                  aria-label="Tăng số lượng"
                  onClick={() => setQty((q) => Math.min(99, q + 1))}
                  className="inline-flex h-11 w-11 items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-page)]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                disabled={!canBuy}
                onClick={() => handleAddToCart(false)}
                className="btn-cta min-h-[48px] flex-1 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ShoppingBag className="h-4 w-4 text-[var(--brand-gold-light)]" aria-hidden="true" />
                <span>{canBuy ? "Thêm vào giỏ hàng" : "Tạm hết hàng"}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {canBuy && (
                <button
                  type="button"
                  onClick={() => handleAddToCart(true)}
                  className="btn-cta-warm min-h-[46px] w-full"
                >
                  <span>Mua ngay &amp; thanh toán</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(new Event(OPEN_CHAT_EVENT))
                }
                className="btn-line min-h-[46px] w-full"
              >
                <MessageCircle className="h-4 w-4 text-[var(--brand-gold-deep)]" aria-hidden="true" />
                <span>Chat tư vấn chọn size</span>
              </button>
            </div>

            {digits && (
              <p className="text-center text-xs text-[var(--text-secondary)]">
                Hoặc gọi nhanh hotline{" "}
                <a
                  href={`tel:${digits}`}
                  className="inline-flex items-center gap-1 font-bold text-[var(--brand-primary)] hover:underline"
                >
                  <Phone className="h-3 w-3" aria-hidden="true" />
                  {phone}
                </a>{" "}
                để giữ mẫu tại cửa hàng.
              </p>
            )}
          </div>

          {/* 3 Service Guarantees */}
          <div className="mt-6 grid grid-cols-1 gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 text-xs sm:grid-cols-3">
            <div className="flex items-start gap-2">
              <Truck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-gold-deep)]" aria-hidden="true" />
              <span>Giao tận phòng, đồng kiểm trước khi thanh toán</span>
            </div>
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-gold-deep)]" aria-hidden="true" />
              <span>Kích hoạt bảo hành điện tử theo số điện thoại</span>
            </div>
            <div className="flex items-start gap-2">
              <Layers className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-gold-deep)]" aria-hidden="true" />
              <span>Chuẩn kích thước giường Việt 1m2 – 2m2</span>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Product Details Tabs (Motion layoutId sliding pill) */}
      <section className="mt-12 rounded-xl border border-[var(--border-subtle)] bg-white p-5 shadow-[var(--shadow-xs)] sm:p-8">
        <div
          role="tablist"
          aria-label="Thông tin chi tiết sản phẩm"
          className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3"
        >
          {(
            [
              { id: "desc", label: "Mô tả chi tiết" },
              { id: "specs", label: "Thông số & Cấu tạo" },
              { id: "care", label: "Bảo hành & Hướng dẫn giặt" },
            ] as const
          ).map((t) => {
            const on = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setTab(t.id)}
                className={`relative min-h-[40px] rounded-lg px-4 text-sm font-semibold transition-colors ${
                  on
                    ? "text-white"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)]"
                }`}
              >
                {on && (
                  <motion.span
                    layoutId="pdp-tab-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-[var(--brand-primary)]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-6 text-sm leading-relaxed text-[var(--text-primary)]">
          {tab === "desc" && (
            <div className="max-w-3xl space-y-3 whitespace-pre-line">
              {product.description ||
                product.summary ||
                `Sản phẩm ${product.name} chính hãng tại Ánh Huy Bed, được tuyển chọn kỹ về độ thoáng khí, an toàn làn da và độ bền form qua nhiều lần vệ sinh.`}
            </div>
          )}

          {tab === "specs" && (
            <div className="space-y-6">
              {specEntries.length > 0 ? (
                <dl className="grid gap-3 sm:grid-cols-2">
                  {specEntries.map(([k, v]) => (
                    <div
                      key={k}
                      className="flex justify-between gap-4 rounded-xl bg-[var(--bg-page)] px-4 py-3"
                    >
                      <dt className="font-semibold text-[var(--text-secondary)]">
                        {k}
                      </dt>
                      <dd className="text-right font-semibold text-[var(--text-primary)]">
                        {String(v ?? "—")}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-[var(--text-secondary)]">
                  Kích thước đang chọn:{" "}
                  <strong>{measureText(activeVariant) || activeVariant?.sizeLabel || "Tiêu chuẩn"}</strong>
                  {activeVariant?.materialLabel
                    ? ` · Chất liệu: ${activeVariant.materialLabel}`
                    : ""}
                  .
                </p>
              )}

              {layers.length > 0 && (
                <div>
                  <h3 className="text-base font-bold text-[var(--brand-primary)]">
                    Cấu tạo các lớp nâng đỡ
                  </h3>
                  <ol className="mt-3 grid gap-3 sm:grid-cols-2">
                    {layers.map((layer, idx) => (
                      <li
                        key={idx}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4"
                      >
                        <p className="text-xs font-bold uppercase text-[var(--brand-gold-deep)]">
                          Lớp {idx + 1}
                        </p>
                        <p className="mt-0.5 font-semibold text-[var(--brand-primary)]">
                          {String(layer.name ?? layer.title ?? `Tầng cấu trúc ${idx + 1}`)}
                        </p>
                        {Boolean(layer.description ?? layer.desc) && (
                          <p className="mt-1 text-xs text-[var(--text-secondary)]">
                            {String(layer.description ?? layer.desc)}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}

          {tab === "care" && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl bg-[var(--bg-page)] p-4">
                <h3 className="font-bold text-[var(--brand-primary)]">
                  Hướng dẫn giặt &amp; bảo quản chăn ga gối
                </h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs text-[var(--text-secondary)]">
                  <li>Giặt nước mát dưới 30°C ở chế độ nhẹ (nên dùng túi giặt với vải Tencel/Lụa).</li>
                  <li>Không dùng thuốc tẩy mạnh; phơi nơi thoáng gió, tránh nắng gắt trực tiếp.</li>
                  <li>Với nệm: đặt trên bề mặt phẳng, xoay đầu nệm định kỳ 3–6 tháng/lần để đều lực nâng đỡ.</li>
                </ul>
              </div>
              <div className="rounded-xl bg-[var(--bg-page)] p-4">
                <h3 className="font-bold text-[var(--brand-primary)]">
                  Bảo hành điện tử Ánh Huy Bed
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Mọi đơn hàng hoàn tất đều được hệ thống tự động cấp phiếu bảo hành điện tử gắn với số điện thoại mua hàng. Bạn có thể kiểm tra bất cứ lúc nào tại trang{" "}
                  <Link
                    href="/tra-cuu-bao-hanh"
                    className="font-semibold text-[var(--brand-primary)] underline"
                  >
                    Tra cứu bảo hành
                  </Link>
                  .
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="mt-12">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--brand-gold-deep)]">
                Gợi ý đồng bộ
              </p>
              <h2 className="font-editorial mt-1 text-xl font-semibold text-[var(--brand-primary)] sm:text-2xl">
                Sản phẩm cùng bộ sưu tập
              </h2>
            </div>
            <Link
              href={`/san-pham?category=${encodeURIComponent(product.categorySlug)}`}
              className="text-xs font-semibold text-[var(--brand-gold-deep)] hover:text-[var(--brand-primary)]"
            >
              Xem tất cả →
            </Link>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-4">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Mobile Sticky Bottom Add-to-Cart Bar (Edena mobile-sticky-cart) */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-white/95 px-4 py-2.5 shadow-[0_-8px_24px_-12px_rgba(13,23,38,0.18)] backdrop-blur-md md:hidden">
        <div className="min-w-0">
          <p className="truncate text-xs text-[var(--text-secondary)]">
            {activeVariant?.sizeLabel || product.name}
          </p>
          <p className="text-base font-bold text-[var(--brand-primary)]">
            {price > 0 ? formatVnd(price) : "Liên hệ"}
          </p>
        </div>
        <button
          type="button"
          disabled={!canBuy}
          onClick={() => handleAddToCart(false)}
          className="btn-cta min-h-[42px] shrink-0 px-4 text-xs disabled:opacity-50"
        >
          <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{canBuy ? "Thêm vào giỏ" : "Tạm hết"}</span>
        </button>
      </div>

      {/* Fullscreen Image Lightbox (AnimatePresence) */}
      <AnimatePresence>
        {zoomOpen && displayImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Ảnh phóng to"
            onClick={() => setZoomOpen(false)}
          >
            <button
              type="button"
              onClick={() => setZoomOpen(false)}
              aria-label="Đóng ảnh phóng to"
              className="absolute right-4 top-4 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="h-6 w-6" aria-hidden="true" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <motion.img
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.28, ease: SHOWROOM_EASE }}
              src={displayImage}
              alt={product.name}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90dvh] max-w-[94vw] rounded-xl object-contain"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
