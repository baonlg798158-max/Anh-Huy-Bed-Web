"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Tag, X } from "lucide-react";
import { formatVnd } from "@/lib/format";

export type CouponStatus = "idle" | "checking" | "applied" | "invalid";

interface Props {
  status: CouponStatus;
  code: string;
  promoName?: string | null;
  priceBefore: number | null;
  priceAfter: number | null;
  onApply: (code: string) => void;
  onRemove: () => void;
}

export function CouponTicket({
  status,
  code,
  promoName,
  priceBefore,
  priceAfter,
  onApply,
  onRemove,
}: Props) {
  const [input, setInput] = useState(code);

  useEffect(() => {
    setInput(code);
  }, [code]);

  const applied = status === "applied";
  const discount =
    applied && priceBefore != null && priceAfter != null
      ? Math.max(0, priceBefore - priceAfter)
      : 0;

  const handleAction = () => {
    if (status === "checking") return;
    if (applied) {
      onRemove();
      setInput("");
      return;
    }
    const clean = input.trim().toUpperCase();
    if (!clean) return;
    onApply(clean);
  };

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--brand-gold-deep)]">
        <Tag className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Mã ưu đãi &amp; Voucher</span>
      </div>

      {applied ? (
        <div className="mt-2.5 flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[#88B899] bg-[var(--bg-sprout-soft)] px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--brand-sage)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{code}</span>
            </div>
            <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
              {promoName || "Đã áp dụng ưu đãi"}{" "}
              {discount > 0 ? `(−${formatVnd(discount)})` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={handleAction}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-white px-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" /> Bỏ mã
          </button>
        </div>
      ) : (
        <div className="mt-2.5 flex gap-2">
          <input
            type="text"
            aria-label="Nhập mã giảm giá"
            placeholder="Nhập mã giảm giá (VD: ANHHUY10)"
            autoComplete="off"
            spellCheck={false}
            maxLength={32}
            value={input}
            onChange={(e) =>
              setInput(e.target.value.toUpperCase().replace(/\s/g, ""))
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAction();
              }
            }}
            className="min-h-[44px] min-w-0 flex-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-white px-3.5 text-sm font-medium uppercase tracking-wide text-[var(--text-primary)] placeholder:normal-case placeholder:tracking-normal placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--brand-primary)]"
          />
          <button
            type="button"
            onClick={handleAction}
            disabled={status === "checking" || !input.trim()}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white transition hover:bg-[var(--brand-primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {status === "checking" ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : null}
            <span>Áp dụng</span>
          </button>
        </div>
      )}

      {status === "invalid" && code && (
        <p className="mt-2 text-xs font-medium text-[#991B1B]" role="status">
          Mã <strong>{code}</strong> chưa đủ điều kiện hoặc không áp dụng cho giỏ hàng này.
        </p>
      )}
    </div>
  );
}
