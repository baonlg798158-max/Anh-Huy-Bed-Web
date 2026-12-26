"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, Plus, X } from "lucide-react";
import { getProductBySlug, quoteCart } from "@/lib/api-client";
import { addToCart } from "@/lib/cart";
import { formatVnd } from "@/lib/format";
import type { HomeLook } from "@/lib/store-info";
import type { PublicProductDetail, PublicVariant, Quote } from "@/lib/types";

interface ItemState {
  slug: string;
  x: number;
  y: number;
  product: PublicProductDetail | null;
  failed: boolean;
  variantId: number | null;
  included: boolean;
}

const variantLabel = (v: PublicVariant) =>
  [v.sizeLabel?.replace("x2m", " × 2m"), v.colorLabel].filter(Boolean).join(" · ") || v.sku;

const primaryImage = (p: PublicProductDetail, v: PublicVariant | undefined) =>
  v?.imageUrl ?? p.images.find((i) => i.primaryImage)?.imageUrl ?? p.images[0]?.imageUrl ?? null;

export function LookDialog({
  look,
  index,
  onClose,
}: {
  look: HomeLook;
  index: number;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const rowRefs = useRef<Array<HTMLLIElement | null>>([]);
  const [items, setItems] = useState<ItemState[]>(() =>
    look.items.map((i) => ({ slug: i.productSlug, x: i.x, y: i.y, product: null, failed: false, variantId: null, included: true }))
  );
  const [loading, setLoading] = useState(true);
  const [activePin, setActivePin] = useState<number | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);

  // Mở dạng modal thật (khóa focus, Esc để đóng)
  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (!d.open) d.showModal();
    const onCancel = () => onClose();
    d.addEventListener("close", onCancel);
    document.body.style.overflow = "hidden";
    return () => {
      d.removeEventListener("close", onCancel);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  // Lấy chi tiết từng sản phẩm (biến thể, giá, tồn kho) từ API
  useEffect(() => {
    let cancelled = false;
    Promise.allSettled(look.items.map((i) => getProductBySlug(i.productSlug))).then((res) => {
      if (cancelled) return;
      setItems((prev) =>
        prev.map((it, k) => {
          const r = res[k];
          if (r.status !== "fulfilled" || !r.value) return { ...it, failed: true, included: false };
          const p = r.value;
          const v = p.variants.find((x) => x.inStock && x.availableQuantity > 0) ?? null;
          return { ...it, product: p, variantId: v?.id ?? null, included: Boolean(v) };
        })
      );
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [look]);

  const lines = useMemo(
    () => items.filter((i) => i.included && i.variantId !== null).map((i) => ({ variantId: i.variantId as number, quantity: 1 })),
    [items]
  );
  const linesKey = JSON.stringify(lines);

  // Giá trọn bộ: luôn hỏi máy chủ (khuyến mãi combo do chủ shop cài sẽ tự áp)
  useEffect(() => {
    if (loading) return;
    if (lines.length === 0) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    setQuoting(true);
    setQuoteError(null);
    quoteCart({ lines })
      .then((q) => !cancelled && setQuote(q))
      .catch(() => !cancelled && (setQuote(null), setQuoteError("Chưa tính được giá trọn bộ, vui lòng thử lại.")))
      .finally(() => !cancelled && setQuoting(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linesKey, loading]);

  const update = (k: number, patch: Partial<ItemState>) =>
    setItems((prev) => prev.map((it, i) => (i === k ? { ...it, ...patch } : it)));

  const focusItem = (k: number) => {
    setActivePin(k);
    rowRefs.current[k]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const addOne = (it: ItemState): boolean => {
    const p = it.product;
    const v = p?.variants.find((x) => x.id === it.variantId);
    if (!p || !v) return false;
    addToCart({
      variantId: v.id,
      productSlug: p.slug,
      productName: p.name,
      sku: v.sku,
      sizeLabel: v.sizeLabel,
      colorLabel: v.colorLabel,
      imageUrl: primaryImage(p, v),
    });
    return true;
  };

  const addAll = () => {
    const count = items.filter((it) => it.included && addOne(it)).length;
    if (count > 0) setAdded(`Đã thêm ${count} món của phối cảnh vào giỏ.`);
  };

  const title = look.title || `Phối cảnh ${String(index + 1).padStart(2, "0")}`;
  const includedCount = lines.length;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="look-dialog-title"
      className="look-dialog m-0 h-[100dvh] max-h-none w-screen max-w-none overflow-hidden bg-[var(--bg-page)] p-0 text-[var(--text-primary)] md:m-auto md:h-[min(88vh,820px)] md:w-[min(1180px,94vw)] md:rounded-[28px] md:shadow-2xl"
      onClick={(e) => {
        if (e.target === dialogRef.current) dialogRef.current?.close();
      }}
    >
      <div className="flex h-full flex-col md:grid md:grid-cols-[minmax(0,1.25fr)_minmax(360px,1fr)]">
        {/* Ảnh + ghim */}
        <div className="relative flex h-[50dvh] shrink-0 items-center justify-center overflow-hidden bg-[var(--bg-mist-soft)] md:h-full">
          {/* Khung ôm sát ảnh theo đúng tỉ lệ gốc → ghim nằm đúng chỗ admin đặt */}
          <div className="relative max-h-full max-w-full">
            <img src={look.imageUrl} alt={title} className="block h-auto max-h-[50dvh] w-auto max-w-full md:max-h-[min(88vh,820px)]" />
            {items.map((it, k) => (
              <button
                key={k}
                type="button"
                onClick={() => focusItem(k)}
                aria-label={`Món ${k + 1}: ${it.product?.name ?? "đang tải"}`}
                style={{ left: `${it.x}%`, top: `${it.y}%`, animationDelay: `${150 + k * 90}ms` }}
                className={`look-pin absolute z-10 inline-flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold shadow-[0_8px_20px_-6px_rgba(0,0,0,0.5)] ring-4 transition-colors ${
                  activePin === k
                    ? "bg-[var(--brand-primary)] text-white ring-white/90"
                    : "bg-[var(--brand-cta)] text-[var(--brand-on-cta)] ring-white/70"
                }`}
              >
                {k + 1}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Đóng"
            className="absolute top-3 right-3 z-20 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-[var(--brand-primary)] shadow-lg md:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Bảng "Trong phối cảnh này" */}
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 pt-4 pb-3 md:px-6 md:pt-6">
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-[0.16em] text-[var(--brand-accent)] uppercase">Trong phối cảnh này</p>
              <h2 id="look-dialog-title" className="font-editorial mt-1 text-2xl leading-tight font-semibold text-[var(--brand-primary)]">
                {title}
              </h2>
              {look.subtitle && <p className="mt-1 text-sm text-[var(--text-secondary)]">{look.subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Đóng"
              className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-[var(--bg-surface-muted)] md:inline-flex"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <ul className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 py-4 md:px-6">
            {items.map((it, k) => {
              const p = it.product;
              const v = p?.variants.find((x) => x.id === it.variantId);
              const img = p ? primaryImage(p, v) : null;
              return (
                <li
                  key={k}
                  ref={(el) => {
                    rowRefs.current[k] = el;
                  }}
                  onMouseEnter={() => setActivePin(k)}
                  className={`flex gap-3 rounded-[var(--radius-md)] bg-white p-3 shadow-[var(--shadow-card)] ring-2 transition-colors ${
                    activePin === k ? "ring-[var(--brand-primary)]" : "ring-transparent"
                  } ${it.included ? "" : "opacity-60"}`}
                >
                  <span className="relative h-24 w-20 shrink-0 overflow-hidden rounded-[12px] bg-[var(--bg-mist-soft)]">
                    {img && <img src={img} alt="" className="h-full w-full object-cover" loading="lazy" />}
                    <span className="absolute top-1 left-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--brand-primary)] text-[11px] font-bold text-white">
                      {k + 1}
                    </span>
                  </span>

                  <div className="min-w-0 flex-1">
                    {!p && !it.failed && (
                      <div className="space-y-2 pt-1" aria-hidden="true">
                        <div className="h-4 w-3/4 animate-pulse rounded bg-[var(--bg-surface-muted)]" />
                        <div className="h-4 w-1/2 animate-pulse rounded bg-[var(--bg-surface-muted)]" />
                      </div>
                    )}
                    {it.failed && <p className="pt-1 text-sm text-[var(--text-secondary)]">Sản phẩm này hiện không còn bán.</p>}
                    {p && (
                      <>
                        <Link
                          href={`/san-pham/${encodeURIComponent(p.slug)}`}
                          className="line-clamp-2 text-sm font-semibold text-[var(--brand-primary)] hover:text-[var(--brand-accent)]"
                        >
                          {p.name}
                        </Link>
                        <p className="mt-0.5 text-sm font-bold text-[var(--brand-accent)]">{v ? formatVnd(v.priceVnd) : "Hết hàng"}</p>

                        <div className="mt-2 flex items-center gap-2">
                          {p.variants.length > 1 ? (
                            <>
                              <label htmlFor={`look-v-${k}`} className="sr-only">
                                Chọn phiên bản cho {p.name}
                              </label>
                              <select
                                id={`look-v-${k}`}
                                value={it.variantId ?? ""}
                                onChange={(e) => update(k, { variantId: Number(e.target.value), included: true })}
                                className="min-h-[44px] min-w-0 flex-1 rounded-[var(--radius-sm)] border-[1.5px] border-[var(--border-subtle)] bg-white px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--brand-primary)]"
                              >
                                {it.variantId === null && <option value="">Chọn kích thước</option>}
                                {p.variants.map((x) => (
                                  <option key={x.id} value={x.id} disabled={!x.inStock || x.availableQuantity <= 0}>
                                    {variantLabel(x)}
                                    {!x.inStock || x.availableQuantity <= 0 ? " (hết hàng)" : ""}
                                  </option>
                                ))}
                              </select>
                            </>
                          ) : (
                            <span className="flex-1 truncate text-xs text-[var(--text-secondary)]">{v ? variantLabel(v) : ""}</span>
                          )}
                          <button
                            type="button"
                            disabled={!v}
                            onClick={() => addOne(it) && setAdded(`Đã thêm "${p.name}" vào giỏ.`)}
                            aria-label={`Thêm riêng ${p.name} vào giỏ`}
                            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[var(--brand-primary)] text-[var(--brand-primary)] hover:bg-[var(--brand-primary)] hover:text-white disabled:opacity-40"
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>

                        <label className="mt-1.5 inline-flex min-h-[32px] cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                          <input
                            type="checkbox"
                            checked={it.included}
                            disabled={!v}
                            onChange={(e) => update(k, { included: e.target.checked })}
                            className="h-4 w-4 accent-[var(--brand-primary)]"
                          />
                          Tính vào trọn bộ
                        </label>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Giá trọn bộ */}
          <div className="border-t border-[var(--border-subtle)] bg-white px-5 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] md:px-6 md:pb-5">
            {added && (
              <p role="status" className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] bg-[var(--bg-sprout-soft)] px-3 py-2 text-sm text-[var(--brand-sage)]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {added}
                </span>
                <Link href="/gio-hang" className="font-semibold underline">
                  Xem giỏ hàng
                </Link>
              </p>
            )}
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  Trọn bộ {includedCount} món {quote && quote.discountVnd > 0 && <span className="text-[var(--brand-sage)]">· tiết kiệm {formatVnd(quote.discountVnd)}</span>}
                </p>
                <p className="text-2xl font-bold text-[var(--brand-accent)]" aria-live="polite">
                  {loading || quoting ? (
                    <Loader2 className="h-5 w-5 animate-spin" aria-label="Đang tính giá" />
                  ) : quote ? (
                    formatVnd(quote.subtotalVnd - quote.discountVnd)
                  ) : (
                    "—"
                  )}
                </p>
                {quoteError && <p className="text-xs text-[#991B1B]">{quoteError}</p>}
              </div>
              <button
                type="button"
                onClick={addAll}
                disabled={loading || includedCount === 0}
                className="btn-cta min-h-[44px] md:min-h-[52px] shrink-0 px-5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Thêm cả bộ vào giỏ
              </button>
            </div>
            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">Chưa gồm phí giao hàng.</p>
          </div>
        </div>
      </div>
    </dialog>
  );
}
