"use client";

import { useEffect, useState } from "react";
import { ChevronDown, TicketPercent, X } from "lucide-react";
import {
  getPendingCoupon,
  PENDING_COUPON_EVENT,
  setPendingCoupon,
  useVouchers,
  voucherFitsProduct,
  voucherIsProductSpecific,
} from "@/lib/vouchers";
import { VoucherCard } from "./VoucherCard";

export function ProductVoucherPicker({
  product,
}: {
  product: { id: number; categoryId: number; variantIds: number[] };
}) {
  const { vouchers, saved, ready } = useVouchers();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setChosen(getPendingCoupon());
    sync();
    window.addEventListener(PENDING_COUPON_EVENT, sync);
    return () => window.removeEventListener(PENDING_COUPON_EVENT, sync);
  }, []);

  if (!ready) return null;
  const fits = vouchers.filter((v) => voucherFitsProduct(v, product));
  const mine = fits.filter((v) => saved.includes(v.id));
  const others = fits.filter((v) => !saved.includes(v.id));
  if (fits.length === 0) return null;

  const order = (a: (typeof fits)[number], b: (typeof fits)[number]) =>
    Number(voucherIsProductSpecific(b)) - Number(voucherIsProductSpecific(a));
  mine.sort(order);
  others.sort(order);

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((x) => !x)}
        className="flex min-h-[46px] w-full items-center gap-2.5 px-4 py-2 text-sm font-semibold text-[var(--brand-primary)]"
      >
        <TicketPercent
          className="h-4 w-4 shrink-0 text-[var(--brand-gold-deep)]"
          aria-hidden="true"
        />
        <span className="flex-1 text-left">
          {chosen ? (
            <>
              Đang chọn mã{" "}
              <b className="rounded bg-[var(--bg-dawn-soft)] px-1.5 py-0.5 font-mono text-xs text-[var(--brand-primary)]">
                {chosen}
              </b>
            </>
          ) : mine.length > 0 ? (
            <>Voucher đã lưu · {mine.length} mã dùng được cho mẫu này</>
          ) : (
            <>Có {others.length} mã giảm giá áp dụng được</>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="space-y-3 border-t border-[var(--border-subtle)] bg-white p-4">
          {chosen && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-sprout-soft)] px-3 py-2 text-xs font-medium text-[var(--brand-sage)]"
            >
              <span>
                Mã <b className="font-mono">{chosen}</b> sẽ tự áp ở bước giỏ hàng.
              </span>
              <button
                type="button"
                onClick={() => setPendingCoupon(null)}
                aria-label="Bỏ chọn mã"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {mine.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Voucher bạn đã lưu
              </p>
              {mine.map((v) => (
                <VoucherCard
                  key={v.id}
                  v={v}
                  saved
                  compact
                  action={{
                    label: chosen === v.code ? "Đang chọn" : "Dùng mã",
                    active: chosen === v.code,
                    onClick: () =>
                      setPendingCoupon(chosen === v.code ? null : v.code),
                  }}
                />
              ))}
            </div>
          )}

          {others.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Lưu thêm voucher
              </p>
              {others.map((v) => (
                <VoucherCard key={v.id} v={v} saved={false} compact />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
