// Cấu hình mẫu in (setting print.templates): Hóa đơn bán hàng và Phiếu giao hàng, Mẫu 1/2/3, khổ A4/A5/K80/K57.

export type PaperSize = "A4" | "A5" | "K80" | "K57";
export type DocKind = "invoice" | "shipping";

export interface PrintTemplate {
  layout: 1 | 2 | 3;
  size: PaperSize;
  title: string;
  footer: string;
  logoUrl: string;
  showLogo: boolean;
  showStoreInfo: boolean;
  showSku: boolean;
  showBarcode: boolean;
  showQr: boolean;
  showVat: boolean;
  showSignatures: boolean;
  showItems: boolean;
  showPrices: boolean;
  showNote: boolean;
  showCod: boolean;
}
export type PrintTemplates = Record<DocKind, PrintTemplate>;

export const DEFAULT_TEMPLATES: PrintTemplates = {
  invoice: {
    layout: 1, size: "A5", title: "HÓA ĐƠN BÁN HÀNG", footer: "Cảm ơn quý khách đã mua hàng tại Ánh Huy Bed!", logoUrl: "",
    showLogo: true, showStoreInfo: true, showSku: true, showBarcode: true, showQr: false, showVat: false, showSignatures: true,
    showItems: true, showPrices: true, showNote: true, showCod: true,
  },
  shipping: {
    layout: 1, size: "A5", title: "PHIẾU GIAO HÀNG", footer: "Vui lòng kiểm tra hàng trước khi nhận.", logoUrl: "",
    showLogo: true, showStoreInfo: true, showSku: true, showBarcode: true, showQr: false, showVat: false, showSignatures: true,
    showItems: true, showPrices: false, showNote: true, showCod: true,
  },
};

export const SIZE_LABELS: Record<PaperSize, string> = { A4: "A4 (210 × 297 mm)", A5: "A5 (148 × 210 mm)", K80: "K80 (giấy nhiệt 80 mm)", K57: "K57 (giấy nhiệt 57 mm)" };
export const LAYOUT_LABELS: Record<1 | 2 | 3, { name: string; hint: string }> = {
  1: { name: "Mẫu 1 · Cổ điển", hint: "Bảng kẻ rõ ràng, hợp A4/A5" },
  2: { name: "Mẫu 2 · Hiện đại", hint: "Tiêu đề nổi bật, khối tổng tiền" },
  3: { name: "Mẫu 3 · Gọn", hint: "Kiểu hóa đơn máy in nhiệt K80/K57" },
};

export function parseTemplates(raw: string | undefined | null): PrintTemplates {
  let j: Partial<Record<DocKind, Partial<PrintTemplate>>> = {};
  try { j = raw ? JSON.parse(raw) : {}; } catch { j = {}; }
  const one = (k: DocKind): PrintTemplate => {
    const v = { ...DEFAULT_TEMPLATES[k], ...(j[k] ?? {}) } as PrintTemplate;
    if (!v.title?.trim()) v.title = DEFAULT_TEMPLATES[k].title;
    return v;
  };
  return { invoice: one("invoice"), shipping: one("shipping") };
}

/** Bề rộng vùng in (mm), cỡ chữ (px) và CSS @page cho từng khổ giấy. */
export function paper(size: PaperSize) {
  switch (size) {
    case "A4": return { widthMm: 190, font: 13, page: "size: A4 portrait; margin: 10mm", narrow: false };
    case "A5": return { widthMm: 132, font: 12, page: "size: A5 portrait; margin: 8mm", narrow: false };
    case "K80": return { widthMm: 72, font: 11, page: "size: 80mm auto; margin: 3mm 4mm", narrow: true };
    case "K57": return { widthMm: 50, font: 10, page: "size: 57mm auto; margin: 2mm 3mm", narrow: true };
  }
}

export interface PrintStore { name: string; phone: string; address: string; taxCode: string; bankBin: string; bankAccount: string; bankName: string }
export function storeFrom(s: Record<string, string>): PrintStore {
  return {
    name: s["store.name"] || "Ánh Huy Bed", phone: s["store.phone"] || "", address: s["store.address"] || "", taxCode: s["store.tax_code"] || "",
    bankBin: s["payment.bank_bin"] || "", bankAccount: s["payment.bank_account"] || "", bankName: s["payment.bank_account_name"] || "",
  };
}

export interface DocLine { name: string; sku: string; variant: string; qty: number; unitPrice: number; total: number }
export interface InvoiceData {
  code: string; createdAt: string; channel: string; customerName: string; customerPhone: string; address: string;
  staffName: string | null; deliveryDate: string | null; carrier: string | null; lines: DocLine[];
  subtotal: number; discount: number; shippingFee: number; tax: number; total: number; paid: number; remaining: number; note: string | null;
}
export interface ShippingData {
  code: string; orderCode: string; carrier: string; tracking: string | null; customerName: string; customerPhone: string; address: string;
  lines: DocLine[]; cod: number; total: number; note: string | null; weightG: number | null; createdAt: string;
}

export const SAMPLE_INVOICE: InvoiceData = {
  code: "AHB-20261215-0012", createdAt: new Date().toISOString(), channel: "Showroom", customerName: "Nguyễn Minh Anh", customerPhone: "0909 111 222",
  address: "128 Cộng Hòa, Phường 13, Tân Bình, TP. Hồ Chí Minh", staffName: "Trần Thu Hà", deliveryDate: "2026-12-18", carrier: "Giao Hàng Nhanh",
  lines: [
    { name: "Nệm Cao Su Thiên Nhiên", sku: "NCSTN-1M6-XN-15CM", variant: "1m6×2m · Xám nhạt · 15cm", qty: 1, unitPrice: 11_500_000, total: 11_500_000 },
    { name: "Chăn lụa mát", sku: "CHAN-LUA-01", variant: "2m×2m2 · Kem", qty: 2, unitPrice: 890_000, total: 1_780_000 },
  ],
  subtotal: 13_280_000, discount: 500_000, shippingFee: 0, tax: 1_161_818, total: 12_780_000, paid: 2_000_000, remaining: 10_780_000,
  note: "Giao giờ hành chính, gọi trước 30 phút.",
};
export const SAMPLE_SHIPPING: ShippingData = {
  code: "DG000012", orderCode: "AHB-20261215-0012", carrier: "Giao Hàng Nhanh", tracking: "GHN5KX29A7", customerName: "Nguyễn Minh Anh",
  customerPhone: "0909 111 222", address: "128 Cộng Hòa, Phường 13, Tân Bình, TP. Hồ Chí Minh", lines: SAMPLE_INVOICE.lines,
  cod: 10_780_000, total: 12_780_000, note: "Cho xem hàng, không cho thử.", weightG: 18_500, createdAt: new Date().toISOString(),
};

export function vietQrUrl(store: PrintStore, amount: number, info: string): string | null {
  if (!store.bankBin || !store.bankAccount || amount <= 0) return null;
  return `https://img.vietqr.io/image/${store.bankBin}-${store.bankAccount}-compact2.png?amount=${Math.round(amount)}&addInfo=${encodeURIComponent(info)}&accountName=${encodeURIComponent(store.bankName)}`;
}

/** CSS dùng chung cho trang in: khổ giấy + ẩn nút + mỗi chứng từ một trang. */
export function printCss(size: PaperSize) {
  const p = paper(size);
  return `@page { ${p.page} } @media print { .no-print { display: none !important } .print-doc { break-after: page; margin: 0 !important; box-shadow: none !important } body { background: #fff !important } }`;
}
