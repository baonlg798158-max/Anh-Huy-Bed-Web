"use client";

import { useEffect, useState } from "react";
import { ApiError, apiFetch, CUSTOMER_AUTH_EVENT, ensureCustomerSession, getCustomerToken } from "@/lib/api-client";

/*
 * Kho voucher của khách.
 * - Danh sách voucher = mã khuyến mại đang chạy mà Admin tạo ở Khuyến mại (hình thức "Mã").
 * - Đã đăng nhập: voucher lưu vào tài khoản (máy chủ). Khách vãng lai: lưu ở trình duyệt.
 *   Khi khách đăng nhập, voucher đã lưu trên trình duyệt được chuyển vào tài khoản.
 * - Số tiền giảm luôn do máy chủ tính lúc báo giá; ở đây chỉ hiển thị và gợi ý.
 */

export interface Voucher {
  id: number;
  code: string;
  name: string;
  promoType: string;
  kind: "PRODUCT" | "ORDER" | "SHIP" | "GIFT";
  value: number;
  maxDiscountVnd: number | null;
  minOrderVnd: number;
  minQty: number | null;
  endsAt: string | null;
  remaining: number | null;
  oncePerCustomer: boolean;
  provinceLimited: boolean;
  scope: "ALL" | "PRODUCTS" | "VARIANTS" | "CATEGORIES" | "GROUPS" | "CUSTOMERS";
  productIds: number[];
  variantIds: number[];
  categoryIds: number[];
  buyQty: number | null;
  getQty: number | null;
  getPercent: number | null;
  saved: boolean;
}

const LOCAL_KEY = "anhhuy_saved_vouchers_v1";
const PENDING_KEY = "anhhuy_pending_coupon";
const EVENT = "anhhuy:vouchers-changed";
export const PENDING_COUPON_EVENT = "anhhuy:pending-coupon";

interface State {
  vouchers: Voucher[];
  saved: number[];
  loggedIn: boolean;
  ready: boolean;
  error: string | null;
}

let state: State = { vouchers: [], saved: [], loggedIn: false, ready: false, error: null };
let loading: Promise<void> | null = null;
let loadedFor: string | null = null;

function emit(next: Partial<State>) {
  state = { ...state, ...next };
  window.dispatchEvent(new Event(EVENT));
}

function readLocal(): number[] {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? "[]") as unknown;
    return Array.isArray(raw) ? raw.filter((x): x is number => Number.isInteger(x) && x > 0).slice(0, 100) : [];
  } catch {
    return [];
  }
}

function writeLocal(ids: number[]) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(ids.slice(0, 100)));
  } catch {
    /* chế độ riêng tư */
  }
}

function sanitize(list: unknown): Voucher[] {
  if (!Array.isArray(list)) return [];
  return list.filter(
    (v): v is Voucher =>
      typeof v === "object" && v !== null && typeof (v as Voucher).id === "number" && typeof (v as Voucher).code === "string",
  );
}

async function load(): Promise<void> {
  const hasSession = await ensureCustomerSession();
  try {
    if (hasSession) {
      let list = sanitize(await apiFetch<Voucher[]>("/me/vouchers", { auth: true }));
      // Chuyển voucher đã lưu trên trình duyệt (lúc chưa đăng nhập) vào tài khoản.
      const local = readLocal();
      const toMove = local.filter((id) => list.some((v) => v.id === id && !v.saved));
      for (const id of toMove) {
        try {
          list = sanitize(await apiFetch<Voucher[]>("/me/vouchers", { method: "POST", auth: true, body: JSON.stringify({ promotionId: id }) }));
        } catch {
          /* voucher hết hạn hoặc đủ số lượng: bỏ qua */
        }
      }
      if (local.length) writeLocal([]);
      emit({ vouchers: list, saved: list.filter((v) => v.saved).map((v) => v.id), loggedIn: true, ready: true, error: null });
      return;
    }
  } catch (e) {
    // Phiên đăng nhập hết hạn: dùng như khách vãng lai.
    if (!(e instanceof ApiError) || (e.status !== 401 && e.status !== 403)) {
      emit({ ready: true, error: "Chưa tải được voucher" });
      return;
    }
  }
  try {
    const list = sanitize(await apiFetch<Voucher[]>("/vouchers"));
    const local = readLocal();
    const saved = local.filter((id) => list.some((v) => v.id === id));
    if (saved.length !== local.length) writeLocal(saved);
    emit({ vouchers: list, saved, loggedIn: false, ready: true, error: null });
  } catch {
    emit({ ready: true, error: "Chưa tải được voucher" });
  }
}

function ensureLoaded(force = false) {
  const who = getCustomerToken() ? "me" : "guest";
  if (!force && loadedFor === who && (state.ready || loading)) return;
  loadedFor = who;
  loading = load().finally(() => {
    loading = null;
  });
}

export async function saveVoucher(id: number): Promise<void> {
  if (state.saved.includes(id)) return;
  if (state.loggedIn) {
    const list = sanitize(await apiFetch<Voucher[]>("/me/vouchers", { method: "POST", auth: true, body: JSON.stringify({ promotionId: id }) }));
    emit({ vouchers: list, saved: list.filter((v) => v.saved).map((v) => v.id) });
  } else {
    const saved = [...state.saved, id];
    writeLocal(saved);
    emit({ saved });
  }
}

