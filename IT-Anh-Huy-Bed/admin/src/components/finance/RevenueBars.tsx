"use client";

import { useState } from "react";
import { formatVnd } from "@/lib/format";
import type { DayRow } from "@/lib/finance-api";

/** Revenue per day: one series, one hue, thin rounded bars on a shared baseline, tooltip on hover/focus. */
export default function RevenueBars({ rows, from, to }: { rows: DayRow[]; from: string; to: string }) {
  const [hover, setHover] = useState<number | null>(null);
  // Fill every day in the range so gaps read as zero, not as missing days.
  const days: DayRow[] = [];
  const byDay = new Map(rows.map((r) => [r.day, r]));
  for (let d = new Date(`${from}T00:00:00`); d <= new Date(`${to}T00:00:00`) && days.length < 400; d.setDate(d.getDate() + 1)) {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    days.push(byDay.get(key) ?? { day: key, orders: 0, revenueVnd: 0, profitVnd: 0 });
  }
  const max = Math.max(1, ...days.map((d) => d.revenueVnd));
  const ticks = [0, 0.5, 1].map((f) => Math.round(max * f));
  const label = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
  const every = Math.max(1, Math.ceil(days.length / 10));
  const h = hover === null ? null : days[hover];

  return (
    <figure className="relative">
      <div className="flex gap-2">
        <div className="flex h-48 flex-col justify-between py-0 text-right text-[11px] tabular-nums text-[var(--text-secondary)]" aria-hidden="true">
          {[...ticks].reverse().map((t) => <span key={t}>{t >= 1_000_000 ? `${Math.round(t / 100_000) / 10}tr` : formatVnd(t)}</span>)}
        </div>
        <div className="relative flex-1">
          <div className="absolute inset-0 flex flex-col justify-between" aria-hidden="true">
            {ticks.map((t) => <div key={t} className="border-t border-dashed border-[var(--border-subtle)]" />)}
          </div>
          <div className="relative flex h-48 items-end gap-[2px]" role="list" aria-label="Doanh thu theo ngày">
            {days.map((d, i) => (
              <div key={d.day} role="listitem" tabIndex={0} aria-label={`${label(d.day)}: ${formatVnd(d.revenueVnd)}, ${d.orders} đơn`}
                className="flex h-full flex-1 cursor-default items-end outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]"
                onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}>
                <div className={`w-full rounded-t-[4px] ${hover === i ? "bg-[var(--brand-primary-hover,var(--brand-primary))]" : "bg-[var(--brand-primary)]"}`}
                  style={{ height: d.revenueVnd > 0 ? `${Math.max(2, (d.revenueVnd / max) * 100)}%` : "0%", maxWidth: 28, margin: "0 auto" }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex gap-[2px] text-[10px] text-[var(--text-secondary)]" aria-hidden="true">
            {days.map((d, i) => <span key={d.day} className="flex-1 text-center">{i % every === 0 ? label(d.day) : ""}</span>)}
          </div>
          {h && hover !== null && (
            <div className={`pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded border border-[var(--border-subtle)] bg-white px-3 py-2 text-xs shadow-md ${
                (hover + 0.5) / days.length > 0.75 ? "-translate-x-full" : (hover + 0.5) / days.length < 0.25 ? "" : "-translate-x-1/2"}`}
              style={{ left: `${((hover + 0.5) / days.length) * 100}%` }}>
              <div className="font-semibold">{label(h.day)}</div>
              <div>Doanh thu: <span className="tabular-nums">{formatVnd(h.revenueVnd)}</span></div>
              <div>Lãi gộp: <span className="tabular-nums">{formatVnd(h.profitVnd)}</span></div>
              <div>{h.orders} đơn hoàn thành</div>
            </div>
          )}
        </div>
      </div>
    </figure>
  );
}
