"use client";

import { TicketPercent } from "lucide-react";
import { useVouchers, voucherHeadline } from "@/lib/vouchers";

export function SavedVoucherChips({
  current,
  onPick,
}: {
  current: string;
  onPick: (code: string) => void;
}) {
  const { savedList, ready } = useVouchers();
  if (!ready || savedList.length === 0) return null;

  return (
    <div className="mt-4">
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--brand-gold-deep)]">
        <TicketPercent className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Chọn nhanh voucher đã lưu</span>
      </p>
      <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1">
        {savedList.map((v) => {
          const on = current === v.code.toUpperCase();
          return (
            <button
              key={v.id}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(v.code.toUpperCase())}
              title={v.name}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition ${
                on
                  ? "border-[var(--brand-primary)] bg-[var(--brand-primary)] font-bold text-white"
                  : "border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
              }`}
            >
              <span className="font-semibold">{voucherHeadline(v)}</span>
              <code className="opacity-85">({v.code})</code>
            </button>
          );
        })}
      </div>
    </div>
  );
}
