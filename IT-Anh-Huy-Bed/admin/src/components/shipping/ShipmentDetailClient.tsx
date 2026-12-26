"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ExternalLink } from "lucide-react";
import ShipBadge from "@/components/shipping/ShipBadge";
import { Card, Field, Loading, Notice, btnGhost, btnPrimary, errText, inputCls } from "@/components/ui/kit";
import { formatDateTime, formatVnd } from "@/lib/format";
import { SHIPMENT_LABELS, shippingApi, type ShipmentView } from "@/lib/shipping-api";
import { safeHref } from "@/lib/safe-url";

const ACTION_LABEL: Record<string, string> = {
  OUT_FOR_DELIVERY: "Đang giao", DELIVERED: "Giao thành công", FAILED_DELIVERY: "Giao không thành công", RETURNING: "Chuyển hoàn", RETURNED: "Đã nhận hàng hoàn",
};

export default function ShipmentDetailClient({ shipmentId }: { shipmentId: number }) {
  const [v, setV] = useState<ShipmentView | null>(null);
  const [tracking, setTracking] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    shippingApi.shipment(shipmentId).then((x) => { setV(x); setTracking(x.shipment.trackingNumber ?? ""); })
      .catch((e) => setMsg({ ok: false, text: errText(e, "Không tải được vận đơn.") }));
  }, [shipmentId]);

  async function update(status?: string) {
    setBusy(true);
    try {
      const x = await shippingApi.updateShipment(shipmentId, { status, trackingNumber: tracking.trim() || undefined, note: note.trim() || undefined });
      setV(x);
      setNote("");
      setMsg({ ok: true, text: status ? `Đã cập nhật: ${SHIPMENT_LABELS[status]}.${status === "DELIVERED" ? " Đơn hàng đã chuyển sang Hoàn thành." : status === "RETURNED" ? " Đơn đã hủy và hàng được trả lại tồn kho." : ""}` : "Đã lưu mã vận đơn." });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không cập nhật được.") });
    } finally {
      setBusy(false);
    }
  }

  if (!v) return msg ? <Notice msg={msg} /> : <Loading />;
  const s = v.shipment;
  return (
    <main className="space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <Link href="/shipping/shipments" aria-label="Quay lại" className="inline-flex h-9 w-9 items-center justify-center rounded ring-1 ring-[var(--border-subtle)] hover:bg-slate-50"><ArrowLeft className="h-4 w-4" aria-hidden="true" /></Link>
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold">Vận đơn {s.trackingNumber ?? `#${s.id}`} <ShipBadge status={s.status} /></h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {s.carrierName} · Đơn <Link href={`/orders/${s.orderId}`} className="text-[var(--brand-primary)] hover:underline">{s.orderCode}</Link>
            {s.handoverCode && <> · Bàn giao {s.handoverCode}</>}
            {s.trackingUrl && <> · <a href={safeHref(s.trackingUrl)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-[var(--brand-primary)] hover:underline">Tra cứu trên web ĐVVC <ExternalLink className="h-3 w-3" aria-hidden="true" /></a></>}
          </p>
        </div>
      </header>
      <Notice msg={msg} />
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <Card title="Người nhận">
            <p className="font-medium">{s.customerName} · {s.customerPhone}</p>
            <p className="text-sm text-[var(--text-secondary)]">{s.shippingAddress}</p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <dt className="text-[var(--text-secondary)]">Thu hộ (COD)</dt><dd className="text-right font-semibold tabular-nums">{formatVnd(s.codAmountVnd)}</dd>
              <dt className="text-[var(--text-secondary)]">Phí giao</dt><dd className="text-right tabular-nums">{formatVnd(s.shippingFeeVnd)}</dd>
              {s.codSettledAt && <><dt className="text-[var(--text-secondary)]">Đối soát</dt><dd className="text-right">{formatDateTime(s.codSettledAt)}{s.codSettleRef ? ` · ${s.codSettleRef}` : ""}</dd></>}
            </dl>
          </Card>
          <Card title="Hành trình">
            {v.events.length === 0 ? <p className="text-sm text-[var(--text-secondary)]">Chưa có cập nhật.</p> : (
              <ol className="space-y-3 border-l-2 border-[var(--border-subtle)] pl-4">
                {v.events.map((e, i) => (
                  <li key={i} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-[var(--brand-primary)]" aria-hidden="true" />
                    <div className="text-sm font-medium">{e.statusLabel}</div>
                    {e.description && e.description !== e.statusLabel && <div className="text-sm text-[var(--text-secondary)]">{e.description}</div>}
                    <div className="text-xs text-[var(--text-secondary)]">{formatDateTime(e.occurredAt)}</div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
        <div className="lg:col-span-2">
          <Card title="Cập nhật">
            <div className="space-y-3">
              <Field label="Mã vận đơn">
                <div className="flex gap-2">
                  <input className={`${inputCls} font-mono`} value={tracking} onChange={(e) => setTracking(e.target.value)} maxLength={80} />
                  <button type="button" className={btnGhost} disabled={busy || tracking.trim() === (s.trackingNumber ?? "")} onClick={() => void update()}>Lưu</button>
                </div>
              </Field>
              {v.nextStatuses.length > 0 ? (
                <>
                  <Field label="Ghi chú (bắt buộc khi giao không thành công)">
                    <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Khách hẹn giao lại, không nghe máy…" />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    {v.nextStatuses.map((st) => (
                      <button key={st} type="button" disabled={busy} onClick={() => void update(st)}
                        className={st === "DELIVERED" ? btnPrimary : btnGhost}>{ACTION_LABEL[st] ?? SHIPMENT_LABELS[st]}</button>
                    ))}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">Giao thành công sẽ chuyển đơn sang Hoàn thành. Đã nhận hàng hoàn sẽ hủy đơn và trả hàng về tồn kho.</p>
                </>
              ) : (
                <p className="text-sm text-[var(--text-secondary)]">{s.status === "PENDING" ? "Kiện đang chờ bàn giao cho shipper (trang Đóng gói, bước 3)." : "Vận đơn đã kết thúc."}</p>
              )}
            </div>
          </Card>
        </div>
      </div>
    </main>
  );
}
