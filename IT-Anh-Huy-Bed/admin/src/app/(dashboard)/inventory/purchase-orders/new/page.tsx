"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Trash2 } from "lucide-react";
import StockTabs from "@/components/stock/StockTabs";
import VariantPicker from "@/components/stock/VariantPicker";
import { Card, Field, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";
import { adminApi } from "@/lib/admin-api";
import { formatVnd } from "@/lib/format";
import type { VariantHit } from "@/lib/ops-api";
import { stockApi, type Supplier } from "@/lib/stock-api";
import { DatePicker } from "@/components/ux/DatePicker";
import type { Warehouse } from "@/lib/types";

interface Row {
  key: string;
  variantId: number;
  name: string;
  sku: string;
  quantity: number;
  unitCost: string;
  lotCode: string;
  expiresOn: string;
}

const num = (s: string) => Math.max(0, Number.parseInt(s.replace(/\D/g, "") || "0", 10));

export default function NewPurchasePage() {
  const router = useRouter();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [discount, setDiscount] = useState("");
  const [note, setNote] = useState("");
  const [expectedOn, setExpectedOn] = useState("");
  const [receiveNow, setReceiveNow] = useState(true);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    stockApi.suppliers(undefined, true).then((s) => { setSuppliers(s); if (s.length === 1) setSupplierId(String(s[0].id)); }).catch(() => undefined);
    adminApi.listWarehouses().then((w) => { setWarehouses(w); if (w.length > 0) setWarehouseId(String(w[0].id)); }).catch(() => undefined);
  }, []);

  function add(v: VariantHit) {
    setRows((r) => {
      const i = r.findIndex((x) => x.variantId === v.variantId && !x.lotCode);
      if (i >= 0) return r.map((x, j) => (j === i ? { ...x, quantity: x.quantity + 1 } : x));
      seq.current += 1;
      const label = [v.sizeLabel, v.colorLabel, v.thicknessLabel].filter(Boolean).join(" · ");
      return [...r, { key: `r${seq.current}`, variantId: v.variantId, name: `${v.productName}${label ? ` (${label})` : ""}`, sku: v.sku, quantity: 1, unitCost: "", lotCode: "", expiresOn: "" }];
    });
  }

  const update = (key: string, patch: Partial<Row>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const subtotal = useMemo(() => rows.reduce((s, r) => s + r.quantity * num(r.unitCost), 0), [rows]);
  const disc = Math.min(num(discount), subtotal);

  async function submit() {
    setMsg(null);
    if (!supplierId) return setMsg({ ok: false, text: "Chọn nhà cung cấp." });
    if (rows.length === 0) return setMsg({ ok: false, text: "Thêm ít nhất một sản phẩm." });
    if (rows.some((r) => r.unitCost.trim() === "")) return setMsg({ ok: false, text: "Nhập giá nhập cho mọi dòng." });
    setSaving(true);
    try {
      const po = await stockApi.createPurchase({
        supplierId: Number(supplierId),
        warehouseId: Number(warehouseId),
        discountVnd: disc,
        note: note.trim() || null,
        expectedOn: expectedOn || null,
        lines: rows.map((r) => ({ variantId: r.variantId, quantity: r.quantity, unitCostVnd: num(r.unitCost), lotCode: r.lotCode.trim() || null, expiresOn: r.expiresOn || null })),
      });
      if (receiveNow) await stockApi.receivePurchase(po.summary.id);
      router.push(`/inventory/purchase-orders/${po.summary.id}`);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tạo được phiếu nhập.") });
      setSaving(false);
    }
  }

  return (
    <main className="space-y-5">
      <Link href="/inventory/purchase-orders" className="inline-flex items-center gap-1 text-sm text-[var(--brand-primary)] hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Danh sách phiếu nhập
      </Link>
      <PageHeader title="Tạo phiếu nhập hàng" subtitle="Quét mã vạch hoặc gõ SKU để thêm sản phẩm. Giá vốn tính bình quân gia quyền khi nhập kho." />
      <StockTabs />
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <Card title="Sản phẩm nhập">
          <VariantPicker onPick={add} />
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead className="border-b border-[var(--border-subtle)]">
                <tr>
                  <th className={thCls}>Sản phẩm</th>
                  <th className={thCls}>SL</th>
                  <th className={thCls}>Giá nhập</th>
                  <th className={thCls}>Mã lô</th>
                  <th className={thCls}>Hạn dùng</th>
                  <th className={`${thCls} text-right`}>Thành tiền</th>
                  <th className={thCls}></th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={7} className="px-3 py-8 text-center text-sm text-[var(--text-secondary)]">Chưa có sản phẩm. Quét mã hoặc tìm ở ô phía trên.</td></tr>}
                {rows.map((r) => (
                  <tr key={r.key} className="border-b border-[var(--border-subtle)] last:border-0">
                    <td className={tdCls}><div className="font-medium">{r.name}</div><div className="text-xs text-[var(--text-secondary)]">{r.sku}</div></td>
                    <td className={tdCls}><input type="number" min={1} aria-label={`Số lượng ${r.sku}`} className={`${inputCls} w-20`} value={r.quantity} onChange={(e) => update(r.key, { quantity: Math.max(1, Number.parseInt(e.target.value, 10) || 1) })} /></td>
                    <td className={tdCls}><input inputMode="numeric" aria-label={`Giá nhập ${r.sku}`} className={`${inputCls} w-32`} value={r.unitCost ? Number(num(r.unitCost)).toLocaleString("vi-VN") : ""} onChange={(e) => update(r.key, { unitCost: e.target.value })} placeholder="0" /></td>
                    <td className={tdCls}><input aria-label={`Mã lô ${r.sku}`} className={`${inputCls} w-28`} value={r.lotCode} onChange={(e) => update(r.key, { lotCode: e.target.value.toUpperCase() })} placeholder="Không bắt buộc" /></td>
                    <td className={tdCls}><DatePicker aria-label={`Hạn dùng ${r.sku}`} clearable alignEnd className={`${inputCls} w-36`} value={r.expiresOn} onChange={(v) => update(r.key, { expiresOn: v })} /></td>
                    <td className={`${tdCls} text-right`}>{formatVnd(r.quantity * num(r.unitCost))}</td>
                    <td className={tdCls}><button type="button" aria-label={`Xóa ${r.sku}`} className="text-[var(--status-danger)]" onClick={() => setRows((x) => x.filter((y) => y.key !== r.key))}><Trash2 className="h-4 w-4" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <aside className="space-y-4">
          <Card title="Thông tin phiếu">
            <div className="space-y-3">
              <Field label="Nhà cung cấp *" hint={suppliers.length === 0 ? "Chưa có nhà cung cấp. Thêm ở tab Nhà cung cấp." : undefined}>
                <select className={inputCls} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                  <option value="">Chọn nhà cung cấp</option>
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </Field>
              <Field label="Nhập vào kho">
                <select className={inputCls} value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </Field>
              <Field label="Ngày hẹn hàng về"><DatePicker className={inputCls} aria-label="Ngày hẹn hàng về" clearable value={expectedOn} onChange={setExpectedOn} /></Field>
              <Field label="Chiết khấu (đ)"><input inputMode="numeric" className={inputCls} value={discount ? num(discount).toLocaleString("vi-VN") : ""} onChange={(e) => setDiscount(e.target.value)} placeholder="0" /></Field>
              <Field label="Ghi chú"><textarea className={`${inputCls} h-16 py-2`} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
              <dl className="space-y-1 border-t border-[var(--border-subtle)] pt-3 text-sm">
                <div className="flex justify-between"><dt>Tiền hàng</dt><dd>{formatVnd(subtotal)}</dd></div>
                <div className="flex justify-between"><dt>Chiết khấu</dt><dd>-{formatVnd(disc)}</dd></div>
                <div className="flex justify-between text-base font-semibold"><dt>Phải trả NCC</dt><dd>{formatVnd(subtotal - disc)}</dd></div>
              </dl>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={receiveNow} onChange={(e) => setReceiveNow(e.target.checked)} /> Hàng đã về, nhập kho luôn</label>
              <Notice msg={msg} />
              <button type="button" className={`${btnPrimary} w-full`} disabled={saving} onClick={() => void submit()}>{saving ? "Đang lưu..." : receiveNow ? "Tạo và nhập kho" : "Lưu phiếu (chưa nhập kho)"}</button>
              <Link href="/inventory/purchase-orders" className={`${btnGhost} w-full`}>Hủy</Link>
            </div>
          </Card>
        </aside>
      </div>
    </main>
  );
}
