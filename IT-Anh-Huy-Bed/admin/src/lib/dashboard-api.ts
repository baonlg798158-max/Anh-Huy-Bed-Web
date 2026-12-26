// Trang Tổng quan + phần khách hàng mở rộng (nhóm tự động, công nợ, hồ sơ).
import { adminFetch } from "./admin-api";
import type { ProductRow } from "./finance-api";

const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export interface Kpi { current: number; previous: number }
export interface Kpis {
  ordersPlaced: Kpi; ordersCompleted: Kpi; netRevenueVnd: Kpi | null; grossProfitVnd: Kpi | null;
  avgOrderVnd: Kpi | null; itemsSold: Kpi; newCustomers: Kpi;
}
export interface Todo {
  pendingConfirm: number; drafts: number; toPack: number; shipping: number; unpaid: number; deliveryToday: number;
  returnsWaiting: number; refundWaiting: number; lowStock: number; lowStockThreshold: number; expiringLots: number;
  purchaseDrafts: number; supplierDebtVnd: number | null; customerDebtVnd: number | null; codPendingVnd: number | null;
}
export interface DayPoint { day: string; orders: number; revenueVnd: number | null }
export interface Activity { id: number; actorName: string; action: string; entityType: string; entityId: string | null; label: string | null; at: string }
export interface Dashboard {
  from: string; to: string; prevFrom: string; prevTo: string; showMoney: boolean; kpis: Kpis; todo: Todo;
  byDay: DayPoint[]; topProducts: ProductRow[]; activity: Activity[];
}

export interface GroupRule { id: number; code: string; name: string; groupType: "AUTO" | "MANUAL"; minSpentVnd: number | null; minOrders: number | null; memberCount: number }
export interface DebtOrder { orderId: number; orderCode: string; totalVnd: number; paidVnd: number; remainingVnd: number; createdAt: string }
export interface CustomerProfile {
  customerId: number; tags: string | null; invoiceCompany: string | null; invoiceTaxCode: string | null; invoiceAddress: string | null;
  orderCount: number; totalSpentVnd: number; avgOrderVnd: number; debtVnd: number; firstOrderAt: string | null; lastOrderAt: string | null;
  debtOrders: DebtOrder[];
}

export interface Debtor { customerId: number; fullName: string; phone: string; orders: number; debtVnd: number; oldestAt: string }

export const dashboardApi = {
  debtors: () => adminFetch<Debtor[]>("/admin/customers/debtors"),
  get: (from: string, to: string) => adminFetch<Dashboard>(`/admin/dashboard?from=${from}&to=${to}`),
  groupRules: () => adminFetch<GroupRule[]>("/admin/customer-groups/rules"),
  setRule: (id: number, b: { minSpentVnd: number | null; minOrders: number | null }) =>
    adminFetch<GroupRule[]>(`/admin/customer-groups/${id}/rule`, json("PUT", b)),
  recompute: () => adminFetch<unknown>("/admin/customer-groups/recompute", json("POST")),
  profile: (id: number) => adminFetch<CustomerProfile>(`/admin/customers/${id}/profile`),
  updateProfile: (id: number, b: { tags?: string; invoiceCompany?: string; invoiceTaxCode?: string; invoiceAddress?: string }) =>
    adminFetch<CustomerProfile>(`/admin/customers/${id}/profile`, json("PUT", b)),
};

