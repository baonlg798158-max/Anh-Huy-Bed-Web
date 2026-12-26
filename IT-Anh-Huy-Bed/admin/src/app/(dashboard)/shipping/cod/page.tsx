"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import ShippingTabs from "@/components/shipping/ShippingTabs";
import { Loading, Notice, PageHeader, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";
import { formatDateTime, formatVnd } from "@/lib/format";
import { opsApi, type Carrier } from "@/lib/ops-api";
import { shippingApi, type ShipmentRow } from "@/lib/shipping-api";

/** COD reconciliation: delivered parcels whose cash the carrier still holds. Confirming records the payment on each order. */
export default function CodPage() {
  const [tab, setTab] = useState<"PENDING" | "SETTLED">("PENDING");
  const [carrier, setCarrier] = useState("");
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [rows, setRows] = useState<ShipmentRow[] | null>(null);
  const [sel, setSel] = useState<number[]>([]);
  const [ref, setRef] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { opsApi.carriers().then(setCarriers).catch(() => undefined); }, []);
  const load = useCallback(async () => {
    setRows(null);
    setSel([]);
    try {
      setRows((await shippingApi.shipments({ cod: tab, carrier, size: 100 })).items);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được danh sách.") });
      setRows([]);
    }
  }, [tab, carrier]);
  useEffect(() => { void load(); }, [load]);

  const selTotal = (rows ?? []).filter((r) => sel.includes(r.id)).reduce((s, r) => s + r.codAmountVnd, 0);
  const allTotal = (rows ?? []).reduce((s, r) => s + r.codAmountVnd, 0);
  const allSel = !!rows?.length && sel.length === rows.length;

  async function settle() {
    setBusy(true);
    try {
      const r = await shippingApi.settleCod({ shipmentIds: sel, reference: ref.trim() || undefined });
      setMsg({ ok: true, text: `Đã đối soát ${r.settled} vận đơn, ghi nhận ${formatVnd(r.totalVnd)} vào sổ quỹ (tiền gửi).` });
      setRef("");
      void load();
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không đối soát được.") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="space-y-4">
      <PageHeader title="Đối soát COD" subtitle="Tiền thu hộ của các kiện đã giao. Khi đơn vị vận chuyển chuyển tiền về, chọn các vận đơn và xác nhận đã nhận." />
      <ShippingTabs />
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1" role="tablist">
          {(["PENDING", "SETTLED"] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`rounded px-3 py-1.5 text-sm ${tab === t ? "bg-[var(--brand-primary)] text-white" : "bg-white ring-1 ring-[var(--border-subtle)]"}`}>
              {t === "PENDING" ? "Chờ đối soát" : "Đã đối soát"}
            </button>
          ))}
        </div>
        <select className={`${inputCls} w-52!`} value={carrier} onChange={(e) => setCarrier(e.target.value)} aria-label="Đơn vị vận chuyển">
          <option value="">Mọi đơn vị vận chuyển</option>
          {carriers.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
        {rows && <span className="text-sm text-[var(--text-secondary)]">{rows.length} vận đơn · {formatVnd(allTotal)}</span>}
      </div>
      {tab === "PENDING" && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-white p-3 ring-1 ring-[var(--border-subtle)]">
          <span className="text-sm">Đã chọn <b>{sel.length}</b> · <b className="tabular-nums">{formatVnd(selTotal)}</b></span>
          <input className={`${inputCls} w-72!`} placeholder="Mã phiên đối soát / nội dung chuyển khoản" value={ref} onChange={(e) => setRef(e.target.value)} aria-label="Mã đối soát" />
          <button type="button" className={btnPrimary} disabled={busy || sel.length === 0} onClick={() => void settle()}>Xác nhận đã nhận tiền</button>
        </div>
      )}
      <Notice msg={msg} />
      <div className="overflow-x-auto rounded-lg bg-white ring-1 ring-[var(--border-subtle)]">
        {rows === null ? <div className="p-6"><Loading /></div> : rows.length === 0 ? (
          <p className="p-6 text-center text-sm text-[var(--text-secondary)]">{tab === "PENDING" ? "Không còn tiền COD nào chờ đối soát." : "Chưa có vận đơn nào được đối soát."}</p>
        ) : (
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                {tab === "PENDING" && <th className={`${thCls} w-10`}><input type="checkbox" aria-label="Chọn tất cả" checked={allSel} onChange={() => setSel(allSel ? [] : rows.map((r) => r.id))} /></th>}
                <th className={thCls}>Mã vận đơn</th><th className={thCls}>Đơn hàng</th><th className={thCls}>Khách</th>
                <th className={thCls}>{tab === "PENDING" ? "Giao lúc" : "Đối soát lúc"}</th><th className={`${thCls} text-right`}>COD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {rows.map((r) => (
                <tr key={r.id} className={sel.includes(r.id) ? "bg-sky-50/50" : ""}>
                  {tab === "PENDING" && <td className={tdCls}><input type="checkbox" aria-label={`Chọn ${r.orderCode}`} checked={sel.includes(r.id)} onChange={() => setSel(sel.includes(r.id) ? sel.filter((x) => x !== r.id) : [...sel, r.id])} /></td>}
                  <td className={tdCls}><Link href={`/shipping/shipments/${r.id}`} className="font-mono text-xs text-[var(--brand-primary)] hover:underline">{r.trackingNumber ?? `#${r.id}`}</Link><div className="text-[11px] text-[var(--text-secondary)]">{r.carrierName}</div></td>
                  <td className={tdCls}><Link href={`/orders/${r.orderId}`} className="font-mono text-xs hover:underline">{r.orderCode}</Link></td>
                  <td className={tdCls}>{r.customerName}<div className="text-xs text-[var(--text-secondary)]">{r.customerPhone}</div></td>
                  <td className={`${tdCls} whitespace-nowrap text-xs`}>{formatDateTime(tab === "PENDING" ? r.deliveredAt : r.codSettledAt)}{tab === "SETTLED" && r.codSettleRef && <div>{r.codSettleRef}</div>}</td>
                  <td className={`${tdCls} whitespace-nowrap text-right font-semibold tabular-nums`}>{formatVnd(r.codAmountVnd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
