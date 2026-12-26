// Trả hàng nhập, chuyển kho, vị trí lưu kho, quản lý kho (Sapo "Quản lý kho").
import { adminFetch } from "./admin-api";

const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });
type Page<T> = { items: T[]; page: number; size: number; totalItems: number; totalPages: number };

export interface WarehouseRow { id: number; branchId: number; branchName: string; code: string; name: string; active: boolean; locationCount: number }

export interface ReturnableLine {
  poLineId: number; variantId: number; sku: string; productName: string; variantLabel: string | null;
  purchased: number; returned: number; onHand: number; unitCostVnd: number; lotCode: string | null;
}
export interface ReturnSource { purchaseOrderId: number; code: string; supplierName: string; warehouseName: string; totalVnd: number; lines: ReturnableLine[] }
export interface SupplierReturnSummary {
  id: number; code: string; purchaseOrderId: number; purchaseCode: string; supplierId: number; supplierName: string; warehouseName: string;
  totalVnd: number; refundedVnd: number; itemCount: number; createdAt: string;
}
export interface SupplierReturnDetail {
  summary: SupplierReturnSummary; reason: string | null; createdByName: string | null;
  lines: { variantId: number; sku: string; productName: string; variantLabel: string | null; quantity: number; unitCostVnd: number; lineTotalVnd: number; lotCode: string | null }[];
  refunds: { id: number; amountVnd: number; method: string; reference: string | null; note: string | null; receivedAt: string; createdByName: string | null }[];
}

export type TransferStatus = "DRAFT" | "SHIPPING" | "RECEIVED" | "CANCELLED";
export const TRANSFER_STATUS: Record<TransferStatus, { label: string; cls: string }> = {
  DRAFT: { label: "Nháp", cls: "border-slate-200 bg-slate-50 text-slate-700" },
  SHIPPING: { label: "Đang chuyển", cls: "border-sky-200 bg-sky-50 text-sky-700" },
  RECEIVED: { label: "Đã nhận", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  CANCELLED: { label: "Đã hủy", cls: "border-slate-200 bg-slate-100 text-slate-500" },
};
export interface TransferSummary {
  id: number; code: string; fromWarehouseId: number; fromName: string; toWarehouseId: number; toName: string; status: TransferStatus;
  itemCount: number; createdAt: string; shippedAt: string | null; receivedAt: string | null;
}
export interface TransferLine { variantId: number; sku: string; productName: string; variantLabel: string | null; quantity: number; availableAtSource: number }
export interface TransferDetail { summary: TransferSummary; note: string | null; createdByName: string | null; lines: TransferLine[] }
export interface TransferInput { fromWarehouseId: number; toWarehouseId: number; note?: string | null; lines: { variantId: number; quantity: number }[] }

export interface LocationItem { variantId: number; sku: string; productName: string; variantLabel: string | null; onHand: number }
export interface StorageLocation { id: number; warehouseId: number; code: string; name: string | null; note: string | null; active: boolean; items: LocationItem[] }

export const stockOpsApi = {
  warehouses: () => adminFetch<WarehouseRow[]>("/admin/stock/warehouses"),
  saveWarehouse: (id: number | null, b: { branchId: number; code?: string | null; name: string; active?: boolean }) =>
    adminFetch<WarehouseRow>(id ? `/admin/stock/warehouses/${id}` : "/admin/stock/warehouses", json(id ? "PUT" : "POST", b)),

  returns: (p: { q?: string; supplierId?: number; page?: number }) => {
    const sp = new URLSearchParams();
    if (p.q) sp.set("q", p.q);
    if (p.supplierId) sp.set("supplierId", String(p.supplierId));
    sp.set("page", String(p.page ?? 0));
    return adminFetch<Page<SupplierReturnSummary>>(`/admin/supplier-returns?${sp}`);
  },
  returnSource: (poId: number) => adminFetch<ReturnSource>(`/admin/supplier-returns/source/${poId}`),
  supplierReturn: (id: number) => adminFetch<SupplierReturnDetail>(`/admin/supplier-returns/${id}`),
  createReturn: (b: { purchaseOrderId: number; lines: { poLineId: number; quantity: number }[]; reason?: string | null; refundVnd?: number; refundMethod?: string }) =>
    adminFetch<SupplierReturnDetail>("/admin/supplier-returns", json("POST", b)),
  refund: (id: number, b: { amountVnd: number; method: string; reference?: string; note?: string }) =>
    adminFetch<SupplierReturnDetail>(`/admin/supplier-returns/${id}/refunds`, json("POST", b)),

  transfers: (p: { status?: string; q?: string; page?: number }) => {
    const sp = new URLSearchParams();
    if (p.status) sp.set("status", p.status);
    if (p.q) sp.set("q", p.q);
    sp.set("page", String(p.page ?? 0));
    return adminFetch<Page<TransferSummary>>(`/admin/transfers?${sp}`);
  },
  transfer: (id: number) => adminFetch<TransferDetail>(`/admin/transfers/${id}`),
  createTransfer: (b: TransferInput, ship: boolean) => adminFetch<TransferDetail>(`/admin/transfers?ship=${ship}`, json("POST", b)),
  updateTransfer: (id: number, b: TransferInput) => adminFetch<TransferDetail>(`/admin/transfers/${id}`, json("PUT", b)),
  transferAction: (id: number, action: "ship" | "receive" | "cancel") => adminFetch<TransferDetail>(`/admin/transfers/${id}/${action}`, json("POST")),

  locations: (warehouseId?: number, q?: string) => {
    const sp = new URLSearchParams();
    if (warehouseId) sp.set("warehouseId", String(warehouseId));
    if (q) sp.set("q", q);
    return adminFetch<StorageLocation[]>(`/admin/stock/locations?${sp}`);
  },
  saveLocation: (id: number | null, b: { warehouseId: number; code: string; name?: string | null; note?: string | null; active?: boolean }) =>
    adminFetch<StorageLocation>(id ? `/admin/stock/locations/${id}` : "/admin/stock/locations", json(id ? "PUT" : "POST", b)),
  deleteLocation: (id: number) => adminFetch<string>(`/admin/stock/locations/${id}`, json("DELETE")),
  addLocationItem: (id: number, variantId: number) => adminFetch<StorageLocation>(`/admin/stock/locations/${id}/items`, json("POST", { variantId })),
  removeLocationItem: (id: number, variantId: number) => adminFetch<StorageLocation>(`/admin/stock/locations/${id}/items/${variantId}`, json("DELETE")),
};
