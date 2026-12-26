"use client";

import { useEffect, useState } from "react";
import { opsApi } from "@/lib/ops-api";
import { shippingApi, type PackView } from "@/lib/shipping-api";
import { parseTemplates, printCss, storeFrom } from "@/lib/print-templates";
import ShippingDoc from "@/components/print/ShippingDoc";
import { shippingFromPack } from "@/components/print/mappers";

/** Phiếu giao hàng (mỗi phiếu một trang) cho các phiếu đóng gói trong ?ids=1,2,3, theo Cấu hình mẫu in. */
export default function PrintShippingPage() {
  const [slips, setSlips] = useState<PackView[] | null>(null);
  const [carriers, setCarriers] = useState<Record<string, string>>({});
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ids = (new URLSearchParams(window.location.search).get("ids") ?? "").split(",").map(Number).filter((n) => n > 0).slice(0, 200);
    if (!ids.length) { setError("Không có phiếu nào để in."); return; }
    Promise.all([Promise.all(ids.map((id) => shippingApi.packView(id))), opsApi.carriers().catch(() => []), opsApi.settings().catch(() => ({}))])
      .then(([s, c, st]) => { setSlips(s); setCarriers(Object.fromEntries(c.map((x) => [x.code, x.name]))); setSettings(st as Record<string, string>); })
      .catch(() => setError("Không tải được phiếu. Hãy đăng nhập Admin rồi mở lại."));
  }, []);
  useEffect(() => { if (slips) setTimeout(() => window.print(), 400); }, [slips]);

  if (error) return <p className="p-8 text-sm">{error}</p>;
  if (!slips) return <p className="p-8 text-sm">Đang chuẩn bị bản in...</p>;
  const t = parseTemplates(settings["print.templates"]).shipping;
  const store = storeFrom(settings);
  return (
    <div className="min-h-screen bg-gray-100 py-2 print:bg-white print:py-0">
      <style>{printCss(t.size)}</style>
      <div className="no-print mx-auto flex max-w-[800px] justify-end px-4 py-2 text-sm">
        <button type="button" onClick={() => window.print()} className="rounded border border-gray-400 bg-white px-4 py-1.5">In lại ({slips.length} phiếu)</button>
      </div>
      {slips.map((v) => (
        <ShippingDoc key={v.row.fulfillmentId ?? v.row.orderId} t={t} store={store} d={shippingFromPack(v, carriers[v.row.carrierCode ?? ""] ?? null)} />
      ))}
    </div>
  );
}
