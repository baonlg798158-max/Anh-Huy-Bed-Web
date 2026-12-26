"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PackageCheck, Truck } from "lucide-react";
import ShipBadge from "@/components/shipping/ShipBadge";
import { formatDateTime, formatVnd } from "@/lib/format";
import { shippingApi, type OrderShipping } from "@/lib/shipping-api";

const PACK_LABEL: Record<string, string> = { PICKING: "Đang soạn", PACKED: "Đã đóng gói, chờ bàn giao", HANDED_OVER: "Đã bàn giao" };

/** Packing and shipments of one order, with links to the packing screen. */
export default function OrderShippingPanel({ orderId, orderStatus, reloadKey }: { orderId: number; orderStatus: string; reloadKey?: unknown }) {
  const [d, setD] = useState<OrderShipping | null>(null);
  useEffect(() => { shippingApi.orderShipping(orderId).then(setD).catch(() => setD({ fulfillments: [], shipments: [] })); }, [orderId, reloadKey]);
  if (!d) return null;
  const active = d.fulfillments.find((f) => f.fulfillmentStatus === "PICKING" || f.fulfillmentStatus === "PACKED");
  const canStart = ["CONFIRMED", "PROCESSING"].includes(orderStatus) && d.fulfillments.length === 0;

  return (
    <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
        <h2 className="flex items-center gap-2 text-base font-semibold"><Truck className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" /> Đóng gói & giao hàng</h2>
        {canStart && <Link href="/shipping/packing" className="text-sm text-[var(--brand-primary)] hover:underline">Đến hàng chờ đóng gói</Link>}
      </div>
      {d.fulfillments.length === 0 && d.shipments.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--text-secondary)]">
          {canStart ? "Đơn đã xác nhận, đang chờ soạn hàng. Vào Đóng gói & vận chuyển để bắt đầu soạn và quét mã." : orderStatus === "PENDING_CONFIRMATION" ? "Xác nhận đơn trước, sau đó đơn sẽ vào hàng chờ đóng gói." : "Chưa có phiếu đóng gói."}
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          {active && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded bg-amber-50 px-3 py-2 text-sm ring-1 ring-amber-200">
              <span><b className="font-mono">{active.fulfillmentCode}</b> · {PACK_LABEL[active.fulfillmentStatus ?? ""] ?? active.fulfillmentStatus}</span>
              {active.fulfillmentStatus === "PICKING" ? (
                <Link href={`/shipping/packing/${active.fulfillmentId}`} className="inline-flex items-center gap-1 rounded bg-[var(--brand-primary)] px-2.5 py-1 text-xs font-medium text-white"><PackageCheck className="h-3.5 w-3.5" aria-hidden="true" /> Quét & đóng gói</Link>
              ) : (
                <Link href="/shipping/packing?step=PACKED" className="text-xs text-[var(--brand-primary)] hover:underline">In phiếu / bàn giao</Link>
              )}
            </div>
          )}
          {d.shipments.map((s) => (
            <div key={s.id} className="rounded px-3 py-2 text-sm ring-1 ring-[var(--border-subtle)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/shipping/shipments/${s.id}`} className="font-mono font-semibold text-[var(--brand-primary)] hover:underline">{s.trackingNumber ?? `Vận đơn #${s.id}`}</Link>
                <ShipBadge status={s.status} />
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                {s.carrierName}{s.fulfillmentCode ? ` · ${s.fulfillmentCode}` : ""} · COD {formatVnd(s.codAmountVnd)}
                {s.codAmountVnd > 0 && s.status === "DELIVERED" ? (s.codSettledAt ? " (đã đối soát)" : " (chờ đối soát)") : ""} · cập nhật {formatDateTime(s.updatedAt)}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
