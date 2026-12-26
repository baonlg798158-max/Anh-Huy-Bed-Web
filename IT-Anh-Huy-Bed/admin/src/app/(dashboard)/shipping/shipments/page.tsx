"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ExternalLink, Search } from "lucide-react";
import RangePicker from "@/components/finance/RangePicker";
import ShipBadge from "@/components/shipping/ShipBadge";
import ShippingTabs from "@/components/shipping/ShippingTabs";
import { Card, Loading, Notice, PageHeader, btnGhost, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";
import { formatDateTime, formatVnd } from "@/lib/format";
import { RANGE_PRESETS } from "@/lib/finance-api";
import { opsApi, type Carrier } from "@/lib/ops-api";
import { shippingApi, type Overview, type Page, type ShipmentRow } from "@/lib/shipping-api";
import { safeHref } from "@/lib/safe-url";

export default function ShipmentsPage() {
  const [[from, to], setRange] = useState<[string, string]>(() => { const [, t] = RANGE_PRESETS[0].range(); const f = new Date(); f.setDate(f.getDate() - 29); return [`${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`, t]; });
  const [ov, setOv] = useState<Overview | null>(null);
  const [status, setStatus] = useState("");
  const [carrier, setCarrier] = useState("");
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Page<ShipmentRow> | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const st = new URLSearchParams(window.location.search).get("status");
    if (st) setStatus(st);
  }, []);
  useEffect(() => { opsApi.carriers().then(setCarriers).catch(() => undefined); }, []);
  useEffect(() => { shippingApi.overview(from, to).then(setOv).catch((e) => setErr(errText(e, "Không tải được tổng quan."))); }, [from, to]);

  const load = useCallback(async () => {
    setData(null);
    try {
      setData(await shippingApi.shipments({ status, carrier, q: query, page, size: 20 }));
    } catch (e) {
      setErr(errText(e, "Không tải được vận đơn."));
    }
  }, [status, carrier, query, page]);
  useEffect(() => { void load(); }, [load]);

  function search(e: FormEvent) { e.preventDefault(); setPage(0); setQuery(q.trim()); }
  const rate = ov && ov.total > 0 ? Math.round((ov.delivered / ov.total) * 1000) / 10 : null;

  return (
    <main className="space-y-4">
      <PageHeader title="Vận đơn" subtitle="Theo dõi kiện hàng đã giao cho đơn vị vận chuyển và tiền thu hộ." />
      <ShippingTabs />
      <RangePicker from={from} to={to} onChange={(f, t) => setRange([f, t])} />
      <Notice msg={err ? { ok: false, text: err } : null} />
      {ov && (
        <Card title={`Tổng quan vận chuyển · ${ov.total} vận đơn${rate !== null ? ` · giao thành công ${rate}%` : ""}`}>
          <div className="grid gap-2 sm:grid-cols-4 lg:grid-cols-8">
            {ov.byStatus.map((r) => (
              <button key={r.status} type="button" onClick={() => { setStatus(status === r.status ? "" : r.status); setPage(0); }} aria-pressed={status === r.status}
                className={`rounded-lg p-3 text-left ring-1 ${status === r.status ? "bg-sky-50 ring-[var(--brand-primary)]" : "ring-[var(--border-subtle)] hover:bg-slate-50"}`}>
                <div className="text-xs text-[var(--text-secondary)]">{r.label}</div>
                <div className="text-lg font-semibold tabular-nums">{r.count}</div>
                <div className="text-[11px] tabular-nums text-[var(--text-secondary)]">COD {formatVnd(r.codVnd)}</div>
              </button>
            ))}
          </div>
          {ov.byCarrier.length > 0 && (
            <p className="mt-3 text-xs text-[var(--text-secondary)]">
              {ov.byCarrier.map((c) => `${c.carrierName}: ${c.count} đơn, giao ${c.delivered}`).join(" · ")}
            </p>
          )}
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={search} className="flex gap-2">
          <label className="relative">
            <span className="sr-only">Tìm vận đơn</span>
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <input className={`${inputCls} w-72! pl-8`} placeholder="Mã vận đơn, mã đơn, tên, SĐT" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <button type="submit" className={btnGhost}>Tìm</button>
        </form>
        <select className={`${inputCls} w-52!`} value={carrier} onChange={(e) => { setCarrier(e.target.value); setPage(0); }} aria-label="Đơn vị vận chuyển">
          <option value="">Mọi đơn vị vận chuyển</option>
          {carriers.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
        {status && <button type="button" className="text-sm text-[var(--brand-primary)] hover:underline" onClick={() => setStatus("")}>Bỏ lọc trạng thái</button>}
      </div>

      <div className="overflow-x-auto rounded-lg bg-white ring-1 ring-[var(--border-subtle)]">
        {!data ? <div className="p-6"><Loading /></div> : data.items.length === 0 ? (
          <p className="p-6 text-center text-sm text-[var(--text-secondary)]">Chưa có vận đơn nào.</p>
        ) : (
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr><th className={thCls}>Mã vận đơn</th><th className={thCls}>Đơn hàng</th><th className={thCls}>Người nhận</th><th className={thCls}>Trạng thái</th>
                <th className={`${thCls} text-right`}>COD</th><th className={thCls}>Cập nhật</th></tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {data.items.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className={tdCls}>
                    <Link href={`/shipping/shipments/${s.id}`} className="font-mono text-xs font-semibold text-[var(--brand-primary)] hover:underline">{s.trackingNumber ?? `#${s.id}`}</Link>
                    <div className="text-[11px] text-[var(--text-secondary)]">{s.carrierName}{s.handoverCode ? ` · ${s.handoverCode}` : ""}</div>
                    {s.trackingUrl && <a href={safeHref(s.trackingUrl)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-[11px] text-[var(--brand-primary)] hover:underline">Tra cứu <ExternalLink className="h-3 w-3" aria-hidden="true" /></a>}
                  </td>
                  <td className={tdCls}><Link href={`/orders/${s.orderId}`} className="font-mono text-xs hover:underline">{s.orderCode}</Link></td>
                  <td className={`${tdCls} max-w-[260px]`}><div>{s.customerName} · {s.customerPhone}</div><div className="text-xs text-[var(--text-secondary)]">{s.shippingAddress}</div></td>
                  <td className={tdCls}><ShipBadge status={s.status} />{s.note && <div className="mt-1 text-[11px] text-[var(--text-secondary)]">{s.note}</div>}</td>
                  <td className={`${tdCls} whitespace-nowrap text-right tabular-nums`}>
                    {formatVnd(s.codAmountVnd)}
                    {s.codAmountVnd > 0 && s.status === "DELIVERED" && <div className={`text-[11px] ${s.codSettledAt ? "text-emerald-700" : "text-amber-700"}`}>{s.codSettledAt ? "Đã đối soát" : "Chờ đối soát"}</div>}
                  </td>
                  <td className={`${tdCls} whitespace-nowrap text-xs`}>{formatDateTime(s.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <button type="button" className={btnGhost} disabled={page === 0} onClick={() => setPage(page - 1)}>Trước</button>
          <span>Trang {page + 1}/{data.totalPages}</span>
          <button type="button" className={btnGhost} disabled={page + 1 >= data.totalPages} onClick={() => setPage(page + 1)}>Sau</button>
        </div>
      )}
    </main>
  );
}
