"use client";

import { use, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { adminApi } from "@/lib/admin-api";
import type { OrderDetailDto } from "@/lib/types";
import { CHANNEL_LABELS, opsApi, type Channel, type OrderExtras } from "@/lib/ops-api";
import { parseTemplates, printCss, storeFrom, type PaperSize } from "@/lib/print-templates";
import InvoiceDoc from "@/components/print/InvoiceDoc";
import ShippingDoc from "@/components/print/ShippingDoc";
import { invoiceFromOrder, shippingFromOrder } from "@/components/print/mappers";

const SIZES: PaperSize[] = ["A4", "A5", "K80", "K57"];

/** In hóa đơn bán hàng (type=order) hoặc phiếu giao hàng (type=delivery) theo Cấu hình mẫu in. ?size= để đổi khổ cho lần in này. */
export default function PrintOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const sp = useSearchParams();
  const type = sp.get("type") === "delivery" ? "delivery" : "order";
  const sizeParam = sp.get("size") as PaperSize | null;
  const [order, setOrder] = useState<OrderDetailDto | null>(null);
  const [x, setX] = useState<OrderExtras | null>(null);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [carriers, setCarriers] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([adminApi.getOrder(Number(id)), opsApi.orderExtras(Number(id)), opsApi.settings().catch(() => ({})), opsApi.carriers().catch(() => [])])
      .then(([o, e, s, c]) => {
        setOrder(o); setX(e); setSettings(s as Record<string, string>);
        setCarriers(Object.fromEntries(c.map((v) => [v.code, v.name])));
      })
      .catch(() => setError("Không tải được đơn. Hãy đăng nhập Admin rồi mở lại."));
  }, [id]);

  useEffect(() => {
    if (order && x) setTimeout(() => window.print(), 400);
  }, [order, x]);

  if (error) return <p className="p-8 text-sm">{error}</p>;
  if (!order || !x) return <p className="p-8 text-sm">Đang chuẩn bị bản in...</p>;

  const all = parseTemplates(settings["print.templates"]);
  const base = type === "delivery" ? all.shipping : all.invoice;
  const t = sizeParam && SIZES.includes(sizeParam) ? { ...base, size: sizeParam } : base;
  const store = storeFrom(settings);
  const carrierName = order.carrierCode ? carriers[order.carrierCode] ?? order.carrierCode : null;

  return (
    <div className="min-h-screen bg-gray-100 py-2 print:bg-white print:py-0">
      <style>{printCss(t.size)}</style>
      <Toolbar />
      {type === "delivery"
        ? <ShippingDoc t={t} store={store} d={shippingFromOrder(order, x, carrierName)} />
        : <InvoiceDoc t={t} store={store} d={invoiceFromOrder(order, x, CHANNEL_LABELS[order.channel as Channel] ?? order.channel, carrierName)} />}
    </div>
  );
}

function Toolbar() {
  return (
    <div className="no-print mx-auto flex max-w-[800px] items-center justify-between gap-2 px-4 py-2 text-sm">
      <span className="text-gray-600">Đổi mẫu và khổ giấy ở Cấu hình → Cấu hình mẫu in.</span>
      <button type="button" onClick={() => window.print()} className="rounded border border-gray-400 bg-white px-4 py-1.5">In lại</button>
    </div>
  );
}
