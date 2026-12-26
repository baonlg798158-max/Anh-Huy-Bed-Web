"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Card, Loading, Notice, PageHeader, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";
import { opsApi, type ReturnSummary } from "@/lib/ops-api";
import { formatDateTime, formatVnd } from "@/lib/format";
import ReturnBadge from "@/components/returns/ReturnBadge";

const TABS: { key: string; label: string }[] = [
  { key: "", label: "Tất cả" },
  { key: "REQUESTED", label: "Chờ nhận hàng" },
  { key: "RESTOCKED", label: "Chờ hoàn tiền" },
  { key: "REFUNDED", label: "Đã hoàn tiền" },
  { key: "CLOSED", label: "Hoàn tất" },
  { key: "REJECTED", label: "Từ chối" },
];

export default function ReturnsPage() {
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<ReturnSummary[] | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get("status");
    if (s) setStatus(s);
  }, []);

  const load = useCallback(async () => {
    setRows(null);
    try {
      const r = await opsApi.listReturns({ status, q: query, page, size: 20 });
      setRows(r.items);
      setTotalPages(r.totalPages);
      setErr(null);
    } catch (e) {
      setErr(errText(e, "Không tải được danh sách trả hàng."));
      setRows([]);
    }
  }, [status, query, page]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main className="space-y-5">
      <PageHeader
        title="Trả hàng"
        subtitle="Phiếu trả tạo từ đơn đã xuất kho. Nhận hàng về thì nhập lại kho, sau đó hoàn tiền cho khách."
      />
      <Card>
        <nav className="mb-4 flex flex-wrap gap-1 border-b border-[var(--border-subtle)]" aria-label="Lọc theo trạng thái">
          {TABS.map((t) => (
            <button
              key={t.key || "all"}
              type="button"
              onClick={() => { setStatus(t.key); setPage(0); }}
              className={`-mb-px border-b-2 px-3 py-2 text-sm ${status === t.key ? "border-[var(--brand-primary)] font-semibold text-[var(--brand-primary)]" : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <form
          className="mb-4 flex gap-2"
          onSubmit={(e) => { e.preventDefault(); setPage(0); setQuery(q.trim()); }}
        >
          <label className="relative flex-1">
            <span className="sr-only">Tìm phiếu trả</span>
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <input className={`${inputCls} pl-8`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mã phiếu, mã đơn, tên hoặc SĐT khách" />
          </label>
          <button type="submit" className="h-9 rounded border border-[var(--border-subtle)] bg-white px-3 text-sm">Tìm</button>
        </form>
        <Notice msg={err ? { ok: false, text: err } : null} />
        {rows === null ? (
          <Loading />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead className="border-b border-[var(--border-subtle)]">
                <tr>
                  <th className={thCls}>Mã phiếu</th>
                  <th className={thCls}>Đơn gốc</th>
                  <th className={thCls}>Khách hàng</th>
                  <th className={thCls}>SL trả</th>
                  <th className={thCls}>Giá trị hàng trả</th>
                  <th className={thCls}>Đã hoàn</th>
                  <th className={thCls}>Trạng thái</th>
                  <th className={thCls}>Ngày tạo</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-3 py-8 text-center text-sm text-[var(--text-secondary)]">
                      Chưa có phiếu trả hàng. Mở một đơn đã hoàn thành và bấm &quot;Tạo phiếu trả hàng&quot;.
                    </td>
                  </tr>
                )}
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-page)]">
                    <td className={tdCls}><Link href={`/returns/${r.id}`} className="font-medium text-[var(--brand-primary)] hover:underline">{r.returnCode}</Link></td>
                    <td className={tdCls}><Link href={`/orders/${r.orderId}`} className="hover:underline">{r.orderCode}</Link></td>
                    <td className={tdCls}>{r.customerName}<div className="text-xs text-[var(--text-secondary)]">{r.customerPhone}</div></td>
                    <td className={tdCls}>{r.itemCount}</td>
                    <td className={tdCls}>{formatVnd(r.refundAmountVnd)}</td>
                    <td className={tdCls}>{formatVnd(r.refundedVnd)}</td>
                    <td className={tdCls}><ReturnBadge status={r.status} /></td>
                    <td className={tdCls}>{formatDateTime(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {totalPages > 1 && (
          <div className="mt-4 flex items-center justify-end gap-2 text-sm">
            <button type="button" className="rounded border px-3 py-1 disabled:opacity-50" disabled={page === 0} onClick={() => setPage(page - 1)}>Trước</button>
            <span>Trang {page + 1}/{totalPages}</span>
            <button type="button" className="rounded border px-3 py-1 disabled:opacity-50" disabled={page + 1 >= totalPages} onClick={() => setPage(page + 1)}>Sau</button>
          </div>
        )}
      </Card>
    </main>
  );
}

