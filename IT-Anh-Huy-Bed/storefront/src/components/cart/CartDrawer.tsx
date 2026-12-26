"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  BedDouble,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { quoteCart, resolveMediaUrl } from "@/lib/api-client";
import {
  OPEN_CART_DRAWER_EVENT,
  removeFromCart,
  setCartQuantity,
  useCart,
} from "@/lib/cart";
import { formatVnd } from "@/lib/format";
import { SHOWROOM_EASE } from "@/components/ui/MotionPrimitives";
import type { Quote } from "@/lib/types";

const FREE_SHIP_TARGET_VND = 1_500_000;

export function CartDrawer() {
  const { items, count, ready } = useCart();
  const [open, setOpen] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_CART_DRAWER_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_CART_DRAWER_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const linesKey = useMemo(
    () =>
      JSON.stringify(
        items.map((i) => ({ variantId: i.variantId, quantity: i.quantity }))
      ),
    [items]
  );

  useEffect(() => {
    if (!open || !ready || items.length === 0) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      quoteCart({
        lines: items.map((i) => ({
          variantId: i.variantId,
          quantity: i.quantity,
        })),
      })
        .then((q) => {
          if (!cancelled) setQuote(q);
        })
        .catch(() => {
          if (!cancelled) setQuote(null);
        });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ready, linesKey]);

  const fallbackSubtotal = items.reduce(
    (sum, it) => sum + (it.unitPriceVnd ?? 0) * it.quantity,
    0
  );
  const subtotal = quote?.subtotalVnd ?? fallbackSubtotal;
  const shipPct = Math.min(100, Math.round((subtotal / FREE_SHIP_TARGET_VND) * 100));
  const remainFreeShip = Math.max(0, FREE_SHIP_TARGET_VND - subtotal);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Giỏ hàng nhanh"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24 }}
            className="fixed inset-0 bg-[#0D1726]/55 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />

          {/* Drawer Panel */}
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.36, ease: SHOWROOM_EASE }}
            className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[var(--brand-primary)]">
                  Giỏ hàng của bạn
                </h2>
                <span className="rounded-full bg-[var(--bg-dawn-soft)] px-2 py-0.5 text-xs font-bold text-[var(--brand-gold-deep)]">
                  {count}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Đóng giỏ hàng"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Free shipping progress bar */}
            {items.length > 0 && subtotal > 0 && (
              <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-page)] px-5 py-3">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                  <Truck className="h-4 w-4 shrink-0 text-[var(--brand-gold-deep)]" aria-hidden="true" />
                  {remainFreeShip === 0 ? (
                    <span>
                      Đơn hàng đủ điều kiện{" "}
                      <strong className="text-[var(--brand-sage)]">
                        ưu đãi giao lắp tận nơi
                      </strong>
                      !
                    </span>
                  ) : (
                    <span>
                      Mua thêm <strong>{formatVnd(remainFreeShip)}</strong> để nhận ưu đãi miễn phí vận chuyển.
                    </span>
                  )}
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                  <motion.div
                    initial={false}
                    animate={{ width: `${shipPct}%` }}
                    transition={{ type: "spring", stiffness: 180, damping: 26 }}
                    className="h-full rounded-full bg-[var(--brand-gold)]"
                  />
                </div>
              </div>
            )}

            {/* Body */}
            {items.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-[var(--bg-dawn-soft)] text-[var(--brand-gold-deep)]">
                  <ShoppingBag className="h-6 w-6" aria-hidden="true" />
                </span>
                <p className="mt-4 text-base font-semibold text-[var(--brand-primary)]">
                  Giỏ hàng đang trống
                </p>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Khám phá bộ sưu tập chăn ga Tencel, Cotton và nệm nâng đỡ chuẩn giấc ngủ.
                </p>
                <Link
                  href="/san-pham"
                  onClick={() => setOpen(false)}
                  className="btn-cta mt-6"
                >
                  <span>Khám phá bộ sưu tập</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            ) : (
              <>
                <ul className="flex-1 divide-y divide-[var(--border-subtle)] overflow-y-auto px-5">
                  <AnimatePresence initial={false} mode="popLayout">
                    {items.map((item) => {
                      const ql = quote?.lines.find((l) => l.variantId === item.variantId);
                      const lineTotal =
                        ql?.lineTotalVnd ??
                        (item.unitPriceVnd ? item.unitPriceVnd * item.quantity : null);
                      const imgSrc = resolveMediaUrl(item.imageUrl);
                      return (
                        <motion.li
                          layout
                          initial={{ opacity: 0, x: 18 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 24, height: 0 }}
                          transition={{ duration: 0.25, ease: SHOWROOM_EASE }}
                          key={item.variantId}
                          className="flex gap-3.5 py-4"
                        >
                          <Link
                            href={`/san-pham/${encodeURIComponent(item.productSlug)}`}
                            onClick={() => setOpen(false)}
                            className="h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)]"
                          >
                            {imgSrc ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={imgSrc}
                                alt={item.productName}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                                <BedDouble className="h-6 w-6" aria-hidden="true" />
                              </span>
                            )}
                          </Link>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <Link
                                href={`/san-pham/${encodeURIComponent(item.productSlug)}`}
                                onClick={() => setOpen(false)}
                                className="line-clamp-2 text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--brand-gold-deep)]"
                              >
                                {item.productName}
                              </Link>
                              <button
                                type="button"
                                onClick={() => removeFromCart(item.variantId)}
                                aria-label={`Xóa ${item.productName}`}
                                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[#FDF2EF] hover:text-[#991B1B]"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>

                            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                              {[item.sizeLabel, item.colorLabel].filter(Boolean).join(" · ") ||
                                item.sku}
                            </p>

                            <div className="mt-2.5 flex items-center justify-between gap-2">
                              <div className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                                <button
                                  type="button"
                                  aria-label="Giảm số lượng"
                                  onClick={() =>
                                    setCartQuantity(item.variantId, item.quantity - 1)
                                  }
                                  className="inline-flex h-8 w-8 items-center justify-center text-[var(--text-primary)] hover:bg-white"
                                >
                                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <span className="w-7 text-center text-xs font-bold">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  aria-label="Tăng số lượng"
                                  onClick={() =>
                                    setCartQuantity(item.variantId, item.quantity + 1)
                                  }
                                  className="inline-flex h-8 w-8 items-center justify-center text-[var(--text-primary)] hover:bg-white"
                                >
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>

                              <span className="text-sm font-bold text-[var(--brand-primary)]">
                                {lineTotal !== null ? formatVnd(lineTotal) : "—"}
                              </span>
                            </div>
                          </div>
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>

                {/* Footer */}
                <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-page)] p-5">
                  {quote && quote.discountVnd > 0 && (
                    <div className="mb-1.5 flex items-center justify-between text-xs text-[var(--brand-sage)]">
                      <span>Khuyến mãi tự động</span>
                      <span className="font-semibold">−{formatVnd(quote.discountVnd)}</span>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-semibold text-[var(--text-secondary)]">
                      Tạm tính ({count} sản phẩm)
                    </span>
                    <span className="text-xl font-bold text-[var(--brand-primary)]">
                      {subtotal > 0 ? formatVnd(quote?.totalVnd ?? subtotal) : "Tính khi đặt"}
                    </span>
                  </div>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[var(--brand-sage)]" aria-hidden="true" />
                    <span>Áp mã voucher &amp; chọn thanh toán QR / MoMo / COD ở bước tiếp theo</span>
                  </p>

                  <div className="mt-4 grid grid-cols-1 gap-2.5">
                    <Link
                      href="/gio-hang"
                      onClick={() => setOpen(false)}
                      className="btn-cta w-full"
                    >
                      <span>Tiến hành đặt hàng</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="btn-line min-h-[42px] w-full text-sm"
                    >
                      Tiếp tục xem sản phẩm
                    </button>
                  </div>
                </div>
              </>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