export async function unsaveVoucher(id: number): Promise<void> {
  if (state.loggedIn) {
    const list = sanitize(await apiFetch<Voucher[]>(`/me/vouchers/${id}`, { method: "DELETE", auth: true }));
    emit({ vouchers: list, saved: list.filter((v) => v.saved).map((v) => v.id) });
  } else {
    const saved = state.saved.filter((x) => x !== id);
    writeLocal(saved);
    emit({ saved });
  }
}

export function useVouchers() {
  const [snap, setSnap] = useState<State>(state);
  useEffect(() => {
    const sync = () => setSnap(state);
    const onAuth = () => ensureLoaded(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === LOCAL_KEY && !state.loggedIn) emit({ saved: readLocal() });
    };
    window.addEventListener(EVENT, sync);
    window.addEventListener(CUSTOMER_AUTH_EVENT, onAuth);
    window.addEventListener("storage", onStorage);
    ensureLoaded();
    sync();
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener(CUSTOMER_AUTH_EVENT, onAuth);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  const savedList = snap.vouchers.filter((v) => snap.saved.includes(v.id));
  return { ...snap, savedList };
}

/* ----------------------------------------------------- mã chọn sẵn cho thanh toán */

export function setPendingCoupon(code: string | null) {
  try {
    if (code) sessionStorage.setItem(PENDING_KEY, code.toUpperCase());
    else sessionStorage.removeItem(PENDING_KEY);
  } catch {
    /* bỏ qua */
  }
  window.dispatchEvent(new Event(PENDING_COUPON_EVENT));
}

export function getPendingCoupon(): string | null {
  try {
    const c = sessionStorage.getItem(PENDING_KEY);
    return c && /^[A-Z0-9_-]{3,40}$/.test(c) ? c : null;
  } catch {
    return null;
  }
}

/* ----------------------------------------------------- hiển thị */

function shortVnd(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}tr`;
  if (n >= 1000) return `${Math.round(n / 1000)}k`;
  return `${n}đ`;
}

/** Dòng chính của voucher, ví dụ "Giảm 10%", "Giảm 200k", "Miễn phí vận chuyển". */
export function voucherHeadline(v: Voucher): string {
  switch (v.promoType) {
    case "ORDER_PERCENT":
    case "PRODUCT_PERCENT":
      return `Giảm ${v.value}%`;
    case "ORDER_AMOUNT":
    case "PRODUCT_AMOUNT":
      return `Giảm ${shortVnd(v.value)}`;
    case "PRODUCT_FIXED":
      return `Đồng giá ${shortVnd(v.value)}`;
    case "FREESHIP":
      return v.value > 0 ? `Giảm ${shortVnd(v.value)} phí ship` : "Miễn phí vận chuyển";
    case "BUY_X_GET_Y":
      return (v.getPercent ?? 100) >= 100
        ? `Mua ${v.buyQty ?? 1} tặng ${v.getQty ?? 1}`
        : `Mua ${v.buyQty ?? 1}, giảm ${v.getPercent}% món thứ ${(v.buyQty ?? 1) + 1}`;
    default:
      return v.name;
  }
}

/** Điều kiện ngắn gọn: đơn tối thiểu, giảm tối đa, hạn dùng. */
export function voucherConditions(v: Voucher): string[] {
  const out: string[] = [];
  if (v.minOrderVnd > 0) out.push(`Đơn từ ${shortVnd(v.minOrderVnd)}`);
  if (v.minQty) out.push(`Mua từ ${v.minQty} sản phẩm`);
  if (v.maxDiscountVnd && v.promoType.endsWith("_PERCENT")) out.push(`Tối đa ${shortVnd(v.maxDiscountVnd)}`);
  if (v.scope !== "ALL" && (v.kind === "PRODUCT" || v.kind === "GIFT")) out.push("Sản phẩm chọn lọc");
  if (v.provinceLimited) out.push("Một số tỉnh");
  if (v.endsAt) {
    const d = new Date(v.endsAt);
    if (!Number.isNaN(d.getTime())) out.push(`HSD ${d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })}`);
  }
  if (v.remaining != null && v.remaining <= 20) out.push(`Còn ${v.remaining} lượt`);
  return out;
}

/** Voucher có dùng được khi mua sản phẩm này không. */
export function voucherFitsProduct(v: Voucher, p: { id: number; categoryId: number; variantIds: number[] }): boolean {
  if (v.kind === "ORDER" || v.kind === "SHIP") return true;
  switch (v.scope) {
    case "PRODUCTS":
      return v.productIds.includes(p.id) || p.variantIds.some((id) => v.variantIds.includes(id));
    case "VARIANTS":
      return p.variantIds.some((id) => v.variantIds.includes(id));
    case "CATEGORIES":
      return v.categoryIds.includes(p.categoryId);
    default:
      return true;
  }
}

/** Voucher giảm riêng cho sản phẩm (không phải giảm cả đơn). */
export function voucherIsProductSpecific(v: Voucher): boolean {
  return (v.kind === "PRODUCT" || v.kind === "GIFT") && v.scope !== "ALL";
}
