"use client";

import { inputCls } from "@/components/ui/kit";
import { RANGE_PRESETS } from "@/lib/finance-api";
import { DatePicker } from "@/components/ux/DatePicker";

/** Date range filter: quick presets plus from/to inputs, kept in one row above the content. */
export default function RangePicker({ from, to, onChange }: { from: string; to: string; onChange: (from: string, to: string) => void }) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex flex-wrap gap-1">
        {RANGE_PRESETS.map((p) => {
          const [f, t] = p.range();
          const active = f === from && t === to;
          return (
            <button key={p.key} type="button" aria-pressed={active} onClick={() => onChange(f, t)}
              className={`rounded px-3 py-1.5 text-sm ${active ? "bg-[var(--brand-primary)] text-white" : "bg-white text-[var(--text-secondary)] ring-1 ring-[var(--border-subtle)] hover:text-[var(--text-primary)]"}`}>
              {p.label}
            </button>
          );
        })}
      </div>
      <label className="text-xs">
        <span className="sr-only">Từ ngày</span>
        <DatePicker className={`${inputCls} w-40`} aria-label="Từ ngày" value={from} max={to} onChange={(v) => v && onChange(v, to)} />
      </label>
      <span className="pb-2 text-sm text-[var(--text-secondary)]">đến</span>
      <label className="text-xs">
        <span className="sr-only">Đến ngày</span>
        <DatePicker className={`${inputCls} w-40`} aria-label="Đến ngày" alignEnd value={to} min={from} onChange={(v) => v && onChange(from, v)} />
      </label>
    </div>
  );
}
