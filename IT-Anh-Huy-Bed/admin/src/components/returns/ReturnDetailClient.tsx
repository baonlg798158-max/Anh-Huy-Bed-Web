"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, PackageCheck, Wallet, XCircle, CheckCheck } from "lucide-react";
import { formatDateTime, formatVnd } from "@/lib/format";
import { opsApi, PAY_METHOD_LABELS, type ReturnDetail } from "@/lib/ops-api";
import { Card, Field, Loading, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";
import ReturnBadge from "./ReturnBadge";

const REFUND_METHODS = ["CASH", "BANK_TRANSFER", "CARD", "EWALLET", "OTHER"];

export default function ReturnDetailClient({ returnId }: { returnId: number }) {
  const [d, setD] = useState<ReturnDetail | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CASH");
  const [refundNote, setRefundNote] = useState("");
  const [rejectNote, setRejectNote] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await opsApi.getReturn(returnId);
      setD(r);
      setAmount(String(r.summary.refundAmountVnd));
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được phiếu trả.") });
    }
  }, [returnId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(fn: () => Promise<ReturnDetail>, ok: string) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fn();
      setD(r);
      setMsg({ ok: true, text: ok });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Thao tác không thành công.") });
    } finally {
      setBusy(false);
    }
  }

  if (!d) return msg ? <Notice msg={msg} /> : <Loading />;
  const s = d.summary;
  const open = s.status === "REQUESTED" || s.status === "APPROVED";
  const received = s.status === "RESTOCKED" || s.status === "DISCARDED" || s.status === "RECEIVED" || s.status === "INSPECTED";
  const closable = received || s.status === "REFUNDED";

  return (
    <main className="space-y-5">
      <Link href="/returns" className="inline-flex items-center gap-1 text-sm text-[var(--brand-primary)] hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Danh sách trả hàng
      </Link>
      <PageHeader
        title={`Phiếu trả ${s.returnCode}`}
        subtitle={`Đơn gốc ${s.orderCode} · ${s.customerName} · ${s.customerPhone} · tạo ${formatDateTime(s.createdAt)}${d.createdByName ? ` bởi ${d.createdByName}` : ""}`}
        actions={<ReturnBadge status={s.status} />}
      />
      <Notice msg={msg} />
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card title="Sản phẩm trả">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px]">
                <thead className="border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className={thCls}>Sản phẩm</th>
                    <th className={thCls}>SL</th>
                    <th className={thCls}>Đơn giá</th>
                    <th className={thCls}>Xử lý</th>
                    <th className={thCls}>Tình trạng</th>
                  </tr>
                </thead>
                <tbody>
                  {d.items.map((it) => (
                    <tr key={it.id} className="border-b border-[var(--border-subtle)] last:border-0">
                      <td className={tdCls}><div className="font-medium">{it.name}</div><div className="text-xs text-[var(--text-secondary)]">{it.sku}</div></td>
                      <td className={tdCls}>{it.quantity}</td>
                      <td className={tdCls}>{formatVnd(it.unitRefundVnd)}</td>
                      <td className={tdCls}>{it.restock ? "Nhập lại kho" : "Hủy hàng"}</td>
                      <td className={tdCls}>{it.conditionNote ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card title="Lý do & ghi chú">
            <p className="text-sm"><span className="font-medium">Lý do:</span> {s.reason}</p>
            {d.note && <p className="mt-2 whitespace-pre-line text-sm text-[var(--text-secondary)]">{d.note}</p>}
          </Card>
        </div>
        <aside className="space-y-4">
          <Card title="Tiền">
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between"><dt>Giá trị hàng trả</dt><dd>{formatVnd(s.refundAmountVnd)}</dd></div>
              <div className="flex justify-between font-semibold"><dt>Đã hoàn cho khách</dt><dd>{formatVnd(s.refundedVnd)}</dd></div>
            </dl>
          </Card>
          {open && (
            <Card title="Bước 1: Nhận hàng về">
              <p className="mb-3 text-sm text-[var(--text-secondary)]">Khi hàng về tới cửa hàng, bấm nhận. Sản phẩm đánh dấu &quot;Nhập lại kho&quot; sẽ cộng lại tồn.</p>
              <button type="button" className={`${btnPrimary} w-full`} disabled={busy} onClick={() => void run(() => opsApi.receiveReturn(s.id), "Đã nhận hàng trả.")}>
                <PackageCheck className="h-4 w-4" aria-hidden="true" /> Nhận hàng
              </button>
              <div className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-3">
                <Field label="Lý do từ chối">
                  <input className={inputCls} value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} />
                </Field>
                <button type="button" className={`${btnGhost} w-full text-[var(--status-danger)]`} disabled={busy || !rejectNote.trim()}
                  onClick={() => void run(() => opsApi.rejectReturn(s.id, rejectNote.trim()), "Đã từ chối phiếu trả.")}>
                  <XCircle className="h-4 w-4" aria-hidden="true" /> Từ chối
                </button>
              </div>
            </Card>
          )}
          {received && (
            <Card title="Bước 2: Hoàn tiền">
              <div className="space-y-3">
                <Field label="Số tiền hoàn" hint="Nhập 0 nếu chỉ đổi hàng, không hoàn tiền.">
                  <input className={inputCls} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
                </Field>
                <Field label="Hình thức">
                  <select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value)}>
                    {REFUND_METHODS.map((m) => <option key={m} value={m}>{PAY_METHOD_LABELS[m] ?? m}</option>)}
                  </select>
                </Field>
                <Field label="Ghi chú">
                  <input className={inputCls} value={refundNote} onChange={(e) => setRefundNote(e.target.value)} placeholder="VD: mã giao dịch chuyển khoản" />
                </Field>
                <button type="button" className={`${btnPrimary} w-full`} disabled={busy}
                  onClick={() => void run(() => opsApi.refundReturn(s.id, { amountVnd: Number(amount || 0), method, note: refundNote.trim() || undefined }), "Đã ghi nhận hoàn tiền.")}>
                  <Wallet className="h-4 w-4" aria-hidden="true" /> Xác nhận hoàn tiền
                </button>
              </div>
            </Card>
          )}
          {closable && (
            <button type="button" className={`${btnGhost} w-full`} disabled={busy} onClick={() => void run(() => opsApi.closeReturn(s.id), "Phiếu đã hoàn tất.")}>
              <CheckCheck className="h-4 w-4" aria-hidden="true" /> Đóng phiếu
            </button>
          )}
          <Link href={`/orders/${s.orderId}`} className={`${btnGhost} w-full`}>Xem đơn gốc</Link>
        </aside>
      </div>
    </main>
  );
}
