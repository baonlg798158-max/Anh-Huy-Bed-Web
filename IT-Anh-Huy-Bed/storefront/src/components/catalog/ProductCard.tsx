"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { BedDouble, Eye, ShoppingBag } from "lucide-react";
import { resolveMediaUrl } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import { openQuickView, SHOWROOM_EASE } from "@/components/ui/MotionPrimitives";
import type { PublicProductSummary } from "@/lib/types";

interface ProductCardProps {
  product: PublicProductSummary;
  priority?: boolean;
}

function formatSizeChip(raw: string): string {
  return raw.replace(/x/gi, "×");
}

export function ProductCard({ product }: ProductCardProps) {
  const imgSrc = resolveMediaUrl(product.primaryImageUrl);
  const href = `/san-pham/${encodeURIComponent(product.slug)}`;
  const hasRange =
    product.maxPriceVnd > product.minPriceVnd && product.minPriceVnd > 0;
  const sizes = Array.isArray(product.availableSizes)
    ? product.availableSizes
    : [];

  return (
    <motion.article
      whileHover={{ y: -4 }}
      transition={{ duration: 0.28, ease: SHOWROOM_EASE }}
      className="edena-card group relative flex h-full flex-col overflow-hidden"
    >
      {/* Image Frame (4:5 Clean Retail Aspect Ratio + Sheen) */}
      <div className="card-sheen relative aspect-[4/4.3] w-full overflow-hidden bg-[var(--bg-page)]">
        <Link
          href={href}
          aria-label={product.name}
          className="block h-full w-full"
        >
          {imgSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imgSrc}
              alt={product.name}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#F4EFE6] to-[#EAE1D2] p-6 text-center text-[var(--text-secondary)]">
              <BedDouble
                className="h-9 w-9 text-[var(--brand-gold-deep)] opacity-70"
                aria-hidden="true"
              />
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {product.categoryName || "Ánh Huy Bed"}
              </span>
            </div>
          )}
        </Link>

        {/* Top-left Status Badges */}
        <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          {!product.inStock ? (
            <span className="rounded-md bg-[#162438]/90 px-2 py-0.5 text-[11px] font-semibold text-white">
              Tạm hết hàng
            </span>
          ) : sizes.length >= 3 ? (
            <span className="rounded-md bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-[var(--brand-primary)] shadow-xs">
              {sizes.length} kích thước
            </span>
          ) : null}
        </div>

        {/* Desktop Hover Quick-View / Select Size Bar (Edena Proloop action) */}
        <div className="inset-x-2.5 bottom-2.5 hidden translate-y-2 opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 sm:absolute sm:flex">
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={() => openQuickView(product.slug)}
            className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--brand-primary)] px-3 text-xs font-semibold text-white shadow-md transition hover:bg-[var(--brand-primary-hover)]"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-[var(--brand-gold-light)]" aria-hidden="true" />
            <span>Chọn nhanh size &amp; thêm giỏ</span>
          </motion.button>
        </div>

        {/* Mobile Quick-View Icon Button */}
        <button
          type="button"
          onClick={() => openQuickView(product.slug)}
          aria-label={`Xem nhanh ${product.name}`}
          className="absolute bottom-2 right-2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/92 text-[var(--brand-primary)] shadow-sm sm:hidden"
        >
          <Eye className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Product Body */}
      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-gold-deep)]">
          <span className="truncate">{product.categoryName || "Bộ sưu tập"}</span>
          {product.brand && (
            <span className="shrink-0 text-[var(--text-muted)]">{product.brand}</span>
          )}
        </div>

        <h3 className="mt-1 line-clamp-2 min-h-[2.6rem] text-sm font-semibold leading-snug text-[var(--text-primary)] sm:text-[15px]">
          <Link
            href={href}
            className="transition-colors hover:text-[var(--brand-gold-deep)]"
          >
            {product.name}
          </Link>
        </h3>

        {/* Available Size Pills */}
        {sizes.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {sizes.slice(0, 3).map((sz) => (
              <span
                key={sz}
                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
              >
                {formatSizeChip(sz)}
              </span>
            ))}
            {sizes.length > 3 && (
              <span className="rounded bg-[var(--bg-surface-muted)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                +{sizes.length - 3}
              </span>
            )}
          </div>
        )}

        {/* Price Row */}
        <div className="mt-auto pt-3">
          {product.minPriceVnd > 0 ? (
            <div className="flex flex-wrap items-baseline gap-1.5">
              {hasRange && (
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Từ
                </span>
              )}
              <span className="text-base font-bold text-[var(--brand-primary)] sm:text-lg">
                {formatVnd(product.minPriceVnd)}
              </span>
              {hasRange && (
                <span className="text-xs text-[var(--text-muted)]">
                  – {formatVnd(product.maxPriceVnd)}
                </span>
              )}
            </div>
          ) : (
            <span className="text-sm font-semibold text-[var(--brand-gold-deep)]">
              Liên hệ báo giá
            </span>
          )}
        </div>
      </div>
    </motion.article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-white p-3">
      <div className="skeleton-shimmer aspect-[4/4.3] w-full rounded-[var(--radius-sm)]" />
      <div className="mt-3 space-y-2">
        <div className="skeleton-shimmer h-3 w-1/3 rounded" />
        <div className="skeleton-shimmer h-4 w-full rounded" />
        <div className="skeleton-shimmer h-4 w-2/3 rounded" />
        <div className="skeleton-shimmer mt-3 h-5 w-1/2 rounded" />
      </div>
    </div>
  );
}
