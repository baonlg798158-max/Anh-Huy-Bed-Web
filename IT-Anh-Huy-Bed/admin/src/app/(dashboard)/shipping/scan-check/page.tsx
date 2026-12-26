"use client";

import { useRef, useState } from "react";
import { CheckCircle2, ScanLine } from "lucide-react";
import ShipBadge from "@/components/shipping/ShipBadge";
import { Card, PageHeader, btnGhost, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";
import { formatDateTime } from "@/lib/format";
import { shippingApi, type ScanResult } from "@/lib/shipping-api";

interface Hist { at: string; ok: boolean; text: string }

/** Sapo "Quét kiểm hàng": open a parcel by its code, then scan every item to check nothing is missing or extra. */
export default function ScanCheckPage() {
  const [code, setCode] = useState("");
  const [sku, setSku] = useState("");
  const [cur, setCur] = useState<ScanResult | null>(null);
  const [got, setGot] = useState<Record<string, number>>({});
  const [extra, setExtra] = useState<Record<string, number>>({});
  const [hist, setHist] = useState<Hist[]>([]);
  const parcelRef = useRef<HTMLInputElement>(null);
  const skuRef = useRef<HTMLInputElement>(null);
  const log = (ok: boolean, text: string) => setHist((x) => [{ ok, text, at: new Date().toISOString() }, ...x].slice(0, 50));

  async function openParcel() {
    const c = code.trim();
    if (!c) return;
    try {
      const r = await shippingApi.lookup(c);
      setCur(r); setGot({}); setExtra({});
      log(true, `Mở kiện ${r.parcel.row.fulfillmentCode} (đơn ${r.parcel.row.orderCode})`);
      setTimeout(() => skuRef.current?.focus(), 0);
    } catch (e) {
      log(false, errText(e, "Không tìm thấy kiện"));
    } finally { setCode(""); }
  }

  function scanItem() {
    const c = sku.trim().toLowerCase();
    setSku("");
    if (!c || !cur) return;
    const line = cur.parcel.lines.find((l) => l.sku.toLowerCase() === c || l.barcode?.toLowerCase() === c);
    if (!line) { setExtra((x) => ({ ...x, [c]: (x[c] ?? 0) + 1 })); log(false, `Mã ${c} không có trong kiện`); return; }
    const k = line.sku;
    const n = (got[k] ?? 0) + 1;
    setGot((x) => ({ ...x, [k]: n }));
    log(n <= line.quantity, n <= line.quantity ? `${line.sku}: ${n}/${line.quantity}` : `${line.sku}: thừa (${n}/${line.quantity})`);
  }

  function reset() { setCur(null); setGot({}); setExtra({}); setCode(""); setSku(""); parcelRef.current?.focus(); }

  const allOk = cur && cur.parcel.lines.every((l) => (got[l.sku] ?? 0) === l.quantity) && Object.keys(extra).length === 0;
  return (
    <main className="space-y-4">
      <PageHeader title="Quét kiểm hàng" subtitle="Quét mã vận đơn / mã kiện để mở kiện, rồi quét từng sản phẩm (mã vạch hoặc SKU) để đối chiếu."
        actions={<button type="button" className={btnGhost} onClick={reset}>Xóa & quét tiếp</button>} />
      <Card title="Quét">
        <div className="grid gap-3 md:grid-cols-2">
          <label className="block text-sm"><span className="mb-1 block font-medium">Vận đơn / kiện hàng</span>
            <div className="relative"><ScanLine className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
              <input ref={parcelRef} autoFocus className={`${inputCls} pl-8 font-mono`} placeholder="Quét/nhập mã vận đơn, mã kiện hàng, mã đơn" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void openParcel(); } }} />
            </div>
            <span className="mt-1 block text-xs text-[var(--text-secondary)]">Nhấn Enter để mở kiện</span>
          </label>
          <label className="block text-sm"><span className="mb-1 block font-medium">Sản phẩm</span>
            <input ref={skuRef} disabled={!cur} className={`${inputCls} font-mono`} placeholder="Quét/nhập mã vạch hoặc SKU" value={sku} onChange={(e) => setSku(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); scanItem(); } }} />
            <span className="mt-1 block text-xs text-[var(--text-secondary)]">Nhấn Enter để thêm sản phẩm đã quét</span>
          </label>
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Quét hiện tại">
          {!cur ? <p className="py-10 text-center text-sm text-[var(--text-secondary)]">Chưa có thông tin kiện hàng. Quét mã vận đơn hoặc mã kiện để bắt đầu.</p> : (
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                <b className="font-mono">{cur.parcel.row.fulfillmentCode}</b> · đơn {cur.parcel.row.orderCode} · {cur.parcel.row.customerName}
                {cur.shipment && <ShipBadge status={cur.shipment.status} />}
              </div>
              <table className="w-full">
                <thead className="bg-slate-50"><tr><th className={thCls}>Sản phẩm</th><th className={`${thCls} text-right`}>Đã quét / cần</th></tr></thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {cur.parcel.lines.map((l) => {
                    const n = got[l.sku] ?? 0;
                    return <tr key={l.sku}><td className={tdCls}>{l.name}<div className="font-mono text-xs text-[var(--text-secondary)]">{l.sku}{l.barcode ? ` · ${l.barcode}` : ""}</div></td>
                      <td className={`${tdCls} text-right font-semibold ${n === l.quantity ? "text-green-700" : n > l.quantity ? "text-[var(--status-danger)]" : ""}`}>{n} / {l.quantity}</td></tr>;
                  })}
                  {Object.entries(extra).map(([k, n]) => <tr key={k}><td className={`${tdCls} text-[var(--status-danger)]`}>Không thuộc kiện: <span className="font-mono">{k}</span></td><td className={`${tdCls} text-right text-[var(--status-danger)]`}>{n}</td></tr>)}
                </tbody>
              </table>
              {allOk && <p className="mt-3 flex items-center gap-1 text-sm font-medium text-green-700"><CheckCircle2 className="h-4 w-4" /> Kiện đủ hàng, đúng sản phẩm.</p>}
            </div>
          )}
        </Card>
        <Card title="Lịch sử quét">
          {hist.length === 0 ? <p className="py-10 text-center text-sm text-[var(--text-secondary)]">Lịch sử quét kiểm hàng sẽ hiện ở đây.</p> : (
            <ul className="divide-y divide-[var(--border-subtle)] text-sm">
              {hist.map((h, i) => <li key={i} className="flex gap-3 py-1.5"><span className="w-28 shrink-0 text-xs text-[var(--text-secondary)]">{formatDateTime(h.at)}</span><span className={h.ok ? "" : "text-[var(--status-danger)]"}>{h.text}</span></li>)}
            </ul>
          )}
        </Card>
      </div>
    </main>
  );
}
