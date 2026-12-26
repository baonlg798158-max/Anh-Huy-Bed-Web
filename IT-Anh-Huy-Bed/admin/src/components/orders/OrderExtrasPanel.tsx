"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Printer, QrCode, Wallet, Undo2 } from "lucide-react";
import { formatDateTime, formatVnd } from "@/lib/format";
import type { OrderDetailDto } from "@/lib/types";
import { bankApi } from "@/lib/bank-api";
import { PAY_METHOD_LABELS, opsApi, type OrderExtras, type Staff } from "@/lib/ops-api";
import { Notice, btnGhost, btnPrimary, errText, inputCls } from "@/components/ui/kit";
import { DatePicker } from "@/components/ux/DatePicker";

/** Payments ("Nhận tiền" + VietQR), assigned staff / delivery date / tags, copy and print. */
export default function OrderExtrasPanel({ order, onOrderChanged }: { order: OrderDetailDto; onOrderChanged: () => void }) {
  const router = useRouter();
  const [x, setX] = useState<OrderExtras | null>(null);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [bank, setBank] = useState<Record<string, string>>({});
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CASH");
  const [ref, setRef] = useState("");
  const [showPay, setShowPay] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [meta, setMeta] = useState({ assignedTo: "", deliveryDate: "", tags: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const e = await opsApi.orderExtras(order.id);
      setX(e);
      setMeta({ assignedTo: e.assignedTo ? String(e.assignedTo) : "", deliveryDate: e.deliveryDate ?? "", tags: e.tags ?? "" });
      setAmount(String(e.remainingVnd));
    } catch (err) {
      setMsg({ ok: false, text: errText(err, "Không tải được thanh toán.") });
    }
  }, [order.id]);

  useEffect(() => {
    void load();
    opsApi.staff().then((s) => setStaff(s.filter((u) => u.status === "ACTIVE"))).catch(() => setStaff([]));
    opsApi.settings().then(setBank).catch(() => setBank({}));
  }, [load]);

  async function receive() {
    setBusy(true);
    setMsg(null);
    try {
      setX(await opsApi.receivePayment(order.id, { amountVnd: Number(amount.replace(/\D/g, "")) || 0, method, reference: ref || undefined }));
      setShowPay(false);
      setRef("");
      onOrderChanged();
    } catch (err) {
      setMsg({ ok: false, text: errText(err, "Không ghi nhận được.") });
    } finally {
      setBusy(false);
    }
  }

  async function momoReceived() {
    setBusy(true);
    setMsg(null);
    try {
      await bankApi.momoReceived(order.id);
      await load();
      onOrderChanged();
    } catch (err) {
      setMsg({ ok: false, text: errText(err, "Không ghi nhận được.") });
    } finally {
      setBusy(false);
    }
  }

  async function saveMeta() {
    setBusy(true);
    setMsg(null);
    try {
      setX(await opsApi.updateOrderMeta(order.id, {
        assignedTo: meta.assignedTo ? Number(meta.assignedTo) : null,
        deliveryDate: meta.deliveryDate || null,
        tags: meta.tags.trim() || null,
      }));
      setMsg({ ok: true, text: "Đã lưu thông tin bổ sung." });
    } catch (err) {
      setMsg({ ok: false, text: errText(err, "Không lưu được.") });
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!window.confirm("Tạo đơn mới giống đơn này (giá theo hiện tại)?")) return;
    try {
      const o = await opsApi.copyOrder(order.id);
      router.push(`/orders/${o.id}`);
    } catch (err) {
      setMsg({ ok: false, text: errText(err, "Không sao chép được đơn.") });
    }
  }

  const bin = bank["payment.bank_bin"], acct = bank["payment.bank_account"];
  const qrAmount = x ? x.remainingVnd : 0;
  const qrUrl = bin && acct
    ? `https://img.vietqr.io/image/${bin}-${acct}-compact2.png?amount=${qrAmount}&addInfo=${encodeURIComponent(order.orderCode)}&accountName=${encodeURIComponent(bank["payment.bank_account_name"] ?? "")}`
    : null;

  return (
    <>
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2.5">
          <Wallet className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
          <h2 className="text-sm font-semibold">Thu tiền</h2>
        </div>
        {x && (
          <>
            <dl className="mt-3 space-y-1 text-xs">
              <div className="flex justify-between"><dt className="text-[var(--text-secondary)]">Khách phải trả</dt><dd className="font-medium">{formatVnd(x.totalVnd)}</dd></div>
              <div className="flex justify-between"><dt className="text-[var(--text-secondary)]">Đã thu</dt><dd className="font-medium text-green-700">{formatVnd(x.paidVnd)}</dd></div>
              <div className="flex justify-between text-sm"><dt className="font-semibold">Còn phải thu</dt><dd className="font-semibold text-[var(--brand-primary)]">{formatVnd(x.remainingVnd)}</dd></div>
            </dl>
            {x.payments.length > 0 && (
              <ul className="mt-2 space-y-1 border-t border-[var(--border-subtle)] pt-2 text-xs">
                {x.payments.map((p) => (
                  <li key={p.id} className="flex justify-between gap-2">
                    <span>{formatDateTime(p.receivedAt)} · {PAY_METHOD_LABELS[p.method] ?? p.method}{p.reference ? ` · ${p.reference}` : ""}</span>
                    <span className="font-medium">{formatVnd(p.amountVnd)}</span>
                  </li>
                ))}
              </ul>
            )}
            {x.preferredPayment && (
              <p className="mt-2 text-xs text-[var(--text-secondary)]">
                Khách chọn: <b>{x.preferredPayment === "MOMO" ? "Ví MoMo" : x.preferredPayment === "QR" ? "Chuyển khoản QR (tự xác nhận)" : "Thanh toán khi nhận hàng"}</b>
              </p>
            )}
            {x.preferredPayment === "MOMO" && x.remainingVnd > 0 && order.orderStatus !== "CANCELLED" && (
              <button type="button" disabled={busy} className={`${btnPrimary} mt-2 w-full`} onClick={() => void momoReceived()}>
                Đã nhận {formatVnd(x.remainingVnd)} qua MoMo
              </button>
            )}
            {x.remainingVnd > 0 && order.orderStatus !== "CANCELLED" && (
              <div className="mt-3 flex gap-2">
                <button type="button" className={`${btnPrimary} flex-1`} onClick={() => setShowPay((v) => !v)}>Nhận tiền</button>
                <button type="button" className={btnGhost} onClick={() => setShowQr((v) => !v)} title="Mã QR chuyển khoản"><QrCode className="h-4 w-4" /> QR</button>
              </div>
            )}
            {showPay && (
              <div className="mt-3 space-y-2 rounded border border-[var(--border-subtle)] p-2">
                <input className={inputCls} inputMode="numeric" aria-label="Số tiền nhận" value={amount} onChange={(e) => setAmount(e.target.value)} />
                <select className={inputCls} aria-label="Phương thức" value={method} onChange={(e) => setMethod(e.target.value)}>
                  {Object.entries(PAY_METHOD_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <input className={inputCls} placeholder="Mã giao dịch / ghi chú (không bắt buộc)" value={ref} onChange={(e) => setRef(e.target.value)} />
                <button type="button" className={`${btnPrimary} w-full`} disabled={busy} onClick={() => void receive()}>Xác nhận đã nhận</button>
              </div>
            )}
            {showQr && (
              <div className="mt-3 text-center text-xs">
                {qrUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={qrUrl} alt={`Mã VietQR ${formatVnd(qrAmount)} cho đơn ${order.orderCode}`} className="mx-auto w-56" />
                ) : (
                  <p className="text-[var(--text-secondary)]">Chưa có tài khoản nhận tiền. Điền ở <Link className="text-[var(--brand-primary)] underline" href="/settings/general">Cài đặt chung</Link>.</p>
                )}
              </div>
            )}
          </>
        )}
      </section>

      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <h2 className="border-b border-[var(--border-subtle)] pb-2.5 text-sm font-semibold">Thông tin bổ sung</h2>
        <div className="mt-3 space-y-2 text-xs">
          <label className="block"><span className="mb-1 block font-medium">Nhân viên phụ trách</span>
            {staff.length > 0 ? (
              <select className={inputCls} value={meta.assignedTo} onChange={(e) => setMeta({ ...meta, assignedTo: e.target.value })}>
                <option value="">Chưa giao</option>
                {staff.map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}
              </select>
            ) : (
              <span className="block py-1">{x?.assignedName ?? "Chưa giao"}</span>
            )}
          </label>
          <label className="block"><span className="mb-1 block font-medium">Ngày hẹn giao</span>
            <DatePicker className={inputCls} aria-label="Ngày hẹn giao" clearable value={meta.deliveryDate} onChange={(v) => setMeta({ ...meta, deliveryDate: v })} />
          </label>
          <label className="block"><span className="mb-1 block font-medium">Tag (cách nhau bằng dấu phẩy)</span>
            <input className={inputCls} value={meta.tags} placeholder="vip, giao gấp" onChange={(e) => setMeta({ ...meta, tags: e.target.value })} />
          </label>
          <button type="button" className={`${btnGhost} w-full`} disabled={busy} onClick={() => void saveMeta()}>Lưu</button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-3">
          <Link href={`/print/order/${order.id}?type=order`} target="_blank" className={btnGhost}><Printer className="h-4 w-4" /> In đơn</Link>
          <Link href={`/print/order/${order.id}?type=delivery`} target="_blank" className={btnGhost}><Printer className="h-4 w-4" /> Phiếu giao</Link>
          <button type="button" className={`${btnGhost} col-span-2`} onClick={() => void copy()}><Copy className="h-4 w-4" /> Sao chép đơn</button>
          {order.stockState === "DEDUCTED" && (
            <Link href={`/returns/new?orderId=${order.id}`} className={`${btnGhost} col-span-2`}><Undo2 className="h-4 w-4" /> Tạo phiếu trả hàng</Link>
          )}
        </div>
        <div className="mt-2"><Notice msg={msg} /></div>
      </section>
    </>
  );
}
