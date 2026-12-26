"use client";

import { useCallback, useEffect, useState } from "react";
import { History, Settings2 } from "lucide-react";
import { formatDateTime, getOrderStatusMeta, getPaymentStatusMeta } from "@/lib/format";
import type { OrderDetailDto, OrderStatus, PaymentStatus } from "@/lib/types";
import { CHANNEL_LABELS, opsApi, type Channel, type HistoryEntry } from "@/lib/ops-api";
import { Notice, btnGhost, btnPrimary, errText, inputCls } from "@/components/ui/kit";

// mirrors OrderCommandService.TRANSITIONS on the backend (backend is the source of truth)
const NEXT: Record<OrderStatus, OrderStatus[]> = {
  DRAFT: ["PENDING_CONFIRMATION", "CANCELLED"],
  PENDING_CONFIRMATION: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "COMPLETED", "CANCELLED"],
  PROCESSING: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};
const ACTION_LABEL: Partial<Record<OrderStatus, string>> = {
  PENDING_CONFIRMATION: "Tạo đơn từ nháp (giữ hàng)",
  CONFIRMED: "Xác nhận & giữ hàng",
  PROCESSING: "Đang xử lý",
  COMPLETED: "Hoàn thành (trừ kho, kích hoạt bảo hành)",
  CANCELLED: "Hủy đơn",
};
const PAYMENTS: PaymentStatus[] = ["UNPAID", "PENDING", "PARTIALLY_PAID", "PAID", "PARTIALLY_REFUNDED", "REFUNDED"];
const STOCK_LABEL: Record<string, string> = { NONE: "Chưa giữ", RESERVED: "Đang giữ hàng", DEDUCTED: "Đã trừ kho", RELEASED: "Đã trả lại kho" };

export default function OrderActionsPanel({ order, onChanged }: { order: OrderDetailDto; onChanged: (o: OrderDetailDto) => void }) {
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const loadHistory = useCallback(() => {
    opsApi.history(order.id).then(setHistory).catch(() => setHistory([]));
  }, [order.id]);
  useEffect(loadHistory, [loadHistory]);

  async function changeStatus(target: OrderStatus) {
    setMsg(null);
    if (target === "CANCELLED" && !note.trim()) return setMsg({ ok: false, text: "Nhập lý do hủy vào ô ghi chú trước." });
    if (target === "CANCELLED" && !window.confirm("Hủy đơn này? Hàng đang giữ sẽ trả lại kho.")) return;
    setBusy(true);
    try {
      onChanged(await opsApi.changeStatus(order.id, target, note.trim() || undefined));
      setNote("");
      setMsg({ ok: true, text: `Đã chuyển: ${getOrderStatusMeta(target).label}` });
      loadHistory();
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không đổi được trạng thái.") });
    } finally {
      setBusy(false);
    }
  }

  async function changePayment(target: PaymentStatus) {
    setBusy(true);
    setMsg(null);
    try {
      onChanged(await opsApi.changePayment(order.id, target, note.trim() || undefined));
      setNote("");
      loadHistory();
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không cập nhật được thanh toán.") });
    } finally {
      setBusy(false);
    }
  }

  const nexts = NEXT[order.orderStatus as OrderStatus] ?? [];
  return (
    <>
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2.5">
          <Settings2 className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
          <h2 className="text-sm font-semibold">Xử lý đơn</h2>
        </div>
        <dl className="mt-3 space-y-1.5 text-xs">
          <div className="flex justify-between"><dt className="text-[var(--text-secondary)]">Kênh</dt><dd className="font-medium">{CHANNEL_LABELS[order.channel as Channel] ?? order.channel}</dd></div>
          <div className="flex justify-between"><dt className="text-[var(--text-secondary)]">Kho</dt><dd className="font-medium">{STOCK_LABEL[order.stockState ?? "NONE"] ?? order.stockState}</dd></div>
          {order.promotionCode && <div className="flex justify-between"><dt className="text-[var(--text-secondary)]">Mã KM</dt><dd className="font-medium">{order.promotionCode}</dd></div>}
          {order.carrierCode && <div className="flex justify-between"><dt className="text-[var(--text-secondary)]">Vận chuyển</dt><dd className="font-medium">{order.carrierCode}</dd></div>}
          {order.cancelReason && <div><dt className="text-[var(--text-secondary)]">Lý do hủy</dt><dd className="font-medium text-[var(--status-danger)]">{order.cancelReason}</dd></div>}
        </dl>
        {order.invoiceRequested && (
          <div className="mt-3 rounded bg-amber-50 p-2 text-xs text-amber-900">
            <div className="font-semibold">Cần xuất hóa đơn VAT</div>
            <div>{order.invoiceCompany}</div>
            <div>MST: {order.invoiceTaxCode}</div>
            <div>{order.invoiceAddress}</div>
            <div>{order.invoiceEmail}</div>
          </div>
        )}

        <textarea
          aria-label="Ghi chú thao tác"
          className={`${inputCls} mt-3 h-14 py-2 text-xs`}
          placeholder="Ghi chú (bắt buộc khi hủy)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <div className="mt-2 flex flex-col gap-2">
          {nexts.map((s) => (
            <button key={s} type="button" disabled={busy} onClick={() => void changeStatus(s)}
              className={s === "CANCELLED" ? `${btnGhost} text-[var(--status-danger)]` : btnPrimary}>
              {ACTION_LABEL[s] ?? s}
            </button>
          ))}
          {nexts.length === 0 && <p className="text-xs text-[var(--text-secondary)]">Đơn đã kết thúc.</p>}
        </div>
        <label className="mt-3 block text-xs">
          <span className="mb-1 block font-medium">Trạng thái thanh toán</span>
          <select className={inputCls} disabled={busy} value={order.paymentStatus}
            onChange={(e) => void changePayment(e.target.value as PaymentStatus)}>
            {PAYMENTS.map((p) => <option key={p} value={p}>{getPaymentStatusMeta(p).label}</option>)}
          </select>
        </label>
        <div className="mt-3"><Notice msg={msg} /></div>
      </section>

      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2.5">
          <History className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
          <h2 className="text-sm font-semibold">Lịch sử</h2>
        </div>
        <ol className="mt-3 space-y-2.5 text-xs">
          {history.length === 0 && <li className="text-[var(--text-secondary)]">Chưa có.</li>}
          {history.map((h) => (
            <li key={h.id} className="border-l-2 border-[var(--brand-primary)]/40 pl-2">
              <div className="font-medium">
                {h.field === "PAYMENT" ? "Thanh toán: " : ""}
                {h.fromStatus ? `${h.fromStatus} → ` : ""}{h.toStatus}
              </div>
              {h.note && <div className="text-[var(--text-secondary)]">{h.note}</div>}
              <div className="text-[var(--text-secondary)]">{formatDateTime(h.createdAt)} · {h.actorName ?? h.actorType}</div>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
