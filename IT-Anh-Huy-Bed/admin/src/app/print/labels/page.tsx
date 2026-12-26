"use client";

import { useEffect, useState } from "react";
import Barcode from "@/components/catalog/Barcode";
import { formatVnd } from "@/lib/format";
import { productFileApi, type LabelItem } from "@/lib/product-file-api";

const SIZES: Record<string, { page: string; cell: string; grid: boolean }> = {
  "50x30": { page: "@page { size: 50mm 30mm; margin: 0 }", cell: "width:50mm;height:30mm;padding:1.5mm 2mm", grid: false },
  "40x25": { page: "@page { size: 40mm 25mm; margin: 0 }", cell: "width:40mm;height:25mm;padding:1mm 1.5mm", grid: false },
  a4: { page: "@page { size: A4 portrait; margin: 10mm 7mm }", cell: "width:65mm;height:27.7mm;padding:1.5mm 3mm", grid: true },
};

/** Barcode labels for ?items=variantId:qty,...&size=50x30|40x25|a4&price=1 */
export default function PrintLabelsPage() {
  const [labels, setLabels] = useState<LabelItem[] | null>(null);
  const [size, setSize] = useState("50x30");
  const [price, setPrice] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const s = sp.get("size") ?? "50x30";
    setSize(SIZES[s] ? s : "50x30");
    setPrice(sp.get("price") !== "0");
    const pairs = (sp.get("items") ?? "").split(",").map((p) => p.split(":").map(Number)).filter(([id, q]) => id > 0 && q > 0);
    if (!pairs.length) { setError("Không có tem nào để in."); return; }
    productFileApi.labels(pairs.map(([id]) => id))
      .then((items) => {
        const byId = new Map(items.map((i) => [i.variantId, i]));
        const out: LabelItem[] = [];
        for (const [id, q] of pairs) { const it = byId.get(id); if (it) for (let k = 0; k < Math.min(q, 999) && out.length < 2000; k++) out.push(it); }
        setLabels(out);
      })
      .catch(() => setError("Không tải được dữ liệu tem. Hãy đăng nhập Admin rồi mở lại."));
  }, []);
  useEffect(() => { if (labels?.length) setTimeout(() => window.print(), 400); }, [labels]);

  if (error) return <p className="p-8 text-sm">{error}</p>;
  if (!labels) return <p className="p-8 text-sm">Đang chuẩn bị tem...</p>;
  const cfg = SIZES[size];
  const small = size === "40x25";
  return (
    <div className="bg-white text-black">
      <style>{`${cfg.page} html,body{margin:0;background:#fff} .lbl{${cfg.cell};box-sizing:border-box;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;line-height:1.15}
        ${cfg.grid ? ".sheet{display:grid;grid-template-columns:repeat(3,65mm);grid-auto-rows:27.7mm} .lbl{break-inside:avoid}" : ".lbl{break-after:page}"}
        @media screen { .sheet{gap:4px;padding:12px;background:#eee;${cfg.grid ? "" : "display:flex;flex-wrap:wrap"}} .lbl{background:#fff;outline:1px dashed #bbb} }`}</style>
      <div className="sheet">
        {labels.map((l, i) => {
          const code = l.barcode ?? l.sku;
          const sub = [l.sizeLabel, l.colorLabel, l.thicknessLabel].filter(Boolean).join(" · ");
          return (
            <div key={i} className="lbl">
              <div style={{ fontSize: small ? "7pt" : "8pt", fontWeight: 700, width: "100%", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{l.productName}</div>
              {sub && <div style={{ fontSize: small ? "6pt" : "7pt", width: "100%", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{sub}</div>}
              <Barcode code={code} className={small ? "h-[8mm] w-full" : "h-[10mm] w-full"} height={40} />
              <div style={{ fontSize: small ? "6pt" : "7pt", fontFamily: "monospace", letterSpacing: "0.5px" }}>{code}</div>
              {price && <div style={{ fontSize: small ? "8pt" : "9.5pt", fontWeight: 700 }}>{formatVnd(l.priceVnd)}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
