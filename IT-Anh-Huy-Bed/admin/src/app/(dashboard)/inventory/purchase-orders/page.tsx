"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import StockTabs from "@/components/stock/StockTabs";
import { Card, Loading, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";
import { formatDateTime, formatVnd } from "@/lib/format";
import { PURCHASE_STATUS_LABELS, SUPPLIER_PAY_LABELS, stockApi, type PurchaseSummary } from "@/lib/stock-api";

const TABS = [
  { key: "", label: "Tất cả" },
  { key: "DRAFT", label: "Chưa nhập kho" },
  { key: "RECEIVED", label: "Đã nhập kho" },
  { key: "CANCELLED", label: "Đã hủy" },
];

export default function PurchaseOrdersPage() {
  // "Đặt hàng nhập" in the menu opens ?status=DRAFT (orders placed with the supplier, not received yet).
  const [status, setStatus] = useState("");
  useEffect(() => { const s = new URLSearchParams(window.location.search).get("status"); if (s) setStatus(s); }, []);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<PurchaseSummary[] | null>(null);
  const [pages, setPages] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRows(null);
    try {
      const r = await stockApi.purchases({ status, q: query, page });
      setRows(r.items);
      setPages(r.totalPages);
    } catch (e) {
      setErr(errText(e, "Không tải được phiếu nhập."));
      setRows([]);
    }
  }, [status, query, page]);

  useEffect(() => { void load(); }, [load]);

  return (
    <main className="space-y-5">
      <PageHeader title="Nhập hàng" subtitle="Phiếu nhập từ nhà cung cấp. Bấm Nhập kho khi hàng về: tồn kho, lô/hạn dùng và giá vốn tự cập nhật."
        actions={<Link href="/inventory/purchase-orders/new" className={btnPrimary}><Plus className="h-4 w-4" aria-hidden="true" /> Tạo phiếu nhập</Link>} />
      <StockTabs />
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1">
            {TABS.map((t) => (
              <button key={t.key || "all"} type="button" aria-pressed={status === t.key} onClick={() => { setStatus(t.key); setPage(0); }}
                className={`rounded px-3 py-1.5 text-sm ${status === t.key ? "bg-[var(--brand-primary)] text-white" : "bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}>
                {t.label}
              </button>
            ))}
          </div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setPage(0); setQuery(q.trim()); }}>
            <label className="relative">
              <span className="sr-only">Tìm phiếu nhập</span>
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
              <input className={`${inputCls} w-64 pl-8`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mã phiếu hoặc nhà cung cấp" />
            </label>
            <button type="submit" className={btnGhost}>Tìm</button>
          </form>
        </div>
        <Notice msg={err ? { ok: false, text: err } : null} />
        {rows === null ? <Loading /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead className="border-b border-[var(--border-subtle)]">
                <tr>
                  <th className={thCls}>Mã phiếu</th>
                  <th className={thCls}>Nhà cung cấp</th>
                  <th className={thCls}>Kho</th>
                  <th className={`${thCls} text-right`}>SL</th>
                  <th className={`${thCls} text-right`}>Tổng tiền</th>
                  <th className={thCls}>Thanh toán</th>
                  <th className={thCls}>Trạng thái</th>
                  <th className={thCls}>Ngày tạo</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={8} className="px-3 py-8 text-center text-sm text-[var(--text-secondary)]">Chưa có phiếu nhập.</td></tr>}
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-page)]">
                    <td className={tdCls}><Link href={`/inventory/purchase-orders/${r.id}`} className="font-medium text-[var(--brand-primary)] hover:underline">{r.code}</Link></td>
                    <td className={tdCls}>{r.supplierName}</td>
                    <td className={tdCls}>{r.warehouseName}</td>
                    <td className={`${tdCls} text-right`}>{r.itemCount}</td>
                    <td className={`${tdCls} text-right`}>{formatVnd(r.totalVnd)}</td>
                    <td className={tdCls}>{SUPPLIER_PAY_LABELS[r.paymentStatus]}</td>
                    <td className={tdCls}><PurchaseBadge status={r.status} /></td>
                    <td className={tdCls}>{formatDateTime(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="mt-4 flex items-center justify-end gap-2 text-sm">
            <button type="button" className={btnGhost} disabled={page === 0} onClick={() => setPage(page - 1)}>Trước</button>
            <span>Trang {page + 1}/{pages}</span>
            <button type="button" className={btnGhost} disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Sau</button>
          </div>
        )}
      </Card>
    </main>
  );
}

function PurchaseBadge({ status }: { status: string }) {
  const tone = status === "RECEIVED" ? "border-green-200 bg-green-50 text-green-800" : status === "CANCELLED" ? "border-red-200 bg-red-50 text-red-700" : "border-amber-200 bg-amber-50 text-amber-800";
  return <span className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${tone}`}>{PURCHASE_STATUS_LABELS[status] ?? status}</span>;
}
