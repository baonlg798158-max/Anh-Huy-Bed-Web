"use client";

import { Check } from "lucide-react";
import type { OrderDetailDto } from "@/lib/types";

const FULFILL_RANK: Record<string, number> = { UNFULFILLED: 0, PICKING: 0, PACKED: 1, HANDED_OVER: 2, IN_TRANSIT: 2, DELIVERED: 3, RETURNING: 2, RETURNED: 2 };
const STEPS = ["Đặt hàng", "Xác nhận", "Đóng gói", "Giao hàng", "Hoàn thành"];

/** Sapo-style progress bar: Đặt hàng → Xác nhận → Đóng gói → Giao hàng → Hoàn thành. */
export default function OrderProgress({ order }: { order: OrderDetailDto }) {
  if (order.orderStatus === "CANCELLED") {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
        Đơn đã hủy{order.cancelReason ? `: ${order.cancelReason}` : ""}
      </div>
    );
  }
  let reached = 0;
  if (["CONFIRMED", "PROCESSING", "COMPLETED"].includes(order.orderStatus)) reached = 1;
  reached = Math.max(reached, reached >= 1 ? 1 + (FULFILL_RANK[order.fulfillmentStatus] ?? 0) : 0);
  if (order.orderStatus === "COMPLETED") reached = 4;
  return (
    <ol className="flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3" aria-label="Tiến trình đơn hàng">
      {STEPS.map((label, i) => {
        const done = i <= reached;
        return (
          <li key={label} className="flex flex-1 items-center last:flex-none" aria-current={i === reached ? "step" : undefined}>
            <span className="flex flex-col items-center gap-1">
              <span className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-bold ${done ? "border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white" : "border-[var(--border-subtle)] bg-white text-[var(--text-secondary)]"}`}>
                {done ? <Check className="h-4 w-4" aria-hidden="true" /> : i + 1}
              </span>
              <span className={`whitespace-nowrap text-xs ${done ? "font-medium text-[var(--text-primary)]" : "text-[var(--text-secondary)]"}`}>{label}</span>
            </span>
            {i < STEPS.length - 1 && <span className={`mx-2 mb-5 h-0.5 flex-1 ${i < reached ? "bg-[var(--brand-primary)]" : "bg-[var(--border-subtle)]"}`} />}
          </li>
        );
      })}
    </ol>
  );
}
