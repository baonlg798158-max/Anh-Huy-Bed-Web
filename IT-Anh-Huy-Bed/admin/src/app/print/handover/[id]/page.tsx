"use client";

import { use, useEffect, useState } from "react";
import { formatDateTime, formatVnd } from "@/lib/format";
import { opsApi } from "@/lib/ops-api";
import { shippingApi, type HandoverView } from "@/lib/shipping-api";

/** Handover note (A4) listing every parcel given to the carrier, for both sides to sign. */
export default function PrintHandoverPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [v, setV] = useState<HandoverView | null>(null);
  const [store, setStore] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([shippingApi.handoverView(Number(id)), opsApi.settings().catch(() => ({}))])
      .then(([h, s]) => { setV(h); setStore(s as Record<string, string>); })
      .catch(() => setError("Không tải được biên bản. Hãy đăng nhập Admin rồi mở lại."));
  }, [id]);
  useEffect(() => { if (v) setTimeout(() => window.print(), 300); }, [v]);

  if (error) return <p className="p-8 text-sm">{error}</p>;
  if (!v) return <p className="p-8 text-sm">Đang chuẩn bị bản in...</p>;
  const h = v.handover;
  return (
    <main className="mx-auto max-w-[800px] bg-white p-8 text-[13px] text-black print:p-0">
      <style>{`@page { size: A4 portrait; margin: 12mm } @media print { .no-print { display: none } }`}</style>
      <header className="flex items-start justify-between border-b border-black pb-2">
        <div><div className="text-base font-bold">{store["store.name"] || "Ánh Huy Bed"}</div>{store["store.address"] && <div>{store["store.address"]}</div>}</div>
        <div className="text-right"><div className="font-mono font-semibold">{h.code}</div><div>{formatDateTime(h.createdAt)}</div></div>
      </header>
      <h1 className="mt-4 text-center text-lg font-bold uppercase">Biên bản bàn giao hàng</h1>
      <p className="mt-2 text-center">Đơn vị vận chuyển: <b>{h.carrierName}</b> · Số kiện: <b>{h.parcels}</b> · Tổng thu hộ: <b>{formatVnd(h.codVnd)}</b></p>
      {h.note && <p className="text-center">Ghi chú: {h.note}</p>}
      <table className="mt-4 w-full border-collapse border border-black">
        <thead><tr className="bg-gray-100 text-left">
          <th className="border border-black px-2 py-1">#</th><th className="border border-black px-2 py-1">Mã vận đơn</th><th className="border border-black px-2 py-1">Mã đơn</th>
          <th className="border border-black px-2 py-1">Người nhận</th><th className="border border-black px-2 py-1 text-right">COD</th>
        </tr></thead>
        <tbody>
          {v.shipments.map((s, i) => (
            <tr key={s.id}>
              <td className="border border-black px-2 py-1">{i + 1}</td>
              <td className="border border-black px-2 py-1 font-mono">{s.trackingNumber ?? "—"}</td>
              <td className="border border-black px-2 py-1 font-mono">{s.orderCode}</td>
              <td className="border border-black px-2 py-1">{s.customerName} · {s.customerPhone}</td>
              <td className="border border-black px-2 py-1 text-right">{formatVnd(s.codAmountVnd)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <section className="mt-10 grid grid-cols-2 text-center">
        <div><b>Bên giao (cửa hàng)</b><div className="text-[11px]">(Ký, ghi rõ họ tên)</div><div className="mt-12">{h.createdByName}</div></div>
        <div><b>Bên nhận (shipper)</b><div className="text-[11px]">(Ký, ghi rõ họ tên)</div></div>
      </section>
      <button type="button" onClick={() => window.print()} className="no-print mt-8 rounded border px-4 py-2">In lại</button>
    </main>
  );
}
