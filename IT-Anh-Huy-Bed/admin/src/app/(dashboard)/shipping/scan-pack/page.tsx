"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PackageCheck, ScanLine } from "lucide-react";
import { Card, Field, PageHeader, btnGhost, btnPrimary, errText, inputCls } from "@/components/ui/kit";
import { formatDateTime, formatVnd } from "@/lib/format";
import { opsApi, type Carrier } from "@/lib/ops-api";
import { shippingApi, type ScanResult } from "@/lib/shipping-api";

interface Hist { at: string; code: string; ok: boolean; text: string }

/** Sapo "Quét đóng gói": scan a parcel / order / tracking code and confirm it packed in one step. */
export default function ScanPackPage() {
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [carrier, setCarrier] = useState("");
  const [code, setCode] = useState("");
  const [cur, setCur] = useState<ScanResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [hist, setHist] = useState<Hist[]>([]);
  const [packed, setPacked] = useState(0);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    opsApi.carriers().then((c) => { const a = c.filter((x) => x.active); setCarriers(a); setCarrier(a.find((x) => x.code !== "SELF")?.code ?? a[0]?.code ?? ""); }).catch(() => undefined);
    ref.current?.focus();
  }, []);

  const log = (h: Omit<Hist, "at">) => setHist((x) => [{ ...h, at: new Date().toISOString() }, ...x].slice(0, 50));

  async function scan() {
    const c = code.trim();
    if (!c || busy) return;
    setBusy(true);
    try {
      // Scanning the same code twice confirms it.
      if (cur && [cur.parcel.row.fulfillmentCode, cur.parcel.row.orderCode, cur.shipment?.trackingNumber].some((x) => x && x.toUpperCase() === c.toUpperCase())) {
        await confirm();
        return;
      }
      const r = await shippingApi.lookup(c);
      setCur(r);
      if (r.parcel.row.fulfillmentStatus !== "PICKING") log({ code: c, ok: false, text: `${r.parcel.row.fulfillmentCode} đã đóng gói trước đó` });
      if (r.parcel.row.carrierCode) setCarrier(r.parcel.row.carrierCode);
    } catch (e) {
      setCur(null);
      log({ code: c, ok: false, text: errText(e, "Không tìm thấy mã") });
    } finally {
      setCode("");
      setBusy(false);
      ref.current?.focus();
    }
  }

  async function confirm() {
    if (!cur || cur.parcel.row.fulfillmentStatus !== "PICKING" || !cur.parcel.row.fulfillmentId) return;
    setBusy(true);
    const row = cur.parcel.row;
    try {
      const ex = await opsApi.orderExtras(row.orderId).catch(() => null);
      const cod = ex?.delivery?.plannedCodVnd != null ? Math.min(ex.delivery.plannedCodVnd, row.dueVnd) : row.dueVnd;
      await shippingApi.pack(row.fulfillmentId!, { scanned: {}, skipScan: true, carrierCode: carrier, codAmountVnd: cod, weightG: ex?.delivery?.weightG ?? undefined });
      setPacked((n) => n + 1);
      log({ code: row.fulfillmentCode ?? row.orderCode, ok: true, text: `Đã đóng gói ${row.fulfillmentCode} · đơn ${row.orderCode} · COD ${formatVnd(cod)}` });
      setCur(null);
    } catch (e) {
      log({ code: row.fulfillmentCode ?? row.orderCode, ok: false, text: errText(e, "Không đóng gói được") });
    } finally {
      setBusy(false);
      ref.current?.focus();
    }
  }

  const row = cur?.parcel.row;
  return (
    <main className="space-y-4">
      <PageHeader title="Quét đóng gói" subtitle="Quét mã kiện / mã vận đơn / mã đơn để xem, quét lại lần 2 hoặc bấm Enter để xác nhận đã đóng gói."
        actions={<><button type="button" className={btnGhost} onClick={() => { setCur(null); setCode(""); ref.current?.focus(); }}>Xóa & quét tiếp</button><Link href="/shipping/packing?step=PACKED" className={btnGhost}>Tạo biên bản bàn giao</Link></>} />
      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <div className="space-y-4">
          <Card title="Quét">
            <div className="space-y-3">
              <Field label="Đơn vị vận chuyển">
                <select className={inputCls} value={carrier} onChange={(e) => setCarrier(e.target.value)}>
                  {carriers.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Mã kiện hàng / Mã vận đơn / Mã đơn hàng">
                <div className="relative">
                  <ScanLine className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                  <input ref={ref} className={`${inputCls} pl-8 font-mono`} placeholder="Quét hoặc nhập mã" value={code} onChange={(e) => setCode(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (!code.trim() && cur) void confirm(); else void scan(); } }} />
                </div>
              </Field>
              <button type="button" className={`${btnPrimary} w-full`} disabled={busy || !row || row.fulfillmentStatus !== "PICKING"} onClick={() => void confirm()}>
                <PackageCheck className="h-4 w-4" aria-hidden="true" /> Xác nhận đóng gói (Enter)
              </button>
            </div>
          </Card>
          <Card title="Đã đóng gói trong phiên này"><div className="rounded bg-[var(--bg-page)] py-4 text-center text-3xl font-semibold">{packed}</div></Card>
        </div>
        <div className="space-y-4">
          {row && (
            <Card title={`Kiện ${row.fulfillmentCode} · đơn ${row.orderCode}`}>
              <p className="text-sm">{row.customerName} · {row.customerPhone}</p>
              <p className="text-sm text-[var(--text-secondary)]">{row.shippingAddress}</p>
              <ul className="mt-3 divide-y divide-[var(--border-subtle)] text-sm">
                {cur!.parcel.lines.map((l) => <li key={`${l.variantId}-${l.sku}`} className="flex justify-between py-1.5"><span>{l.name}<span className="ml-2 font-mono text-xs text-[var(--text-secondary)]">{l.sku}</span></span><b>× {l.quantity}</b></li>)}
              </ul>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>Còn phải thu: <b>{formatVnd(row.dueVnd)}</b></span>
                {row.fulfillmentStatus === "PICKING"
                  ? <Link href={`/shipping/packing/${row.fulfillmentId}`} className="text-[var(--brand-primary)] hover:underline">Quét từng sản phẩm thay vì xác nhận nhanh</Link>
                  : <span className="text-[var(--text-secondary)]">Kiện đã đóng gói</span>}
              </div>
            </Card>
          )}
          <Card title="Lịch sử quét">
            {hist.length === 0 ? <p className="py-8 text-center text-sm text-[var(--text-secondary)]">Chưa có thông tin lịch sử. Lịch sử quét đóng gói sẽ hiện ở đây.</p> : (
              <ul className="divide-y divide-[var(--border-subtle)] text-sm">
                {hist.map((h, i) => <li key={i} className="flex gap-3 py-1.5"><span className="w-28 shrink-0 text-xs text-[var(--text-secondary)]">{formatDateTime(h.at)}</span><span className={h.ok ? "text-green-700" : "text-[var(--status-danger)]"}>{h.text}</span></li>)}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </main>
  );
}
