"use client";

import { useEffect, useState } from "react";
import { Printer, Trash2 } from "lucide-react";
import VariantPicker from "@/components/stock/VariantPicker";
import Barcode from "@/components/catalog/Barcode";
import { Card, Field, PageHeader, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";
import { formatVnd } from "@/lib/format";
import { productFileApi, type LabelItem } from "@/lib/product-file-api";
import { stockApi } from "@/lib/stock-api";

const LABEL_SIZES = [
  { value: "50x30", label: "Cuộn tem 50 × 30 mm" },
  { value: "40x25", label: "Cuộn tem 40 × 25 mm" },
  { value: "a4", label: "Giấy A4 (3 × 10 tem)" },
];

interface Row { item: LabelItem; qty: number }

/** Pick variants and how many labels each, then open the print page. Prefill with ?po=ID (purchase order) or ?ids=1,2. */
export default function LabelsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [size, setSize] = useState("50x30");
  const [showPrice, setShowPrice] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<string | null>(null);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const po = Number(sp.get("po"));
    const ids = (sp.get("ids") ?? "").split(",").map(Number).filter((n) => n > 0);
    async function load() {
      let qty = new Map<number, number>();
      if (po > 0) {
        const d = await stockApi.purchase(po);
        for (const l of d.lines) qty.set(l.variantId, (qty.get(l.variantId) ?? 0) + l.quantity);
        setSource(`Phiếu nhập ${d.summary.code}`);
      } else if (ids.length) qty = new Map(ids.map((id) => [id, 1]));
      if (!qty.size) return;
      const items = await productFileApi.labels([...qty.keys()]);
      setRows(items.map((item) => ({ item, qty: Math.max(1, qty.get(item.variantId) ?? 1) })));
    }
    load().catch((e) => setError(errText(e, "Không tải được sản phẩm để in tem.")));
  }, []);

  function add(item: LabelItem) {
    setRows((r) => {
      const i = r.findIndex((x) => x.item.variantId === item.variantId);
      if (i >= 0) return r.map((x, j) => (j === i ? { ...x, qty: x.qty + 1 } : x));
      return [...r, { item, qty: 1 }];
    });
  }

  const total = rows.reduce((s, r) => s + r.qty, 0);

  function print() {
    const items = rows.filter((r) => r.qty > 0).map((r) => `${r.item.variantId}:${r.qty}`).join(",");
    window.open(`/print/labels?items=${items}&size=${size}&price=${showPrice ? 1 : 0}`, "_blank");
  }

  return (
    <main className="space-y-5">
      <PageHeader
        title="In tem mã vạch"
        subtitle={source ? `Lấy từ ${source}. Có thể thêm bớt sản phẩm trước khi in.` : "Chọn sản phẩm và số tem cần in. Sản phẩm chưa có mã vạch sẽ in theo SKU."}
        actions={<button type="button" className={btnPrimary} disabled={!total || total > 2000} onClick={print}><Printer className="h-4 w-4" aria-hidden="true" /> In {total} tem</button>}
      />
      {error && <p className="text-sm text-[var(--danger,#b42318)]">{error}</p>}
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <Card title="Sản phẩm cần in">
          <VariantPicker
            onPick={(v) => add({ variantId: v.variantId, productName: v.productName, sku: v.sku, barcode: v.barcode, sizeLabel: v.sizeLabel, colorLabel: v.colorLabel, thicknessLabel: v.thicknessLabel, priceVnd: v.priceVnd })}
          />
          {rows.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--text-secondary)]">Chưa có sản phẩm. Quét mã vạch hoặc gõ tên để thêm.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full">
                <thead><tr><th className={thCls}>Sản phẩm</th><th className={thCls}>Mã in</th><th className={`${thCls} text-right`}>Giá</th><th className={`${thCls} text-right`}>Số tem</th><th className={thCls} /></tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={r.item.variantId} className="border-t border-[var(--border-subtle)]">
                      <td className={tdCls}>
                        <div className="font-medium">{r.item.productName}</div>
                        <div className="text-xs text-[var(--text-secondary)]">{[r.item.sku, r.item.sizeLabel, r.item.colorLabel, r.item.thicknessLabel].filter(Boolean).join(" · ")}</div>
                      </td>
                      <td className={`${tdCls} font-mono text-xs`}>{r.item.barcode ?? r.item.sku}</td>
                      <td className={`${tdCls} text-right`}>{formatVnd(r.item.priceVnd)}</td>
                      <td className={`${tdCls} text-right`}>
                        <input
                          aria-label={`Số tem ${r.item.sku}`}
                          type="number" min={0} max={999}
                          className={`${inputCls} w-20! text-right`}
                          value={r.qty}
                          onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, qty: Math.max(0, Math.min(999, Number(e.target.value) || 0)) } : x)))}
                        />
                      </td>
                      <td className={tdCls}>
                        <button type="button" className={btnGhost} aria-label={`Bỏ ${r.item.sku}`} onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <div className="space-y-5">
          <Card title="Mẫu tem">
            <div className="space-y-3">
              <Field label="Khổ giấy">
                <select className={inputCls} value={size} onChange={(e) => setSize(e.target.value)}>
                  {LABEL_SIZES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={showPrice} onChange={(e) => setShowPrice(e.target.checked)} /> In giá bán
              </label>
              {rows[0] && (
                <div className="rounded border border-dashed border-[var(--border-subtle)] bg-white p-2 text-center text-black">
                  <div className="truncate text-xs font-semibold">{rows[0].item.productName}</div>
                  <div className="truncate text-[10px]">{[rows[0].item.sizeLabel, rows[0].item.colorLabel, rows[0].item.thicknessLabel].filter(Boolean).join(" · ")}</div>
                  <Barcode code={rows[0].item.barcode ?? rows[0].item.sku} className="mx-auto h-10 w-full" />
                  <div className="font-mono text-[10px]">{rows[0].item.barcode ?? rows[0].item.sku}</div>
                  {showPrice && <div className="text-sm font-bold">{formatVnd(rows[0].item.priceVnd)}</div>}
                </div>
              )}
              {total > 2000 && <p className="text-xs text-[var(--danger,#b42318)]">Tối đa 2.000 tem mỗi lần in.</p>}
            </div>
          </Card>
        </div>
      </div>
    </main>
  );
}
