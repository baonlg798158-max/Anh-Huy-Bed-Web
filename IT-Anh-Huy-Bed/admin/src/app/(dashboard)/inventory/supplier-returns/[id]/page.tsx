"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { ArrowLeft, Wallet } from "lucide-react";
import { formatDateTime, formatVnd } from "@/lib/format";
import { PAY_METHOD_LABELS } from "@/lib/ops-api";
import { stockOpsApi, type SupplierReturnDetail } from "@/lib/stock-ops-api";
import { Card, Field, Loading, Notice, PageHeader, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";

const METHODS = ["CASH", "BANK_TRANSFER", "CARD", "EWALLET", "OTHER"];

export default function SupplierReturnDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [d, setD] = useState<SupplierReturnDetail | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CASH");
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const apply = (r: SupplierReturnDetail) => { setD(r); setAmount(String(Math.max(0, r.summary.totalVnd - r.summary.refundedVnd))); };
  const load = useCallback(async () => {
    try { apply(await stockOpsApi.supplierReturn(Number(id))); } catch (e) { setMsg({ ok: false, text: errText(e, "Không tải được phiếu.") }); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  async function refund() {
    setBusy(true);
    setMsg(null);
    try {
      apply(await stockOpsApi.refund(Number(id), { amountVnd: Number(amount || 0), method, reference: ref.trim() || undefined }));
      setMsg({ ok: true, text: "Đã ghi nhận NCC hoàn tiền (có trong Sổ quỹ)." });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không ghi nhận được.") });
    } finally {
      setBusy(false);
    }
  }

  if (!d) return msg ? <Notice msg={msg} /> : <Loading />;
  const s = d.summary;
  const left = s.totalVnd - s.refundedVnd;
  return (
    <main className="space-y-5">
      <Link href="/inventory/supplier-returns" className="inline-flex items-center gap-1 text-sm text-[var(--brand-primary)] hover:underline"><ArrowLeft className="h-4 w-4" /> Trả hàng nhập</Link>
      <PageHeader title={`Phiếu trả hàng ${s.code}`}
        subtitle={`${s.supplierName} · ${s.warehouseName} · ${formatDateTime(s.createdAt)}${d.createdByName ? ` bởi ${d.createdByName}` : ""}`}
        actions={<Link href={`/inventory/purchase-orders/${s.purchaseOrderId}`} className="text-sm text-[var(--brand-primary)] hover:underline">Phiếu nhập {s.purchaseCode}</Link>} />
      <Notice msg={msg} />
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <Card title="Sản phẩm đã trả">
          <table className="w-full text-sm">
            <thead><tr><th className={thCls}>Sản phẩm</th><th className={`${thCls} text-right`}>SL</th><th className={`${thCls} text-right`}>Giá nhập</th><th className={`${thCls} text-right`}>Thành tiền</th></tr></thead>
            <tbody>
              {d.lines.map((l) => (
                <tr key={l.variantId + (l.lotCode ?? "")}>
                  <td className={tdCls}><div className="font-medium">{l.productName}</div><div className="text-xs text-[var(--text-secondary)]">{l.sku}{l.variantLabel ? ` · ${l.variantLabel}` : ""}{l.lotCode ? ` · Lô ${l.lotCode}` : ""}</div></td>
                  <td className={`${tdCls} text-right`}>{l.quantity}</td><td className={`${tdCls} text-right`}>{formatVnd(l.unitCostVnd)}</td><td className={`${tdCls} text-right`}>{formatVnd(l.lineTotalVnd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-right font-semibold">Tổng giá trị trả: {formatVnd(s.totalVnd)}</p>
          {d.reason && <p className="mt-2 text-sm text-[var(--text-secondary)]">Lý do: {d.reason}</p>}
        </Card>
        <aside className="space-y-4">
          <Card title="NCC hoàn tiền">
            <dl className="mb-3 space-y-1 text-sm">
              <div className="flex justify-between"><dt>Đã hoàn</dt><dd>{formatVnd(s.refundedVnd)}</dd></div>
              <div className="flex justify-between font-semibold"><dt>Còn lại (trừ công nợ)</dt><dd>{formatVnd(left)}</dd></div>
            </dl>
            {d.refunds.map((r) => (
              <p key={r.id} className="border-t border-[var(--border-subtle)] py-1.5 text-xs">{formatDateTime(r.receivedAt)} · {PAY_METHOD_LABELS[r.method] ?? r.method} · <b>{formatVnd(r.amountVnd)}</b></p>
            ))}
            {left > 0 && (
              <div className="mt-3 space-y-3">
                <Field label="Số tiền nhận lại"><input inputMode="numeric" className={inputCls} value={amount ? Number(amount).toLocaleString("vi-VN") : ""} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} /></Field>
                <Field label="Hình thức">
                  <select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value)}>
                    {METHODS.map((m) => <option key={m} value={m}>{PAY_METHOD_LABELS[m] ?? m}</option>)}
                  </select>
                </Field>
                <Field label="Mã giao dịch / ghi chú"><input className={inputCls} value={ref} onChange={(e) => setRef(e.target.value)} /></Field>
                <button className={`${btnPrimary} w-full`} disabled={busy} onClick={() => void refund()}><Wallet className="h-4 w-4" /> Ghi nhận đã nhận tiền</button>
              </div>
            )}
          </Card>
        </aside>
      </div>
    </main>
  );
}
