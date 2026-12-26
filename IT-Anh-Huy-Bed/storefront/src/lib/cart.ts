"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

/*
 * Giỏ hàng lưu ở trình duyệt. Chỉ giữ variantId + số lượng + thông tin hiển thị.
 * Giá, khuyến mãi, phí ship, VAT luôn do máy chủ tính qua POST /quotes.
 */

export interface CartItem {
  variantId: number;
  quantity: number;
  productSlug: string;
  productName: string;
  sku: string;
  sizeLabel: string | null;
  colorLabel: string | null;
  imageUrl: string | null;
  unitPriceVnd?: number;
}

export const CART_KEY = "anhhuy_cart_v1";
export const CART_EVENT = "anhhuy:cart-changed";
export const OPEN_CART_DRAWER_EVENT = "anhhuy:open-cart-drawer";
const MAX_QTY = 99;

function read(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CART_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is CartItem =>
        typeof x === "object" &&
        x !== null &&
        typeof (x as CartItem).variantId === "number" &&
        typeof (x as CartItem).quantity === "number"
    );
  } catch {
    return [];
  }
}

function write(items: CartItem[]): void {
  try {
    window.localStorage.setItem(CART_KEY, JSON.stringify(items));
  } catch {
    // Ignore private mode quota error
  }
  window.dispatchEvent(new Event(CART_EVENT));
}

export function openCartDrawer(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(OPEN_CART_DRAWER_EVENT));
  }
}

export function addToCart(
  item: Omit<CartItem, "quantity">,
  quantity = 1,
  options?: { openDrawer?: boolean }
): void {
  const items = read();
  const existing = items.find((i) => i.variantId === item.variantId);
  if (existing) {
    existing.quantity = Math.min(MAX_QTY, existing.quantity + quantity);
    if (item.unitPriceVnd) existing.unitPriceVnd = item.unitPriceVnd;
    if (item.imageUrl) existing.imageUrl = item.imageUrl;
  } else {
    items.push({ ...item, quantity: Math.min(MAX_QTY, Math.max(1, quantity)) });
  }
  write(items);
  const variantText = [item.sizeLabel, item.colorLabel]
    .filter(Boolean)
    .join(" · ");
  toast.success("Đã thêm vào giỏ hàng", {
    description: `${item.productName}${variantText ? ` (${variantText})` : ""} × ${quantity}`,
    action:
      options?.openDrawer === false
        ? {
            label: "Xem giỏ",
            onClick: () => openCartDrawer(),
          }
        : undefined,
  });
  if (options?.openDrawer !== false) {
    openCartDrawer();
  }
}

export function setCartQuantity(variantId: number, quantity: number): void {
  const items = read()
    .map((i) =>
      i.variantId === variantId
        ? { ...i, quantity: Math.min(MAX_QTY, Math.max(0, Math.floor(quantity))) }
        : i
    )
    .filter((i) => i.quantity > 0);
  write(items);
}

export function removeFromCart(variantId: number): void {
  write(read().filter((i) => i.variantId !== variantId));
}

export function clearCart(): void {
  write([]);
}

export function useCart() {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);

  const sync = useCallback(() => {
    setItems(read());
    setReady(true);
  }, []);

  useEffect(() => {
    sync();
    const onStorage = (e: StorageEvent) => {
      if (e.key === CART_KEY || e.key === null) sync();
    };
    window.addEventListener(CART_EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CART_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, [sync]);

  const count = items.reduce((sum, i) => sum + i.quantity, 0);
  return { items, count, ready };
}
