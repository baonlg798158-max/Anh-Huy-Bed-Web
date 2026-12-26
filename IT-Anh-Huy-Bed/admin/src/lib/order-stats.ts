// Đọc đơn hàng để vẽ biểu đồ báo cáo (dự báo doanh thu, phân bố giá trị đơn).
// Bỏ đơn nháp (DRAFT) và đơn hủy (CANCELLED). Ngày tính theo giờ Việt Nam.
import { adminApi } from "./admin-api";

export const VN_TZ = "Asia/Ho_Chi_Minh";
const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: VN_TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** Ngày YYYY-MM-DD theo giờ Việt Nam của một thời điểm. */
export function vnDay(at: string | Date): string {
  return dayFmt.format(typeof at === "string" ? new Date(at) : at);
}

/** Cộng/trừ số ngày cho một chuỗi YYYY-MM-DD. */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export interface OrderPoint { day: string; totalVnd: number }

/** Mọi đơn (trừ nháp, hủy) đặt từ ngày `from` đến hết ngày `to` (giờ VN). Tối đa `maxPages` trang × 100 đơn. */
export async function loadOrderPoints(from: string, to: string, maxPages = 50): Promise<{ points: OrderPoint[]; truncated: boolean }> {
  const fromDate = new Date(`${from}T00:00:00+07:00`).toISOString();
  const toDate = new Date(`${addDays(to, 1)}T00:00:00+07:00`).toISOString();
  const points: OrderPoint[] = [];
  let page = 0;
  let totalPages = 1;
  while (page < totalPages && page < maxPages) {
    const res = await adminApi.listOrders({ fromDate, toDate, page, size: 100 });
    for (const o of res.items) {
      if (o.orderStatus === "DRAFT" || o.orderStatus === "CANCELLED") continue;
      const day = vnDay(o.createdAt);
      if (day < from || day > to) continue;
      points.push({ day, totalVnd: o.totalVnd ?? 0 });
    }
    totalPages = res.totalPages;
    page++;
  }
  return { points, truncated: page < totalPages };
}

/** Tiền rút gọn cho trục và nhãn: 1,5tr · 850k · 0đ. */
export function shortVnd(v: number): string {
  if (v >= 1_000_000_000) return `${trim(v / 1_000_000_000)} tỷ`;
  if (v >= 1_000_000) return `${trim(v / 1_000_000)}tr`;
  if (v >= 1_000) return `${trim(v / 1_000)}k`;
  return `${Math.round(v)}đ`;
}
function trim(x: number) {
  return (Math.round(x * 10) / 10).toLocaleString("vi-VN");
}
