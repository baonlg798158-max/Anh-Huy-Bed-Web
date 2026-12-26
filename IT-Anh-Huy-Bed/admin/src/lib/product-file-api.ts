// Sản phẩm: xuất/nhập file Excel và dữ liệu in tem mã vạch.
import { adminFetch } from "./admin-api";

export interface FileDto { fileName: string; base64: string }
export interface RowResult { row: number; action: "CREATE_PRODUCT" | "CREATE_VARIANT" | "UPDATE" | "UNCHANGED" | "ERROR"; sku: string | null; name: string | null; message: string }
export interface ImportResult { applied: boolean; total: number; createProducts: number; createVariants: number; updates: number; unchanged: number; errors: number; rows: RowResult[] }
export interface LabelItem { variantId: number; productName: string; sku: string; barcode: string | null; sizeLabel: string | null; colorLabel: string | null; thicknessLabel: string | null; priceVnd: number }

export const productFileApi = {
  export: (includeArchived = false) => adminFetch<FileDto>(`/admin/products/export?includeArchived=${includeArchived}`),
  template: () => adminFetch<FileDto>("/admin/products/import-template"),
  import: (file: File, apply: boolean) => {
    const fd = new FormData();
    fd.append("file", file);
    return adminFetch<ImportResult>(`/admin/products/import?apply=${apply}`, { method: "POST", body: fd });
  },
  labels: (ids: number[]) => adminFetch<LabelItem[]>(`/admin/products/labels?ids=${ids.join(",")}`),
};

/** Save a base64 file from the API to the user's computer. */
export function saveFile(f: FileDto) {
  const bin = atob(f.base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = f.fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
