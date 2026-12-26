"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, PackageCheck, Wallet, XCircle } from "lucide-react";
import StockTabs from "@/components/stock/StockTabs";
import { Card, Field, Loading, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";
import { formatDate, formatDateTime, formatVnd } from "@/lib/format";
import { PAY_METHOD_LABELS } from "@/lib/ops-api";
import { PURCHASE_STATUS_LABELS, SUPPLIER_PAY_LABELS, stockApi, type PurchaseDetail } from "@/lib/stock-api";

const METHODS = ["CASH", "BANK_TRANSFER", "CARD", "EWALLET", "OTHER"];

export default function PurchaseDetailClient({ purchaseId }: { purchaseId: number }) {
  const [d, setD] = useState<PurchaseDetail | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("BANK_TRANSFER");
  const [ref, setRef] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await stockApi.purchase(purchaseId);
      setD(r);
      setAmount(String(Math.max(0, r.summary.totalVnd - r.summary.paidVnd - (r.returnedNetVnd ?? 0))));
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được phiếu nhập.") });
    }
  }, [purchaseId]);

  useEffect(() => { void load(); }, [load]);

  async function run(fn: () => Promise<PurchaseDetail>, ok: string) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fn();
      setD(r);
      setAmount(String(Math.max(0, r.summary.totalVnd - r.summary.paidVnd - (r.returnedNetVnd ?? 0))));
      setMsg({ ok: true, text: ok });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Thao tác không thành công.") });
    } finally {
      setBusy(false);
    }
  }

  if (!d) return msg ? <Notice msg={msg} /> : <Loading />;
  const s = d.summary;
  const remaining = s.totalVnd - s.paidVnd - (d.returnedNetVnd ?? 0);

  return (
    <main className="space-y-5">
      <Link href="/inventory/purchase-orders" className="inline-flex items-center gap-1 text-sm text-[var(--brand-primary)] hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Danh sách phiếu nhập
      </Link>
      <PageHeader
        title={`Phiếu nhập ${s.code}`}
        subtitle={`${s.supplierName} · ${s.warehouseName} · tạo ${formatDateTime(s.createdAt)}${d.createdByName ? ` bởi ${d.createdByName}` : ""}`}
        actions={<>
          <span className="rounded border border-[var(--border-subtle)] bg-white px-2 py-1 text-xs font-medium">{PURCHASE_STATUS_LABELS[s.status]}</span>
          <span className="rounded border border-[var(--border-subtle)] bg-white px-2 py-1 text-xs font-medium">{SUPPLIER_PAY_LABELS[s.paymentStatus]}</span>
          <Link href={`/catalog/products/labels?po=${s.id}`} className={btnGhost}>In tem mã vạch</Link>
          {s.status === "RECEIVED" && <Link href={`/inventory/supplier-returns/new?po=${s.id}`} className={btnGhost}>Trả hàng nhập</Link>}
        </>}
      />
      <StockTabs />
      <Notice msg={msg} />
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card title="Sản phẩm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead className="border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className={thCls}>Sản phẩm</th>
                    <th className={`${thCls} text-right`}>SL</th>
                    <th className={`${thCls} text-right`}>Giá nhập</th>
                    <th className={thCls}>Lô / Hạn dùng</th>
                    <th className={`${thCls} text-right`}>Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {d.lines.map((l) => (
                    <tr key={l.id} className="border-b border-[var(--border-subtle)] last:border-0">
                      <td className={tdCls}><div className="font-medium">{l.productName}</div><div className="text-xs text-[var(--text-secondary)]">{l.sku}{l.variantLabel ? ` · ${l.variantLabel}` : ""}</div></td>
                      <td className={`${tdCls} text-right`}>{l.quantity}</td>
                      <td className={`${tdCls} text-right`}>{formatVnd(l.unitCostVnd)}</td>
                      <td className={tdCls}>{l.lotCode ?? "—"}{l.expiresOn ? ` · HSD ${formatDate(l.expiresOn)}` : ""}</td>
                      <td className={`${tdCls} text-right`}>{formatVnd(l.lineTotalVnd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="ml-auto mt-4 max-w-xs space-y-1 text-sm">
              <div className="flex justify-between"><dt>Tiền hàng</dt><dd>{formatVnd(d.subtotalVnd)}</dd></div>
              {d.discountVnd > 0 && <div className="flex justify-between"><dt>Chiết khấu</dt><dd>-{formatVnd(d.discountVnd)}</dd></div>}
              <div className="flex justify-between border-t border-[var(--border-subtle)] pt-1 font-semibold"><dt>Phải trả NCC</dt><dd>{formatVnd(s.totalVnd)}</dd></div>
            </dl>
            {d.note && <p className="mt-3 text-sm text-[var(--text-secondary)]">Ghi chú: {d.note}</p>}
          </Card>
          {(d.returns ?? []).length > 0 && (
            <Card title="Phiếu trả hàng nhập">
              <ul className="space-y-2 text-sm">
                {d.returns!.map((r) => (
                  <li key={r.id} className="flex justify-between border-b border-[var(--border-subtle)] pb-2 last:border-0">
                    <Link href={`/inventory/supplier-returns/${r.id}`} className="text-[var(--brand-primary)] hover:underline">{r.code} · {formatDateTime(r.createdAt)}</Link>
                    <span>-{formatVnd(r.totalVnd)}{r.refundedVnd ? ` (NCC đã hoàn ${formatVnd(r.refundedVnd)})` : ""}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card title="Lịch sử trả tiền NCC">
            {d.payments.length === 0 ? <p className="text-sm text-[var(--text-secondary)]">Chưa trả lần nào.</p> : (
              <ul className="space-y-2 text-sm">
                {d.payments.map((p) => (
                  <li key={p.id} className="flex justify-between border-b border-[var(--border-subtle)] pb-2 last:border-0">
                    <span>{formatDateTime(p.paidAt)} · {PAY_METHOD_LABELS[p.method] ?? p.method}{p.reference ? ` · ${p.reference}` : ""}{p.createdByName ? ` · ${p.createdByName}` : ""}</span>
                    <span className="font-medium">{formatVnd(p.amountVnd)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <aside className="space-y-4">
          {s.status === "DRAFT" && (
            <Card title="Nhập kho">
              <p className="mb-3 text-sm text-[var(--text-secondary)]">Hàng về đủ thì bấm nhập kho. Tồn kho, lô/hạn dùng và giá vốn sẽ cập nhật.</p>
              <button type="button" className={`${btnPrimary} w-full`} disabled={busy} onClick={() => void run(() => stockApi.receivePurchase(s.id), "Đã nhập kho.")}>
                <PackageCheck className="h-4 w-4" aria-hidden="true" /> Nhập kho
              </button>
              {s.paidVnd === 0 && (
                <button type="button" className={`${btnGhost} mt-2 w-full text-[var(--status-danger)]`} disabled={busy} onClick={() => void run(() => stockApi.cancelPurchase(s.id), "Đã hủy phiếu.")}>
                  <XCircle className="h-4 w-4" aria-hidden="true" /> Hủy phiếu
                </button>
              )}
            </Card>
          )}
          <Card title="Trả tiền nhà cung cấp">
            <dl className="mb-3 space-y-1 text-sm">
              <div className="flex justify-between"><dt>Đã trả</dt><dd>{formatVnd(s.paidVnd)}</dd></div>
              {(d.returnedNetVnd ?? 0) !== 0 && <div className="flex justify-between"><dt>Trừ hàng trả NCC</dt><dd>-{formatVnd(d.returnedNetVnd ?? 0)}</dd></div>}
              <div className="flex justify-between font-semibold"><dt>Còn phải trả</dt><dd>{formatVnd(remaining)}</dd></div>
            </dl>
            {remaining > 0 && s.status !== "CANCELLED" && (
              <div className="space-y-3">
                <Field label="Số tiền"><input inputMode="numeric" className={inputCls} value={amount ? Number(amount).toLocaleString("vi-VN") : ""} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} /></Field>
                <Field label="Hình thức">
                  <select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value)}>
                    {METHODS.map((m) => <option key={m} value={m}>{PAY_METHOD_LABELS[m] ?? m}</option>)}
                  </select>
                </Field>
                <Field label="Mã giao dịch / ghi chú"><input className={inputCls} value={ref} onChange={(e) => setRef(e.target.value)} /></Field>
                <button type="button" className={`${btnPrimary} w-full`} disabled={busy}
                  onClick={() => void run(() => stockApi.paySupplier(s.id, { amountVnd: Number(amount || 0), method, reference: ref.trim() || undefined }), "Đã ghi nhận trả tiền NCC.")}>
                  <Wallet className="h-4 w-4" aria-hidden="true" /> Xác nhận đã trả
                </button>
              </div>
            )}
          </Card>
        </aside>
      </div>
    </main>
  );
}
