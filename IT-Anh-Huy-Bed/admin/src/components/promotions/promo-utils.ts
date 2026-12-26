import { formatVnd } from "@/lib/format";
import type { Promotion } from "@/lib/ops-api";

export type Status = "RUNNING" | "SCHEDULED" | "PAUSED" | "EXPIRED" | "USED_UP";
export const STATUS_META: Record<Status, { label: string; cls: string }> = {
  RUNNING: { label: "Đang áp dụng", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  SCHEDULED: { label: "Chưa áp dụng", cls: "bg-sky-50 text-sky-700 border-sky-200" },
  PAUSED: { label: "Tạm ngừng", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  EXPIRED: { label: "Đã kết thúc", cls: "bg-slate-100 text-slate-600 border-slate-200" },
  USED_UP: { label: "Hết lượt", cls: "bg-slate-100 text-slate-600 border-slate-200" },
};

export function promoStatus(p: Promotion, now = Date.now()): Status {
  if (!p.active) return "PAUSED";
  if (p.endsAt && new Date(p.endsAt).getTime() <= now) return "EXPIRED";
  if (p.usageLimit != null && p.usedCount >= p.usageLimit) return "USED_UP";
  if (p.startsAt && new Date(p.startsAt).getTime() > now) return "SCHEDULED";
  return "RUNNING";
}

export function promoValueText(p: Promotion): string {
  switch (p.promoType) {
    case "ORDER_PERCENT":
    case "PRODUCT_PERCENT":
      return `Giảm ${p.value}%${p.maxDiscountVnd ? `, tối đa ${formatVnd(p.maxDiscountVnd)}` : ""}`;
    case "ORDER_AMOUNT":
      return `Giảm ${formatVnd(p.value)}`;
    case "PRODUCT_AMOUNT":
      return `Giảm ${formatVnd(p.value)} / sản phẩm`;
    case "PRODUCT_FIXED":
      return `Đồng giá ${formatVnd(p.value)}`;
    case "BUY_X_GET_Y":
      return `Mua ${p.buyQty ?? 1} tặng ${p.getQty ?? 1}${p.getPercent && p.getPercent < 100 ? ` (giảm ${p.getPercent}%)` : ""}`;
    case "FREESHIP":
      return p.value ? `Giảm phí ship tối đa ${formatVnd(p.value)}` : "Miễn phí vận chuyển";
  }
}

