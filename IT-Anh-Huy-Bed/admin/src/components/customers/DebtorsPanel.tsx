"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Wallet } from "lucide-react";
import { formatVnd } from "@/lib/format";
import { dashboardApi, type Debtor } from "@/lib/dashboard-api";

/** Customers who still owe money on completed orders. Hidden when nobody owes anything. */
export default function DebtorsPanel() {
  const [rows, setRows] = useState<Debtor[]>([]);
  useEffect(() => { dashboardApi.debtors().then(setRows).catch(() => setRows([])); }, []);
  if (rows.length === 0) return null;
  const total = rows.reduce((s, r) => s + r.debtVnd, 0);
  return (
    <section id="cong-no" className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
        <h2 className="flex items-center gap-2 text-base font-semibold"><Wallet className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" /> Công nợ khách hàng</h2>
        <span className="text-sm font-semibold tabular-nums text-red-700">{formatVnd(total)}</span>
      </div>
      <ul className="mt-2 divide-y divide-[var(--border-subtle)]">
        {rows.slice(0, 8).map((r) => (
          <li key={r.customerId} className="flex items-center justify-between py-2 text-xs">
            <div>
              <Link href={`/customers/${r.customerId}`} className="font-medium text-[var(--brand-primary)] hover:underline">{r.fullName}</Link>
              <div className="text-[11px] text-[var(--text-secondary)]">{r.phone} · {r.orders} đơn</div>
            </div>
            <span className="font-semibold tabular-nums">{formatVnd(r.debtVnd)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
