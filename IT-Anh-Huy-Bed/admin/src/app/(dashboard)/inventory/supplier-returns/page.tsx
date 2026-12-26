"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { formatDateTime, formatVnd } from "@/lib/format";
import { stockApi, type PurchaseSummary } from "@/lib/stock-api";
import { stockOpsApi, type SupplierReturnSummary } from "@/lib/stock-ops-api";
import { Loading, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";

export default function SupplierReturnsPage() {
  const router = useRouter();
  const [rows, setRows] = useState<SupplierReturnSummary[] | null>(null);
  const [q, setQ] = useState("");
  const [picking, setPicking] = useState(false);
  const [pos, setPos] = useState<PurchaseSummary[]>([]);
  const [poQ, setPoQ] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async (term: string) => {
    try {
      setRows((await stockOpsApi.returns({ q: term || undefined })).items);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được phiếu trả hàng nhập.") });
      setRows([]);
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(() => void load(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q, load]);
  useEffect(() => {
    if (!picking) return;
    const t = setTimeout(() => {
      stockApi.purchases({ status: "RECEIVED", q: poQ.trim() || undefined, size: 20 }).then((r) => setPos(r.items)).catch(() => setPos([]));
    }, 250);
    return () => clearTimeout(t);
  }, [picking, poQ]);

  return (
    <main className="space-y-5">
      <PageHeader title="Trả hàng nhập" subtitle="Trả lại hàng cho nhà cung cấp từ phiếu nhập đã nhập kho. Giá trị hàng trả được trừ vào công nợ NCC."
        actions={<button className={btnPrimary} onClick={() => setPicking(true)}><Plus className="h-4 w-4" /> Tạo phiếu trả hàng</button>} />
      <Notice msg={msg} />
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="p-3">
          <label className="relative block max-w-md">
            <span className="sr-only">Tìm phiếu trả</span>
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <input className={`${inputCls} pl-8`} placeholder="Tìm theo mã phiếu trả, mã phiếu nhập, nhà cung cấp" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {rows === null ? <div className="p-6"><Loading /></div> : rows.length === 0 ? (
          <p className="px-4 pb-10 pt-6 text-center text-sm text-[var(--text-secondary)]">Chưa có phiếu trả hàng nhập nào.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr>
                <th className={thCls}>Mã phiếu</th><th className={thCls}>Phiếu nhập</th><th className={thCls}>Nhà cung cấp</th><th className={thCls}>Kho</th>
                <th className={`${thCls} text-right`}>SL</th><th className={`${thCls} text-right`}>Giá trị trả</th><th className={`${thCls} text-right`}>NCC đã hoàn</th><th className={thCls}>Ngày tạo</th>
              </tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="cursor-pointer hover:bg-[var(--bg-page)]" onClick={() => router.push(`/inventory/supplier-returns/${r.id}`)}>
                    <td className={`${tdCls} font-medium text-[var(--brand-primary)]`}>{r.code}</td>
                    <td className={tdCls}><Link onClick={(e) => e.stopPropagation()} href={`/inventory/purchase-orders/${r.purchaseOrderId}`} className="hover:underline">{r.purchaseCode}</Link></td>
                    <td className={tdCls}>{r.supplierName}</td><td className={tdCls}>{r.warehouseName}</td>
                    <td className={`${tdCls} text-right`}>{r.itemCount}</td>
                    <td className={`${tdCls} text-right`}>{formatVnd(r.totalVnd)}</td>
                    <td className={`${tdCls} text-right`}>{formatVnd(r.refundedVnd)}</td>
                    <td className={`${tdCls} text-xs`}>{formatDateTime(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {picking && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 p-4" role="dialog" aria-modal="true" aria-label="Chọn phiếu nhập">
          <div className="mt-16 w-full max-w-lg rounded-lg bg-white p-5 shadow-xl">
            <h2 className="mb-3 font-semibold">Chọn phiếu nhập cần trả hàng</h2>
            <input autoFocus className={inputCls} placeholder="Tìm mã phiếu nhập hoặc nhà cung cấp" value={poQ} onChange={(e) => setPoQ(e.target.value)} />
            <ul className="mt-3 max-h-80 divide-y divide-[var(--border-subtle)] overflow-auto">
              {pos.length === 0 && <li className="py-4 text-center text-sm text-[var(--text-secondary)]">Không có phiếu nhập đã nhập kho.</li>}
              {pos.map((p) => (
                <li key={p.id}>
                  <button className="flex w-full justify-between gap-3 px-2 py-2 text-left text-sm hover:bg-[var(--bg-page)]" onClick={() => router.push(`/inventory/supplier-returns/new?po=${p.id}`)}>
                    <span><b>{p.code}</b> · {p.supplierName}</span><span className="text-[var(--text-secondary)]">{formatVnd(p.totalVnd)}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-4 text-right"><button className={btnGhost} onClick={() => setPicking(false)}>Đóng</button></div>
          </div>
        </div>
      )}
    </main>
  );
}
