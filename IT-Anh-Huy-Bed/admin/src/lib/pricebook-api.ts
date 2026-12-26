// Bảng giá (Sapo): theo chi nhánh / nhóm khách / kênh bán, giá riêng từng phiên bản, xuất / nhập file.
import { adminFetch } from "./admin-api";
import type { FileDto } from "./product-file-api";

const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export type PriceScope = "ALL" | "BRANCH" | "GROUP" | "CHANNEL";
export type PriceAdjust = "NONE" | "DECREASE_PERCENT" | "INCREASE_PERCENT" | "DECREASE_AMOUNT" | "INCREASE_AMOUNT";
export const SCOPE_LABELS: Record<PriceScope, string> = {
  ALL: "Tất cả",
  BRANCH: "Theo chi nhánh",
  GROUP: "Theo nhóm khách hàng",
  CHANNEL: "Theo kênh bán hàng",
};
export const ADJUST_LABELS: Record<PriceAdjust, string> = {
  NONE: "Không điều chỉnh (chỉ giá riêng)",
  DECREASE_PERCENT: "Giảm theo %",
  INCREASE_PERCENT: "Tăng theo %",
  DECREASE_AMOUNT: "Giảm số tiền",
  INCREASE_AMOUNT: "Tăng số tiền",
};

export interface PriceBook {
  id: number;
  code: string;
  name: string;
  scopeType: PriceScope;
  targets: string[];
  targetLabels: string[];
  adjustType: PriceAdjust;
  adjustValue: number;
  rounding: number;
  active: boolean;
  groupId: number | null;
  priceCount: number;
  note: string | null;
  updatedAt: string;
}
export interface PriceBookRequest {
  code: string | null;
  name: string;
  scopeType: PriceScope;
  targets: string[];
  adjustType: PriceAdjust;
  adjustValue: number;
  rounding: number;
  active: boolean;
  note: string | null;
}
export interface PriceRow {
  variantId: number;
  productId: number;
  sku: string;
  productName: string;
  sizeLabel: string | null;
  colorLabel: string | null;
  basePriceVnd: number;
  priceVnd: number | null;
  effectivePriceVnd: number;
}
export interface PriceBookDetail { list: PriceBook; prices: PriceRow[] }
export interface PriceImportRow { row: number; listCode: string; sku: string; priceVnd: number | null; action: "SET" | "REMOVE" | "ERROR"; message: string }
export interface PriceImportResult { applied: boolean; total: number; updates: number; removals: number; errors: number; rows: PriceImportRow[] }

export const pricebookApi = {
  list: () => adminFetch<PriceBook[]>("/admin/pricebooks"),
  get: (id: number) => adminFetch<PriceBookDetail>(`/admin/pricebooks/${id}`),
  save: (id: number | null, b: PriceBookRequest) =>
    adminFetch<PriceBook>(id ? `/admin/pricebooks/${id}` : "/admin/pricebooks", json(id ? "PUT" : "POST", b)),
  remove: (id: number) => adminFetch<string>(`/admin/pricebooks/${id}`, json("DELETE")),
  setPrices: (id: number, items: { variantId: number; priceVnd: number | null }[]) =>
    adminFetch<PriceBookDetail>(`/admin/pricebooks/${id}/prices`, json("PUT", items)),
  export: (listId?: number) => adminFetch<FileDto>(`/admin/pricebooks/export${listId ? `?listId=${listId}` : ""}`),
  import: (file: File, apply: boolean, listId?: number) => {
    const fd = new FormData();
    fd.append("file", file);
    return adminFetch<PriceImportResult>(`/admin/pricebooks/import?apply=${apply}${listId ? `&listId=${listId}` : ""}`, { method: "POST", body: fd });
  },
};

/** Giá sau điều chỉnh, giống máy chủ (để xem trước). */
export function adjustedPrice(base: number, type: PriceAdjust, value: number, rounding: number) {
  let p = base;
  if (type === "DECREASE_PERCENT") p = Math.floor((base * (100 - value)) / 100);
  if (type === "INCREASE_PERCENT") p = Math.floor((base * (100 + value)) / 100);
  if (type === "DECREASE_AMOUNT") p = Math.max(0, base - value);
  if (type === "INCREASE_AMOUNT") p = base + value;
  if (rounding > 0) p = Math.round(p / rounding) * rounding;
  return Math.max(0, p);
}