const ACTION_LABELS: Record<string, string> = {
  ORDER_CREATE: "tạo đơn", ORDER_STATUS_CHANGE: "đổi trạng thái đơn", ORDER_PAYMENT_STATUS_CHANGE: "cập nhật thanh toán đơn",
  ORDER_PAYMENT_RECEIVED: "nhận tiền đơn", ORDER_META_UPDATE: "cập nhật đơn",
  RETURN_CREATE: "tạo phiếu trả", RETURN_RECEIVE: "nhận hàng trả", RETURN_REFUND: "hoàn tiền phiếu trả", RETURN_REJECT: "từ chối phiếu trả", RETURN_CLOSE: "đóng phiếu trả",
  PURCHASE_CREATE: "tạo phiếu nhập", PURCHASE_UPDATE: "sửa phiếu nhập", PURCHASE_RECEIVE: "nhập kho phiếu", PURCHASE_CANCEL: "hủy phiếu nhập", SUPPLIER_PAYMENT: "trả tiền NCC phiếu",
  SUPPLIER_CREATE: "thêm nhà cung cấp", SUPPLIER_UPDATE: "sửa nhà cung cấp",
  STOCKTAKE_CREATE: "tạo phiếu kiểm", STOCKTAKE_BALANCE: "cân bằng kho phiếu kiểm", STOCKTAKE_CANCEL: "hủy phiếu kiểm",
  PRODUCT_CREATE: "thêm sản phẩm", PRODUCT_UPDATE: "sửa sản phẩm", PRODUCT_ARCHIVE: "ẩn sản phẩm",
  VARIANT_CREATE: "thêm phiên bản", VARIANT_UPDATE: "sửa phiên bản", VARIANT_DEACTIVATE: "ngừng phiên bản",
  PRODUCT_IMAGE_ADD: "thêm ảnh sản phẩm", PRODUCT_IMAGE_UPDATE: "sửa ảnh sản phẩm", PRODUCT_IMAGE_DELETE: "xóa ảnh sản phẩm", MEDIA_UPLOAD: "tải ảnh lên",
  CATEGORY_CREATE: "thêm danh mục", CATEGORY_UPDATE: "sửa danh mục", CATEGORY_DELETE: "xóa danh mục",
  CASH_ENTRY_CREATE: "lập phiếu thu/chi", CASH_ENTRY_CANCEL: "hủy phiếu thu/chi",
  CUSTOMER_PROFILE_UPDATE: "sửa hồ sơ khách", CUSTOMER_GROUP_RULE: "đặt điều kiện nhóm khách", CUSTOMER_UPDATE: "sửa khách hàng",
  SETTINGS_UPDATE: "đổi cấu hình", PRICE_LIST_UPDATE: "sửa bảng giá", PROMOTION_CREATE: "tạo khuyến mãi", PROMOTION_UPDATE: "sửa khuyến mãi", CUSTOMER_GROUP_CREATE: "tạo nhóm khách", ATTRIBUTE_CREATE: "thêm thuộc tính", PROMOTION_DELETE: "xóa khuyến mãi",
  SHIPPING_RATE_SAVE: "lưu phí vận chuyển", SHIPPING_RATE_DELETE: "xóa phí vận chuyển",
  STAFF_CREATE: "tạo tài khoản nhân viên", STAFF_UPDATE: "sửa nhân viên", STAFF_RESET_LINK: "gửi link đặt mật khẩu",
  PACKING_START: "bắt đầu soạn đơn", PACKING_DONE: "đóng gói xong đơn", PACKING_CANCEL: "hủy đóng gói đơn", SHIPMENT_STATUS: "cập nhật giao hàng đơn",
  HANDOVER_CREATE: "bàn giao kiện cho ĐVVC", COD_SETTLE: "đối soát COD",
  WARRANTY_CLAIM_CREATE: "tạo yêu cầu bảo hành", WARRANTY_CLAIM_UPDATE: "cập nhật bảo hành",
};

export function actionLabel(a: Activity) {
  const verb = ACTION_LABELS[a.action] ?? a.action.toLowerCase().replaceAll("_", " ");
  return a.label ? `${verb} ${a.label}` : verb;
}

export function activityLink(a: Activity): string | null {
  if (!a.entityId) return null;
  switch (a.entityType) {
    case "ORDER": return `/orders/${a.entityId}`;
    case "RETURN": return `/returns/${a.entityId}`;
    case "PURCHASE_ORDER": return `/inventory/purchase-orders/${a.entityId}`;
    case "STOCKTAKE": return `/inventory/stocktakes/${a.entityId}`;
    case "PRODUCT": return `/catalog/products/${a.entityId}`;
    case "CUSTOMER": return `/customers/${a.entityId}`;
    case "HANDOVER": return "/shipping/handovers";
    default: return null;
  }
}

/** % change vs previous period; null when there is nothing to compare with. */
export function pctChange(k: Kpi): number | null {
  if (k.previous === 0) return null;
  return Math.round(((k.current - k.previous) / Math.abs(k.previous)) * 1000) / 10;
}
