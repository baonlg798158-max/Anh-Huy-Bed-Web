// Warehouse documents (Sapo "Kho"): suppliers, purchase orders, supplier payments, stocktakes.
import { adminFetch } from "./admin-api";

const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export interface Supplier {
  id: number;
  code: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  taxCode: string | null;
  note: string | null;
  active: boolean;
  totalPurchasedVnd: number;
  paidVnd: number;
  debtVnd: number;
  orderCount: number;
}
export type SupplierInput = Partial<Pick<Supplier, "code" | "phone" | "email" | "address" | "taxCode" | "note" | "active">> & { name: string };

export type PurchaseStatus = "DRAFT" | "RECEIVED" | "CANCELLED";
export const PURCHASE_STATUS_LABELS: Record<string, string> = { DRAFT: "Chưa nhập kho", RECEIVED: "Đã nhập kho", CANCELLED: "Đã hủy" };
export const SUPPLIER_PAY_LABELS: Record<string, string> = { UNPAID: "Chưa trả", PARTIALLY_PAID: "Trả một phần", PAID: "Đã trả đủ" };

export interface PurchaseSummary {
  id: number;
  code: string;
  supplierId: number;
  supplierName: string;
  warehouseId: number;
  warehouseName: string;
  status: PurchaseStatus;
  totalVnd: number;
  paidVnd: number;
  paymentStatus: "UNPAID" | "PARTIALLY_PAID" | "PAID";
  itemCount: number;
  expectedOn: string | null;
  receivedAt: string | null;
  createdAt: string;
}
export interface PurchaseLine {
  id: number;
  variantId: number;
  sku: string;
  productName: string;
  variantLabel: string | null;
  quantity: number;
  unitCostVnd: number;
  lineTotalVnd: number;
  lotCode: string | null;
  expiresOn: string | null;
}
export interface SupplierPayment {
  id: number;
  amountVnd: number;
  method: string;
  reference: string | null;
  note: string | null;
  paidAt: string;
  createdByName: string | null;
}
export interface PurchaseDetail {
  summary: PurchaseSummary;
  subtotalVnd: number;
  discountVnd: number;
  note: string | null;
  createdByName: string | null;
  lines: PurchaseLine[];
  payments: SupplierPayment[];
  returns?: { id: number; code: string; totalVnd: number; refundedVnd: number; createdAt: string }[];
  returnedNetVnd?: number;
}
export interface PurchaseInput {
  supplierId: number;
  warehouseId: number;
  discountVnd?: number;
  note?: string | null;
  expectedOn?: string | null;
  lines: { variantId: number; quantity: number; unitCostVnd: number; lotCode?: string | null; expiresOn?: string | null }[];
}

export interface StocktakeSummary {
  id: number;
  code: string;
  warehouseId: number;
  warehouseName: string;
  status: "DRAFT" | "BALANCED" | "CANCELLED";
  lineCount: number;
  countedCount: number;
  diffCount: number;
  balancedAt: string | null;
  createdAt: string;
  createdByName: string | null;
}
export const STOCKTAKE_STATUS_LABELS: Record<string, string> = { DRAFT: "Đang kiểm", BALANCED: "Đã cân bằng", CANCELLED: "Đã hủy" };
export interface StocktakeLine {
  id: number;
  variantId: number;
  sku: string;
  productName: string;
  variantLabel: string | null;
  systemQty: number;
  countedQty: number | null;
  diff: number | null;
  reason: string | null;
}
export interface StocktakeDetail {
  summary: StocktakeSummary;
  note: string | null;
  lines: StocktakeLine[];
}

type Page<T> = { items: T[]; page: number; size: number; totalItems: number; totalPages: number };

export const stockApi = {
  suppliers: (q?: string, activeOnly = false) =>
    adminFetch<Supplier[]>(`/admin/suppliers?activeOnly=${activeOnly}${q ? `&q=${encodeURIComponent(q)}` : ""}`),
  createSupplier: (b: SupplierInput) => adminFetch<Supplier>("/admin/suppliers", json("POST", b)),
  updateSupplier: (id: number, b: SupplierInput) => adminFetch<Supplier>(`/admin/suppliers/${id}`, json("PUT", b)),

  purchases: (p: { status?: string; supplierId?: number; q?: string; page?: number; size?: number }) => {
    const sp = new URLSearchParams();
    if (p.status) sp.set("status", p.status);
    if (p.supplierId) sp.set("supplierId", String(p.supplierId));
    if (p.q) sp.set("q", p.q);
    sp.set("page", String(p.page ?? 0));
    sp.set("size", String(p.size ?? 20));
    return adminFetch<Page<PurchaseSummary>>(`/admin/purchase-orders?${sp}`);
  },
  purchase: (id: number) => adminFetch<PurchaseDetail>(`/admin/purchase-orders/${id}`),
  createPurchase: (b: PurchaseInput) => adminFetch<PurchaseDetail>("/admin/purchase-orders", json("POST", b)),
  receivePurchase: (id: number) => adminFetch<PurchaseDetail>(`/admin/purchase-orders/${id}/receive`, json("POST")),
  cancelPurchase: (id: number) => adminFetch<PurchaseDetail>(`/admin/purchase-orders/${id}/cancel`, json("POST")),
  paySupplier: (id: number, b: { amountVnd: number; method: string; reference?: string; note?: string }) =>
    adminFetch<PurchaseDetail>(`/admin/purchase-orders/${id}/payments`, json("POST", b)),

  stocktakes: (status?: string) => adminFetch<StocktakeSummary[]>(`/admin/stocktakes${status ? `?status=${status}` : ""}`),
  stocktake: (id: number) => adminFetch<StocktakeDetail>(`/admin/stocktakes/${id}`),
  createStocktake: (b: { warehouseId: number; allProducts?: boolean; variantIds?: number[]; note?: string }) =>
    adminFetch<StocktakeDetail>("/admin/stocktakes", json("POST", b)),
  saveCounts: (id: number, b: { lines?: { variantId: number; countedQty: number | null; reason?: string | null }[]; addVariantIds?: number[]; note?: string }) =>
    adminFetch<StocktakeDetail>(`/admin/stocktakes/${id}`, json("PUT", b)),
  balanceStocktake: (id: number) => adminFetch<StocktakeDetail>(`/admin/stocktakes/${id}/balance`, json("POST")),
  cancelStocktake: (id: number) => adminFetch<StocktakeDetail>(`/admin/stocktakes/${id}/cancel`, json("POST")),
};
