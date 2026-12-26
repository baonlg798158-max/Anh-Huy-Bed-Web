import type {
  FulfillmentStatus,
  OrderStatus,
  PaymentStatus,
} from "@/lib/types";

const vndFormatter = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0,
});

const dateTimeFormatter = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatVnd(amount: number | null | undefined): string {
  if (typeof amount !== "number" || Number.isNaN(amount)) {
    return "0 ₫";
  }
  return vndFormatter.format(amount);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) {
    return "—";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return dateTimeFormatter.format(date);
}

export interface StatusBadgeMeta {
  label: string;
  className: string;
}

export function getOrderStatusMeta(status: OrderStatus): StatusBadgeMeta {
  switch (status) {
    case "DRAFT":
      return {
        label: "Nháp",
        className: "border-[#C6BEB0] bg-[#EFEAE0] text-[#3B464F]",
      };
    case "PENDING_CONFIRMATION":
      return {
        label: "Chờ xác nhận",
        className: "border-[#D9A760] bg-[#FEF6E7] text-[#7A4B08]",
      };
    case "CONFIRMED":
      return {
        label: "Đã xác nhận",
        className: "border-[#8CB3C9] bg-[#EBF4F9] text-[#144761]",
      };
    case "PROCESSING":
      return {
        label: "Đang xử lý",
        className: "border-[#8CB3C9] bg-[#EBF4F9] text-[#144761]",
      };
    case "COMPLETED":
      return {
        label: "Hoàn tất",
        className: "border-[#86B89A] bg-[#ECF7F0] text-[#14532D]",
      };
    case "CANCELLED":
      return {
        label: "Đã hủy",
        className: "border-[#DFA3A3] bg-[#FDF1F1] text-[#991B1B]",
      };
    default:
      return {
        label: status || "Không rõ",
        className: "border-[#C6BEB0] bg-[#EFEAE0] text-[#3B464F]",
      };
  }
}

export function getPaymentStatusMeta(status: PaymentStatus): StatusBadgeMeta {
  switch (status) {
    case "UNPAID":
      return {
        label: "Chưa thanh toán",
        className: "border-[#D9A760] bg-[#FEF6E7] text-[#7A4B08]",
      };
    case "PENDING":
      return {
        label: "Đang chờ thanh toán",
        className: "border-[#D9A760] bg-[#FEF6E7] text-[#7A4B08]",
      };
    case "PARTIALLY_PAID":
      return {
        label: "Thanh toán một phần",
        className: "border-[#8CB3C9] bg-[#EBF4F9] text-[#144761]",
      };
    case "PAID":
      return {
        label: "Đã thanh toán",
        className: "border-[#86B89A] bg-[#ECF7F0] text-[#14532D]",
      };
    case "PARTIALLY_REFUNDED":
      return {
        label: "Hoàn tiền một phần",
        className: "border-[#B9A7D6] bg-[#F5F1FA] text-[#4C1D95]",
      };
    case "REFUNDED":
      return {
        label: "Đã hoàn tiền",
        className: "border-[#B9A7D6] bg-[#F5F1FA] text-[#4C1D95]",
      };
    case "FAILED":
      return {
        label: "Thanh toán thất bại",
        className: "border-[#DFA3A3] bg-[#FDF1F1] text-[#991B1B]",
      };
    default:
      return {
        label: status || "Không rõ",
        className: "border-[#C6BEB0] bg-[#EFEAE0] text-[#3B464F]",
      };
  }
}

export function getFulfillmentStatusMeta(
  status: FulfillmentStatus
): StatusBadgeMeta {
  switch (status) {
    case "UNFULFILLED":
      return {
        label: "Chưa soạn hàng",
        className: "border-[#C6BEB0] bg-[#EFEAE0] text-[#3B464F]",
      };
    case "PICKING":
      return {
        label: "Đang soạn hàng",
        className: "border-[#D9A760] bg-[#FEF6E7] text-[#7A4B08]",
      };
    case "PACKED":
      return {
        label: "Đã đóng gói",
        className: "border-[#8CB3C9] bg-[#EBF4F9] text-[#144761]",
      };
    case "HANDED_OVER":
      return {
        label: "Đã bàn giao vận chuyển",
        className: "border-[#8CB3C9] bg-[#EBF4F9] text-[#144761]",
      };
    case "IN_TRANSIT":
      return {
        label: "Đang giao hàng",
        className: "border-[#8CB3C9] bg-[#EBF4F9] text-[#144761]",
      };
    case "DELIVERED":
      return {
        label: "Đã giao thành công",
        className: "border-[#86B89A] bg-[#ECF7F0] text-[#14532D]",
      };
    case "RETURNING":
      return {
        label: "Đang hoàn hàng",
        className: "border-[#DFA3A3] bg-[#FDF1F1] text-[#991B1B]",
      };
    case "RETURNED":
      return {
        label: "Đã hoàn hàng",
        className: "border-[#DFA3A3] bg-[#FDF1F1] text-[#991B1B]",
      };
    default:
      return {
        label: status || "Không rõ",
        className: "border-[#C6BEB0] bg-[#EFEAE0] text-[#3B464F]",
      };
  }
}
