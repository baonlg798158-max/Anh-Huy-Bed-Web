"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { stockOpsApi, TRANSFER_STATUS, type TransferStatus, type TransferSummary } from "@/lib/stock-ops-api";
import { Loading, Notice, PageHeader, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";

const TABS: ("" | TransferStatus)[] = ["", "DRAFT", "SHIPPING", "RECEIVED", "CANCELLED"];

export default function TransfersPage() {
  const router = useRouter();
  const [rows, setRows] = useState<TransferSummary[] | null>(null);
  const [status, setStatus] = useState<"" | TransferStatus>("");
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setRows((await stockOpsApi.transfers({ status: status || undefined, q: q.trim() || undefined })).items);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được phiếu chuyển kho.") });
      setRows([]);
    }
  }, [status, q]);
  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <main className="space-y-5">
      <PageHeader title="Chuyển kho" subtitle="Chuyển hàng giữa các kho: xuất ở kho chuyển, nhập ở kho nhận khi hàng tới."
        actions={<Link href="/inventory/transfers/new" className={btnPrimary}><Plus className="h-4 w-4" /> Tạo phiếu chuyển</Link>} />
      <Notice msg={msg} />
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex gap-1 overflow-x-auto border-b border-[var(--border-subtle)] px-3" role="tablist">
          {TABS.map((t) => (
            <button key={t || "ALL"} role="tab" aria-selected={status === t} onClick={() => setStatus(t)}
              className={`-mb-px whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium ${status === t ? "border-[var(--brand-primary)] text-[var(--brand-primary)]" : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}>
              {t ? TRANSFER_STATUS[t].label : "Tất cả phiếu"}
            </button>
          ))}
        </div>
        <div className="p-3">
          <label className="relative block max-w-md">
            <span className="sr-only">Tìm phiếu</span>
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <input className={`${inputCls} pl-8`} placeholder="Tìm theo mã phiếu" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {rows === null ? <div className="p-6"><Loading /></div> : rows.length === 0 ? (
          <p className="px-4 pb-10 pt-6 text-center text-sm text-[var(--text-secondary)]">Chưa có phiếu chuyển kho.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr>
                <th className={thCls}>Mã phiếu</th><th className={thCls}>Kho chuyển</th><th className={thCls}>Kho nhận</th>
                <th className={`${thCls} text-right`}>SL</th><th className={thCls}>Trạng thái</th><th className={thCls}>Ngày tạo</th><th className={thCls}>Ngày nhận</th>
              </tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="cursor-pointer hover:bg-[var(--bg-page)]" onClick={() => router.push(`/inventory/transfers/${r.id}`)}>
                    <td className={`${tdCls} font-medium text-[var(--brand-primary)]`}>{r.code}</td>
                    <td className={tdCls}>{r.fromName}</td><td className={tdCls}>{r.toName}</td>
                    <td className={`${tdCls} text-right`}>{r.itemCount}</td>
                    <td className={tdCls}><span className={`rounded border px-2 py-0.5 text-xs ${TRANSFER_STATUS[r.status].cls}`}>{TRANSFER_STATUS[r.status].label}</span></td>
                    <td className={`${tdCls} text-xs`}>{formatDateTime(r.createdAt)}</td>
                    <td className={`${tdCls} text-xs`}>{r.receivedAt ? formatDateTime(r.receivedAt) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
