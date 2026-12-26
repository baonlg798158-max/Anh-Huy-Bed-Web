"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Undo2 } from "lucide-react";
import { formatVnd } from "@/lib/format";
import { PAY_METHOD_LABELS } from "@/lib/ops-api";
import { stockOpsApi, type ReturnSource } from "@/lib/stock-ops-api";
import { Card, Field, Loading, Notice, PageHeader, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";

const METHODS = ["CASH", "BANK_TRANSFER", "CARD", "EWALLET", "OTHER"];

export default function NewSupplierReturnPage() {
  const router = useRouter();
  const [src, setSrc] = useState<ReturnSource | null>(null);
  const [qty, setQty] = useState<Record<number, string>>({});
  const [reason, setReason] = useState("");
  const [refundNow, setRefundNow] = useState(false);
  const [refund, setRefund] = useState("");
  const [method, setMethod] = useState("CASH");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const po = Number(new URLSearchParams(window.location.search).get("po"));
    if (!po) { setMsg({ ok: false, text: "Chưa chọn phiếu nhập. Quay lại danh sách để chọn." }); return; }
    stockOpsApi.returnSource(po).then(setSrc).catch((e) => setMsg({ ok: false, text: errText(e, "Không tải được phiếu nhập.") }));
  }, []);

  const total = src ? src.lines.reduce((s, l) => s + l.unitCostVnd * Number(qty[l.poLineId] || 0), 0) : 0;

  async function submit() {
    if (!src) return;
    setBusy(true);
    setMsg(null);
    try {
      const d = await stockOpsApi.createReturn({
        purchaseOrderId: src.purchaseOrderId, reason: reason.trim() || null,
        lines: src.lines.map((l) => ({ poLineId: l.poLineId, quantity: Number(qty[l.poLineId] || 0) })).filter((l) => l.quantity > 0),
        refundVnd: refundNow ? Number(refund || 0) : undefined, refundMethod: refundNow ? method : undefined,
      });
      router.push(`/inventory/supplier-returns/${d.summary.id}`);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tạo được phiếu trả hàng.") });
      setBusy(false);
    }
  }

  return (
    <main className="space-y-5">
      <Link href="/inventory/supplier-returns" className="inline-flex items-center gap-1 text-sm text-[var(--brand-primary)] hover:underline"><ArrowLeft className="h-4 w-4" /> Trả hàng nhập</Link>
      <PageHeader title="Tạo phiếu trả hàng nhập" subtitle={src ? `Phiếu nhập ${src.code} · ${src.supplierName} · ${src.warehouseName}` : undefined} />
      <Notice msg={msg} />
      {!src ? (!msg && <Loading />) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <Card title="Sản phẩm trả">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead><tr>
                  <th className={thCls}>Sản phẩm</th><th className={`${thCls} text-right`}>Đã nhập</th><th className={`${thCls} text-right`}>Đã trả</th>
                  <th className={`${thCls} text-right`}>Tồn khả dụng</th><th className={`${thCls} text-right`}>Giá nhập</th><th className={`${thCls} text-right`}>SL trả</th>
                </tr></thead>
                <tbody>
                  {src.lines.map((l) => {
                    const max = Math.max(0, Math.min(l.purchased - l.returned, l.onHand));
                    return (
                      <tr key={l.poLineId}>
                        <td className={tdCls}><div className="font-medium">{l.productName}</div><div className="text-xs text-[var(--text-secondary)]">{l.sku}{l.variantLabel ? ` · ${l.variantLabel}` : ""}{l.lotCode ? ` · Lô ${l.lotCode}` : ""}</div></td>
                        <td className={`${tdCls} text-right`}>{l.purchased}</td><td className={`${tdCls} text-right`}>{l.returned}</td>
                        <td className={`${tdCls} text-right`}>{l.onHand}</td><td className={`${tdCls} text-right`}>{formatVnd(l.unitCostVnd)}</td>
                        <td className={`${tdCls} text-right`}>
                          <input aria-label={`Số lượng trả ${l.sku}`} inputMode="numeric" disabled={max === 0} className={`${inputCls} w-20! text-right`} value={qty[l.poLineId] ?? ""}
                            placeholder={max === 0 ? "—" : `≤ ${max}`}
                            onChange={(e) => { const v = e.target.value.replace(/\D/g, ""); setQty({ ...qty, [l.poLineId]: v && Number(v) > max ? String(max) : v }); }} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Field label="Lý do trả hàng" className="mt-4"><input className={inputCls} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="VD: hàng lỗi, giao nhầm mẫu" /></Field>
          </Card>
          <aside className="space-y-4">
            <Card title="Giá trị trả">
              <p className="text-2xl font-semibold tabular-nums">{formatVnd(total)}</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">Trừ vào công nợ phải trả NCC. Tồn kho giảm ngay khi tạo phiếu.</p>
              <label className="mt-4 flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-[var(--brand-primary)]" checked={refundNow} onChange={(e) => { setRefundNow(e.target.checked); setRefund(String(total)); }} />
                NCC hoàn tiền ngay
              </label>
              {refundNow && (
                <div className="mt-3 space-y-3">
                  <Field label="Số tiền nhận lại"><input inputMode="numeric" className={inputCls} value={refund ? Number(refund).toLocaleString("vi-VN") : ""} onChange={(e) => setRefund(e.target.value.replace(/\D/g, ""))} /></Field>
                  <Field label="Hình thức">
                    <select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value)}>
                      {METHODS.map((m) => <option key={m} value={m}>{PAY_METHOD_LABELS[m] ?? m}</option>)}
                    </select>
                  </Field>
                </div>
              )}
              <button className={`${btnPrimary} mt-4 w-full`} disabled={busy || total === 0} onClick={() => void submit()}>
                <Undo2 className="h-4 w-4" /> {busy ? "Đang tạo…" : "Trả hàng"}
              </button>
            </Card>
          </aside>
        </div>
      )}
    </main>
  );
}
