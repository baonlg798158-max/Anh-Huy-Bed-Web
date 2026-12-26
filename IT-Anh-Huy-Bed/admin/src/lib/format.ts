import type {
  FulfillmentStatus,
  MovementType,
  OrderStatus,
  PaymentStatus,
  ProductStatus,
} from "./types";

const vndFormatter = new Intl.NumberFormat("vi-VN");

export function formatVnd(amount: number | null | undefined): string {
  if (amount == null || Number.isNaN(amount)) return "0 ₫";
  return `${vndFormatter.format(Math.round(amount))} ₫`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export interface BadgeMeta {
  label: string;
  className: string;
}

const NEUTRAL = "border-slate-300 bg-slate-100 text-slate-800";
const INFO = "border-sky-300 bg-sky-50 text-sky-900";
const WARNING = "border-amber-300 bg-amber-50 text-amber-900";
const SUCCESS = "border-emerald-300 bg-emerald-50 text-emerald-900";
const DANGER = "border-red-300 bg-red-50 text-red-900";
const INDIGO = "border-indigo-300 bg-indigo-50 text-indigo-900";

export function getProductStatusMeta(status: ProductStatus | string): BadgeMeta {
  switch (status) {
    case "ACTIVE":
      return { label: "Đang bán", className: SUCCESS };
    case "DRAFT":
      return { label: "Bản nháp", className: WARNING };
    case "ARCHIVED":
      return { label: "Đã lưu trữ", className: NEUTRAL };
    default:
      return { label: status, className: NEUTRAL };
  }
}

export function getOrderStatusMeta(status: OrderStatus | string): BadgeMeta {
  switch (status) {
    case "DRAFT":
      return { label: "Nháp", className: NEUTRAL };
    case "PENDING_CONFIRMATION":
      return { label: "Chờ xác nhận", className: WARNING };
    case "CONFIRMED":
      return { label: "Đã xác nhận", className: INFO };
    case "PROCESSING":
      return { label: "Đang xử lý", className: INDIGO };
    case "COMPLETED":
      return { label: "Hoàn thành", className: SUCCESS };
    case "CANCELLED":
      return { label: "Đã hủy", className: DANGER };
    default:
      return { label: status, className: NEUTRAL };
  }
}

export function getPaymentStatusMeta(status: PaymentStatus | string): BadgeMeta {
  switch (status) {
    case "UNPAID":
      return { label: "Chưa thanh toán", className: WARNING };
    case "PENDING":
      return { label: "Đang chờ TT", className: INFO };
    case "PARTIALLY_PAID":
      return { label: "TT một phần", className: INDIGO };
    case "PAID":
      return { label: "Đã thanh toán", className: SUCCESS };
    case "PARTIALLY_REFUNDED":
      return { label: "Hoàn tiền 1 phần", className: WARNING };
    case "REFUNDED":
      return { label: "Đã hoàn tiền", className: NEUTRAL };
    case "FAILED":
      return { label: "TT thất bại", className: DANGER };
    default:
      return { label: status, className: NEUTRAL };
  }
}

export function getFulfillmentStatusMeta(status: FulfillmentStatus | string): BadgeMeta {
  switch (status) {
    case "UNFULFILLED":
      return { label: "Chưa soạn hàng", className: WARNING };
    case "PICKING":
      return { label: "Đang soạn hàng", className: INFO };
    case "PACKED":
      return { label: "Đã đóng gói", className: INDIGO };
    case "HANDED_OVER":
      return { label: "Đã bàn giao ĐVVC", className: INFO };
    case "IN_TRANSIT":
      return { label: "Đang giao hàng", className: INDIGO };
    case "DELIVERED":
      return { label: "Đã giao thành công", className: SUCCESS };
    case "RETURNING":
      return { label: "Đang hoàn hàng", className: WARNING };
    case "RETURNED":
      return { label: "Đã hoàn hàng", className: DANGER };
    default:
      return { label: status, className: NEUTRAL };
  }
}

export function getCustomerStatusMeta(status: string): BadgeMeta {
  switch (status) {
    case "ACTIVE":
      return { label: "Hoạt động", className: SUCCESS };
    case "INACTIVE":
      return { label: "Tạm ngưng", className: NEUTRAL };
    case "BLOCKED":
      return { label: "Đã khóa", className: DANGER };
    default:
      return { label: status, className: NEUTRAL };
  }
}

export function getMovementTypeMeta(type: MovementType | string): BadgeMeta {
  switch (type) {
    case "PURCHASE_IN":
      return { label: "Nhập mua hàng", className: SUCCESS };
    case "STOCKTAKE_ADJUST":
      return { label: "Điều chỉnh kiểm kê", className: INFO };
    case "FULFILL_OUT":
      return { label: "Xuất đóng gói", className: WARNING };
    case "RESERVE":
      return { label: "Giữ chỗ đơn", className: INDIGO };
    case "RELEASE_RESERVE":
      return { label: "Nhả giữ chỗ", className: NEUTRAL };
    case "TRANSFER_IN":
      return { label: "Chuyển kho đến", className: SUCCESS };
    case "TRANSFER_OUT":
      return { label: "Chuyển kho đi", className: WARNING };
    case "RETURN_RESTOCK":
      return { label: "Nhập hoàn hàng", className: SUCCESS };
    default:
      return { label: type, className: NEUTRAL };
  }
}

export function summarizeJson(value: unknown, maxLen = 120): string {
  if (value == null) return "—";
  try {
    const str = typeof value === "string" ? value : JSON.stringify(value);
    if (str.length <= maxLen) return str;
    return `${str.slice(0, maxLen)}…`;
  } catch {
    return String(value);
  }
}
