// Thanh toán QR tự xác nhận: giao dịch ngân hàng (webhook SePay), khớp tay, cấu hình, giả lập.
import { adminFetch } from "./admin-api";
import type { PageResponse } from "./types";

const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export type TxnStatus = "MATCHED" | "PARTIAL" | "OVERPAID" | "UNMATCHED" | "IGNORED" | "OUTGOING";
export const TXN_STATUS_LABELS: Record<TxnStatus, string> = {
  MATCHED: "Đã khớp đủ", PARTIAL: "Khớp, còn thiếu", OVERPAID: "Khớp, chuyển thừa", UNMATCHED: "Chưa khớp", IGNORED: "Bỏ qua", OUTGOING: "Tiền ra",
};
export interface BankTxn {
  id: number; provider: "SEPAY" | "TEST"; providerTxnId: string; gateway: string | null; accountNumber: string | null; transferType: "IN" | "OUT";
  amountVnd: number; content: string | null; paymentCode: string | null; txnTime: string; status: TxnStatus; orderId: number | null;
  orderCode: string | null; appliedVnd: number; note: string | null; matchedByName: string | null; createdAt: string;
}
export interface BankSummary { unmatchedCount: number; unmatchedVnd: number; todayInVnd: number; todayMatchedCount: number }
export interface PaymentConfig {
  qrEnabled: boolean; bankReady: boolean; autoConfirm: boolean; authMode: "APIKEY" | "HMAC"; hasSecret: boolean; webhookPath: string;
  bankBin: string; bankAccount: string; bankAccountName: string;
}
export interface ProcessResult { transactionId: number; status: TxnStatus; orderCode: string | null; appliedVnd: number; duplicate: boolean }

export interface MomoPending { orderId: number; orderCode: string; customerName: string; customerPhone: string; totalVnd: number; paidVnd: number; orderStatus: string; createdAt: string }

export const bankApi = {
  momoPending: () => adminFetch<MomoPending[]>("/admin/momo-pending"),
  momoReceived: (orderId: number, b?: { amountVnd?: number; reference?: string }) =>
    adminFetch<unknown>(`/admin/orders/${orderId}/momo-received`, json("POST", b ?? {})),
  list: (q: { status?: string; q?: string; page?: number }) => {
    const sp = new URLSearchParams();
    if (q.status) sp.set("status", q.status);
    if (q.q) sp.set("q", q.q);
    sp.set("page", String(q.page ?? 0));
    return adminFetch<PageResponse<BankTxn>>(`/admin/bank-transactions?${sp}`);
  },
  summary: () => adminFetch<BankSummary>("/admin/bank-transactions/summary"),
  match: (id: number, orderCode: string) => adminFetch<ProcessResult>(`/admin/bank-transactions/${id}/match`, json("POST", { orderCode })),
  ignore: (id: number, note?: string) => adminFetch<void>(`/admin/bank-transactions/${id}/ignore`, json("POST", { note })),
  simulate: (b: { orderCode?: string; amountVnd: number; content?: string }) => adminFetch<ProcessResult>("/admin/bank-transactions/simulate", json("POST", b)),
  config: () => adminFetch<PaymentConfig>("/admin/payment-config"),
  saveConfig: (b: { qrEnabled?: boolean; autoConfirm?: boolean; authMode?: string; secret?: string }) => adminFetch<PaymentConfig>("/admin/payment-config", json("PUT", b)),
};

/** Địa chỉ webhook đầy đủ (gốc của API + đường dẫn). */
export function webhookUrl(path: string) {
  const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1";
  try {
    const origin = typeof window === "undefined" ? undefined : window.location.origin;
    return new URL(base, origin).origin + path;
  } catch { return path; }
}

export function randomSecret() {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}
