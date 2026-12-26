"use client";

import { useState } from "react";
import { Check, Loader2, TicketPercent } from "lucide-react";
import {
  saveVoucher,
  unsaveVoucher,
  voucherConditions,
  voucherHeadline,
  type Voucher,
} from "@/lib/vouchers";

interface Props {
  v: Voucher;
  saved: boolean;
  compact?: boolean;
  action?: { label: string; onClick: () => void; active?: boolean };
}

export function VoucherCard({ v, saved, compact, action }: Props) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const conds = voucherConditions(v);

  async function toggle() {
    setBusy(true);
    setErr(null);
    try {
      if (saved) await unsaveVoucher(v.id);
      else await saveVoucher(v.id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Chưa lưu được, thử lại nhé");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={`flex overflow-hidden rounded-xl border transition ${
        saved
          ? "border-[var(--brand-gold)] bg-[#FFFDF8] shadow-xs"
          : "border-[var(--border-subtle)] bg-white hover:border-[var(--border-strong)]"
      }`}
    >
      {/* Left Perforated Stub */}
      <div className="flex w-28 shrink-0 flex-col items-center justify-center border-r border-dashed border-[var(--border-strong)] bg-[var(--bg-night)] px-2.5 py-3 text-center text-white">
        <TicketPercent
          className="h-4 w-4 text-[var(--brand-gold-light)]"
          aria-hidden="true"
        />
        <b className="mt-1 text-xs font-bold leading-tight text-[var(--brand-gold-light)]">
          {voucherHeadline(v)}
        </b>
      </div>

      {/* Right Details */}
      <div className={`flex min-w-0 flex-1 flex-col justify-between ${compact ? "p-2.5" : "p-3"}`}>
        <div>
          <p
            className="truncate text-sm font-bold text-[var(--brand-primary)]"
            title={v.name}
          >
            {v.name}
          </p>
          {conds.length > 0 && (
            <p className="mt-0.5 line-clamp-1 text-xs text-[var(--text-secondary)]">
              {conds.join(" · ")}
            </p>
          )}
        </div>

        <div className="mt-2 flex items-center justify-between gap-2">
          <code className="rounded bg-[var(--bg-page)] px-2 py-0.5 text-xs font-bold tracking-wider text-[var(--brand-gold-deep)]">
            {v.code}
          </code>

          {action ? (
            <button
              type="button"
              onClick={action.onClick}
              className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-3 text-xs font-semibold transition ${
                action.active
                  ? "bg-[var(--brand-sage)] text-white"
                  : "bg-[var(--brand-primary)] text-white hover:bg-[var(--brand-primary-hover)]"
              }`}
            >
              {action.active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{action.label}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void toggle()}
              disabled={busy}
              aria-pressed={saved}
              aria-label={saved ? `Bỏ lưu voucher ${v.code}` : `Lưu voucher ${v.code}`}
              className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-3 text-xs font-semibold transition ${
                saved
                  ? "border border-[var(--brand-gold)] bg-[var(--bg-dawn-soft)] text-[var(--brand-primary)]"
                  : "bg-[var(--brand-primary)] text-white hover:bg-[var(--brand-primary-hover)]"
              }`}
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : saved ? (
                <Check className="h-3.5 w-3.5 text-[var(--brand-sage)]" aria-hidden="true" />
              ) : null}
              <span>{saved ? "Đã lưu" : "Lưu mã"}</span>
            </button>
          )}
        </div>

        {err && (
          <p role="alert" className="mt-1 text-[11px] font-medium text-[#991B1B]">
            {err}
          </p>
        )}
      </div>
    </div>
  );
}
