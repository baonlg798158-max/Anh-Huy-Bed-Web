"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import StockTabs from "@/components/stock/StockTabs";
import { Card, Field, Loading, Notice, PageHeader, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";
import { adminApi } from "@/lib/admin-api";
import { formatDateTime } from "@/lib/format";
import { STOCKTAKE_STATUS_LABELS, stockApi, type StocktakeSummary } from "@/lib/stock-api";
import type { Warehouse } from "@/lib/types";

export default function StocktakesPage() {
  const router = useRouter();
  const [rows, setRows] = useState<StocktakeSummary[] | null>(null);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [warehouseId, setWarehouseId] = useState("");
  const [scope, setScope] = useState<"all" | "pick">("all");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    stockApi.stocktakes().then(setRows).catch((e) => { setMsg({ ok: false, text: errText(e, "Không tải được phiếu kiểm kho.") }); setRows([]); });
    adminApi.listWarehouses().then((w) => { setWarehouses(w); if (w.length) setWarehouseId(String(w[0].id)); }).catch(() => undefined);
  }, []);

  async function create() {
    setBusy(true);
    setMsg(null);
    try {
      const st = await stockApi.createStocktake({ warehouseId: Number(warehouseId), allProducts: scope === "all", note: note.trim() || undefined });
      router.push(`/inventory/stocktakes/${st.summary.id}`);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tạo được phiếu kiểm.") });
      setBusy(false);
    }
  }

  return (
    <main className="space-y-5">
      <PageHeader title="Kiểm kho" subtitle="Đếm hàng thực tế, so với số trên hệ thống rồi cân bằng kho. Chênh lệch được ghi lại theo phiếu." />
      <StockTabs />
      <Card title="Tạo phiếu kiểm kho">
        <div className="grid gap-3 md:grid-cols-[200px_1fr_1fr_auto] md:items-end">
          <Field label="Kho">
            <select className={inputCls} value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </Field>
          <Field label="Phạm vi">
            <select className={inputCls} value={scope} onChange={(e) => setScope(e.target.value as "all" | "pick")}>
              <option value="all">Toàn bộ sản phẩm trong kho</option>
              <option value="pick">Chọn từng sản phẩm (quét mã khi đếm)</option>
            </select>
          </Field>
          <Field label="Ghi chú"><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD: kiểm cuối tháng" /></Field>
          <button type="button" className={btnPrimary} disabled={busy || !warehouseId} onClick={() => void create()}>
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" /> Tạo phiếu
          </button>
        </div>
        <div className="mt-3"><Notice msg={msg} /></div>
      </Card>
      <Card title="Phiếu kiểm kho">
        {rows === null ? <Loading /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead className="border-b border-[var(--border-subtle)]">
                <tr>
                  <th className={thCls}>Mã phiếu</th>
                  <th className={thCls}>Kho</th>
                  <th className={`${thCls} text-right`}>Đã đếm</th>
                  <th className={`${thCls} text-right`}>Lệch</th>
                  <th className={thCls}>Trạng thái</th>
                  <th className={thCls}>Người tạo</th>
                  <th className={thCls}>Ngày tạo</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={7} className="px-3 py-8 text-center text-sm text-[var(--text-secondary)]">Chưa có phiếu kiểm kho.</td></tr>}
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-page)]">
                    <td className={tdCls}><Link href={`/inventory/stocktakes/${r.id}`} className="font-medium text-[var(--brand-primary)] hover:underline">{r.code}</Link></td>
                    <td className={tdCls}>{r.warehouseName}</td>
                    <td className={`${tdCls} text-right`}>{r.countedCount}/{r.lineCount}</td>
                    <td className={`${tdCls} text-right`}>{r.diffCount}</td>
                    <td className={tdCls}>{STOCKTAKE_STATUS_LABELS[r.status]}</td>
                    <td className={tdCls}>{r.createdByName ?? "—"}</td>
                    <td className={tdCls}>{formatDateTime(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </main>
  );
}
