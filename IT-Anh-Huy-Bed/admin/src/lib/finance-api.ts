// Sổ quỹ + báo cáo.
import { adminFetch } from "./admin-api";

const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export interface CashEntry {
  source: "MANUAL" | "ORDER_PAYMENT" | "REFUND" | "SUPPLIER_PAYMENT";
  id: number;
  code: string;
  direction: "IN" | "OUT";
  fund: "CASH" | "BANK";
  amountVnd: number;
  category: string;
  counterparty: string | null;
  note: string | null;
  occurredAt: string;
  link: string | null;
  cancellable: boolean;
}
export interface FundTotals { opening: number; in: number; out: number; closing: number }
export interface Ledger { from: string; to: string; cash: FundTotals; bank: FundTotals; all: FundTotals; entries: CashEntry[] }

export interface ReportOverview {
  ordersPlaced: number;
  ordersCompleted: number;
  ordersCancelled: number;
  grossSalesVnd: number;
  refundsVnd: number;
  netRevenueVnd: number;
  cogsVnd: number;
  grossProfitVnd: number;
  avgOrderVnd: number;
  stockValueVnd: number;
  newCustomers: number;
}
export interface DayRow { day: string; orders: number; revenueVnd: number; profitVnd: number }
export interface ChannelRow { channel: string; orders: number; revenueVnd: number; profitVnd: number }
export interface ProductRow { variantId: number | null; sku: string; name: string; quantity: number; revenueVnd: number; costVnd: number; profitVnd: number }
export interface Report { from: string; to: string; overview: ReportOverview; byDay: DayRow[]; byChannel: ChannelRow[]; topProducts: ProductRow[] }

export const financeApi = {
  ledger: (from: string, to: string, fund?: string) =>
    adminFetch<Ledger>(`/admin/cashbook?from=${from}&to=${to}${fund ? `&fund=${fund}` : ""}`),
  categories: () => adminFetch<{ IN: string[]; OUT: string[] }>("/admin/cashbook/categories"),
  createEntry: (b: { direction: "IN" | "OUT"; fund: "CASH" | "BANK"; amountVnd: number; category: string; counterparty?: string; note?: string; occurredOn?: string }) =>
    adminFetch<CashEntry>("/admin/cashbook", json("POST", b)),
  cancelEntry: (id: number) => adminFetch<string>(`/admin/cashbook/${id}/cancel`, json("POST")),
  report: (from: string, to: string) => adminFetch<Report>(`/admin/reports/summary?from=${from}&to=${to}`),
};

/** Local date as YYYY-MM-DD (Vietnam time on the shop's machines). */
export function isoDay(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const RANGE_PRESETS: { key: string; label: string; range: () => [string, string] }[] = [
  { key: "today", label: "Hôm nay", range: () => { const t = new Date(); return [isoDay(t), isoDay(t)]; } },
  { key: "7d", label: "7 ngày", range: () => { const t = new Date(); const f = new Date(); f.setDate(t.getDate() - 6); return [isoDay(f), isoDay(t)]; } },
  { key: "month", label: "Tháng này", range: () => { const t = new Date(); return [isoDay(new Date(t.getFullYear(), t.getMonth(), 1)), isoDay(t)]; } },
  { key: "lastMonth", label: "Tháng trước", range: () => { const t = new Date(); return [isoDay(new Date(t.getFullYear(), t.getMonth() - 1, 1)), isoDay(new Date(t.getFullYear(), t.getMonth(), 0))]; } },
  { key: "year", label: "Năm nay", range: () => { const t = new Date(); return [isoDay(new Date(t.getFullYear(), 0, 1)), isoDay(t)]; } },
];

/** Excel-friendly CSV (UTF-8 BOM so Vietnamese shows correctly when opened in Excel). */
export function downloadCsv(filename: string, header: string[], rows: (string | number | null)[][]) {
  const esc = (v: string | number | null) => {
    let s = v === null ? "" : String(v);
    // Neutralize CSV Formula Injection (CWE-1236) when opened in Excel/Sheets
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) {
      s = `'${s}`;
    }
    return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const text = "﻿" + [header, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
