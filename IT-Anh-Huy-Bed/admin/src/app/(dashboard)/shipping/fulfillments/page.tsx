"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import ShipBadge from "@/components/shipping/ShipBadge";
import { Loading, Notice, PageHeader, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";
import { formatDateTime } from "@/lib/format";
import { SHIPMENT_LABELS, shippingApi, type ParcelFilter, type ParcelPage } from "@/lib/shipping-api";

const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
const PRESETS = [
  { key: "7", label: "7 ngày qua" },
  { key: "30", label: "30 ngày qua" },
  { key: "90", label: "90 ngày qua" },
];
const selCls = `${inputCls} w-auto!`;

/** Sapo "Tất cả kiện hàng": every parcel with packing, printing, handover and delivery state. */
export default function AllParcelsPage() {
  const [days, setDays] = useState("7");
  const [f, setF] = useState<ParcelFilter>({});
  const [qInput, setQInput] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<ParcelPage | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(() => {
    const to = new Date();
    const from = new Date(Date.now() - (Number(days) - 1) * 86400000);
    setData(null);
    shippingApi.parcels({ ...f, from: day(from), to: day(to), page, size: 20 })
      .then(setData).catch((e) => { setErr(errText(e, "Không tải được kiện hàng.")); setData({ stats: { inTransit: 0, returning: 0, returned: 0, delivered: 0, cancelled: 0 }, page: { items: [], page: 0, size: 20, totalItems: 0, totalPages: 0 } }); });
  }, [days, f, page]);
  useEffect(load, [load]);

  const set = (k: keyof ParcelFilter, v: string) => { setPage(0); setF((x) => ({ ...x, [k]: v || undefined })); };
  const st = data?.stats;
  const p = data?.page;

  return (
    <main className="space-y-4">
      <PageHeader title="Tất cả kiện hàng" subtitle="Mỗi lần đóng gói đơn tạo một kiện (mã DG...). Theo dõi đóng gói, in phiếu, bàn giao và giao hàng ở đây." />
      <Notice msg={err ? { ok: false, text: err } : null} />
      <div className="grid gap-px overflow-hidden rounded-lg bg-[var(--border-subtle)] ring-1 ring-[var(--border-subtle)] sm:grid-cols-3 lg:grid-cols-6">
        <div className="bg-white p-3">
          <select aria-label="Khoảng thời gian" className={inputCls} value={days} onChange={(e) => { setPage(0); setDays(e.target.value); }}>
            {PRESETS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
          </select>
        </div>
        {[
          ["Đang vận chuyển", st?.inTransit, "IN_TRANSIT"],
          ["Đang hoàn hàng", st?.returning, "RETURNING"],
          ["Đã hoàn về kho", st?.returned, "RETURNED"],
          ["Đã giao hàng", st?.delivered, "DELIVERED"],
          ["Đã hủy giao hàng", st?.cancelled, "CANCELLED"],
        ].map(([label, n, key]) => (
          <button key={String(key)} type="button" onClick={() => set("ship", f.ship === key ? "" : String(key))}
            className={`bg-white p-3 text-left hover:bg-slate-50 ${f.ship === key ? "ring-2 ring-inset ring-[var(--brand-primary)]" : ""}`}>
            <div className="text-xs text-[var(--text-secondary)]">{label}</div>
            <div className="text-xl font-semibold">{n ?? "…"}</div>
          </button>
        ))}
      </div>

      <div className="space-y-3 rounded-lg bg-white p-4 ring-1 ring-[var(--border-subtle)]">
        <form className="relative" onSubmit={(e) => { e.preventDefault(); set("q", qInput.trim()); }}>
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
          <input aria-label="Tìm kiện hàng" className={`${inputCls} pl-8`} placeholder="Tìm theo mã đơn hàng, mã vận đơn, mã kiện hàng rồi Enter" value={qInput} onChange={(e) => setQInput(e.target.value)} />
        </form>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Trạng thái đóng gói" className={selCls} value={f.pack ?? ""} onChange={(e) => set("pack", e.target.value)}>
            <option value="">Trạng thái đóng gói</option><option value="WAITING">Chờ đóng gói</option><option value="PACKED">Đã đóng gói</option>
          </select>
          <select aria-label="Trạng thái giao hàng" className={selCls} value={f.ship ?? ""} onChange={(e) => set("ship", e.target.value)}>
            <option value="">Trạng thái giao hàng</option><option value="NONE">Chưa có vận đơn</option><option value="PENDING">Chờ lấy hàng</option>
            {["IN_TRANSIT", "OUT_FOR_DELIVERY", "FAILED_DELIVERY", "RETURNING", "RETURNED", "DELIVERED", "CANCELLED"].map((k) => <option key={k} value={k}>{SHIPMENT_LABELS[k]}</option>)}
          </select>
          <select aria-label="Trạng thái in" className={selCls} value={f.printed ?? ""} onChange={(e) => set("printed", e.target.value)}>
            <option value="">Trạng thái in</option><option value="YES">Đã in phiếu</option><option value="NO">Chưa in phiếu</option>
          </select>
          <select aria-label="Trạng thái bàn giao" className={selCls} value={f.handover ?? ""} onChange={(e) => set("handover", e.target.value)}>
            <option value="">Trạng thái bàn giao</option><option value="YES">Đã bàn giao</option><option value="NO">Chưa bàn giao</option>
          </select>
          <select aria-label="Đơn hàng hủy" className={selCls} value={f.cancelled ?? ""} onChange={(e) => set("cancelled", e.target.value)}>
            <option value="">Đơn hàng hủy</option><option value="YES">Chỉ đơn đã hủy</option><option value="NO">Không gồm đơn hủy</option>
          </select>
          {Object.values(f).some(Boolean) && <button type="button" className="text-sm text-[var(--brand-primary)] hover:underline" onClick={() => { setF({}); setQInput(""); setPage(0); }}>Xóa bộ lọc</button>}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg bg-white ring-1 ring-[var(--border-subtle)]">
        {!p ? <div className="p-6"><Loading /></div> : p.items.length === 0 ? (
          <p className="p-6 text-center text-sm text-[var(--text-secondary)]">Không có kiện hàng trong khoảng này.</p>
        ) : (
          <table className="w-full min-w-[900px]">
            <thead className="bg-slate-50"><tr>
              <th className={thCls}>Mã đơn hàng</th><th className={thCls}>Mã kiện hàng</th><th className={thCls}>Trạng thái giao hàng</th>
              <th className={thCls}>Trạng thái đóng gói</th><th className={thCls}>Vận đơn</th><th className={thCls}>Bàn giao</th><th className={thCls}>Ngày xử lý</th><th className={thCls}>Phiếu giao hàng</th>
            </tr></thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {p.items.map((r) => (
                <tr key={r.fulfillmentId} className={r.orderStatus === "CANCELLED" || r.fulfillmentStatus === "CANCELLED" ? "opacity-60" : ""}>
                  <td className={tdCls}><Link className="font-medium text-[var(--brand-primary)] hover:underline" href={`/orders/${r.orderId}`}>{r.orderCode}</Link><div className="text-xs text-[var(--text-secondary)]">{r.customerName}</div></td>
                  <td className={`${tdCls} font-mono text-xs`}>{r.fulfillmentStatus === "PICKING" ? <Link className="text-[var(--brand-primary)] hover:underline" href={`/shipping/packing/${r.fulfillmentId}`}>{r.fulfillmentCode}</Link> : r.fulfillmentCode}</td>
                  <td className={tdCls}>{r.shipmentStatus ? <ShipBadge status={r.shipmentStatus} /> : r.fulfillmentStatus === "CANCELLED" ? <span className="text-xs">Đã hủy</span> : <span className="text-xs text-[var(--text-secondary)]">Chưa có vận đơn</span>}</td>
                  <td className={tdCls}><span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ring-1 ${r.fulfillmentStatus === "PICKING" ? "bg-amber-50 text-amber-900 ring-amber-200" : r.fulfillmentStatus === "CANCELLED" ? "bg-slate-100 ring-slate-200" : "bg-emerald-50 text-emerald-900 ring-emerald-200"}`}>{r.fulfillmentStatus === "PICKING" ? "Chờ đóng gói" : r.fulfillmentStatus === "CANCELLED" ? "Hủy đóng gói" : "Đã đóng gói"}</span></td>
                  <td className={`${tdCls} text-xs`}>{r.carrierCode ?? "—"}{r.trackingNumber && <div className="font-mono">{r.trackingNumber}</div>}</td>
                  <td className={`${tdCls} font-mono text-xs`}>{r.handoverCode ?? "—"}</td>
                  <td className={`${tdCls} text-xs`}>{formatDateTime(r.createdAt)}</td>
                  <td className={tdCls}><Link href={`/print/shipping?ids=${r.fulfillmentId}`} target="_blank" className={`rounded px-1.5 py-0.5 text-[11px] ring-1 ${r.printed ? "bg-slate-100 ring-slate-200" : "bg-white text-[var(--brand-primary)] ring-[var(--brand-primary)]"}`}>{r.printed ? "Đã in" : "In phiếu"}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {p && p.totalItems > 0 && (
          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-4 py-2 text-sm">
            <span>Từ {p.page * p.size + 1} đến {Math.min((p.page + 1) * p.size, p.totalItems)} trên tổng {p.totalItems}</span>
            <div className="flex gap-1">
              <button type="button" aria-label="Trang trước" className="rounded p-1 disabled:opacity-40" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" /></button>
              <span className="px-2">{page + 1}/{p.totalPages}</span>
              <button type="button" aria-label="Trang sau" className="rounded p-1 disabled:opacity-40" disabled={page + 1 >= p.totalPages} onClick={() => setPage(page + 1)}><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
