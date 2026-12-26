"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { SHOWROOM_EASE } from "@/components/ui/MotionPrimitives";
import {
  ArrowUpRight,
  BedDouble,
  Check,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  X,
} from "lucide-react";
import { getProductBySlug, resolveMediaUrl } from "@/lib/api-client";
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
import { QUICK_VIEW_EVENT } from "@/components/ui/MotionPrimitives";
import type { PublicProductDetail } from "@/lib/types";

export function QuickViewModal() {
  const [slug, setSlug] = useState<string | null>(null);
  const [product, setProduct] = useState<PublicProductDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<Selection>({ size: null, color: null, spec: null });
  const [qty, setQty] = useState(1);

  useEffect(() => {
    const onOpen = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      if (typeof detail === "string" && detail) {
        setSlug(detail);
      }
    };
    window.addEventListener(QUICK_VIEW_EVENT, onOpen);
    return () => window.removeEventListener(QUICK_VIEW_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!slug) {
      setProduct(null);
      setError(null);
      return;
    }
    let alive = true;
    setLoading(true);
    setError(null);
    setQty(1);
    getProductBySlug(slug)
      .then((p) => {
        if (!alive) return;
        setProduct(p);
        const def = p.variants.find((v) => v.inStock) ?? p.variants[0] ?? null;
        setSel(selectionOf(def));
      })
      .catch(() => {
        if (alive) setError("Không tải được thông tin sản phẩm.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!slug) return;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSlug(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [slug]);

  const activeVariant = useMemo(() => {
    if (!product || product.variants.length === 0) return null;
    return exactVariant(product.variants, sel) ?? product.variants[0];
  }, [product, sel]);

  const imgSrc = product
    ? resolveMediaUrl(variantImage(product, activeVariant))
    : null;
  const compareAt = activeVariant?.compareAtVnd ?? null;
  const price = activeVariant?.priceVnd ?? 0;
  const savePct =
    compareAt && compareAt > price && price > 0
      ? Math.round(((compareAt - price) / compareAt) * 100)
      : 0;

  const pickDim = (key: DimKey, value: string) => {
    if (!product) return;
    const best = bestVariantFor(product.variants, sel, key, value);
    if (best) setSel(selectionOf(best));
  };

  const handleAdd = () => {
    if (!product || !activeVariant || !activeVariant.inStock) return;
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
      { openDrawer: true }
    );
    setSlug(null);
  };

  return (
    <AnimatePresence>
      {slug && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Xem nhanh sản phẩm"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 bg-[#0D1726]/60 backdrop-blur-[3px]"
            onClick={() => setSlug(null)}
            aria-hidden="true"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ duration: 0.28, ease: SHOWROOM_EASE }}
            className="relative z-10 max-h-[90dvh] w-full max-w-3xl overflow-y-auto rounded-t-2xl border border-[var(--border-subtle)] bg-white shadow-2xl sm:rounded-xl"
          >
        <button
          type="button"
          onClick={() => setSlug(null)}
          aria-label="Đóng xem nhanh"
          className="absolute right-3.5 top-3.5 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[var(--text-secondary)] shadow-sm hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        {loading ? (
          <div className="flex min-h-[340px] items-center justify-center gap-2 text-sm text-[var(--text-secondary)]">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            <span>Đang tải thông tin sản phẩm…</span>
          </div>
        ) : error || !product ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-[#991B1B]">
              {error ?? "Không tìm thấy sản phẩm."}
            </p>
          </div>
        ) : (
          <div className="grid gap-6 p-5 sm:p-6 md:grid-cols-12">
            {/* Image */}
            <div className="md:col-span-5">
              <div className="relative aspect-square overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                {imgSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imgSrc}
                    alt={product.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                    <BedDouble className="h-10 w-10" aria-hidden="true" />
                  </div>
                )}
                {savePct > 0 && (
                  <span className="absolute left-3 top-3 rounded-md bg-[var(--brand-sale)] px-2 py-0.5 text-xs font-bold text-white">
                    −{savePct}%
                  </span>
                )}
              </div>
            </div>

            {/* Variant selector & CTA */}
            <div className="flex flex-col md:col-span-7">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-gold-deep)]">
                {product.categoryName}
              </p>
              <h2 className="mt-1 text-xl font-bold text-[var(--brand-primary)]">
                {product.name}
              </h2>

              <div className="mt-2.5 flex flex-wrap items-baseline gap-2.5">
                <span className="text-2xl font-bold text-[var(--brand-primary)]">
                  {price > 0 ? formatVnd(price) : "Liên hệ"}
                </span>
                {compareAt && compareAt > price && (
                  <span className="text-sm text-[var(--text-muted)] line-through">
                    {formatVnd(compareAt)}
                  </span>
                )}
                {activeVariant && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      activeVariant.inStock
                        ? "bg-[var(--bg-sprout-soft)] text-[var(--brand-sage)]"
                        : "bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {activeVariant.inStock ? "Còn hàng" : "Tạm hết"}
                  </span>
                )}
              </div>

              {measureText(activeVariant) && (
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Kích thước chuẩn: {measureText(activeVariant)}
                </p>
              )}

              {/* Variant Dimensions */}
              <div className="mt-4 space-y-3.5">
                {DIM_KEYS.map((key) => {
                  const values = dimValues(product.variants, key);
                  if (values.length === 0) return null;
                  return (
                    <div key={key}>
                      <p className="text-xs font-semibold text-[var(--text-secondary)]">
                        {DIM_TITLES[key]}:{" "}
                        <strong className="text-[var(--text-primary)]">
                          {sel[key] ?? "—"}
                        </strong>
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-2">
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
                              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
                                active
                                  ? "border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white"
                                  : inStock
                                    ? "border-[var(--border-subtle)] bg-white text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                                    : "border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-muted)] line-through"
                              }`}
                            >
                              {key === "color" && candidate?.colorHex && (
                                <span
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 rounded-full border border-black/15"
                                  style={{ backgroundColor: candidate.colorHex }}
                                />
                              )}
                              <span>{val}</span>
                              {active && <Check className="h-3 w-3" aria-hidden="true" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Quantity & Add to Cart */}
              <div className="mt-6 flex flex-wrap items-center gap-3 pt-2">
                <div className="inline-flex h-12 items-center rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-page)]">
                  <button
                    type="button"
                    aria-label="Giảm số lượng"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="inline-flex h-11 w-10 items-center justify-center text-[var(--text-primary)]"
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <span className="w-8 text-center text-sm font-bold">{qty}</span>
                  <button
                    type="button"
                    aria-label="Tăng số lượng"
                    onClick={() => setQty((q) => Math.min(99, q + 1))}
                    className="inline-flex h-11 w-10 items-center justify-center text-[var(--text-primary)]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!activeVariant || !activeVariant.inStock || price <= 0}
                  onClick={handleAdd}
                  className="btn-cta flex-1 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {activeVariant?.inStock ? "Thêm vào giỏ hàng" : "Tạm hết hàng"}
                  </span>
                </button>
              </div>

              <Link
                href={`/san-pham/${encodeURIComponent(product.slug)}`}
                onClick={() => setSlug(null)}
                className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-gold-deep)] hover:text-[var(--brand-primary)]"
              >
                <span>Xem đầy đủ thông số &amp; ưu đãi voucher</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
