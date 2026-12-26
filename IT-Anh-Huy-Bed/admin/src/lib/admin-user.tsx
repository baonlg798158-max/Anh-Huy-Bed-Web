"use client";

// Người đang đăng nhập Admin và quyền của họ. Menu và trang được ẩn theo đúng quyền mà backend kiểm tra.
import { createContext, useContext } from "react";
import type { AuthPrincipal } from "./types";

export const AdminUserContext = createContext<AuthPrincipal | null>(null);

export function useAdminUser() {
  return useContext(AdminUserContext);
}

export function can(user: AuthPrincipal | null | undefined, ...anyOf: string[]) {
  if (!user) return false;
  if (anyOf.length === 0) return true;
  const perms = user.permissions ?? [];
  return anyOf.some((p) => perms.includes(p));
}

/** Quyền cần có để mở một trang (cần một trong các quyền). Luật đầu tiên khớp sẽ được dùng. */
const ROUTE_RULES: { path: string; exact?: boolean; anyOf: string[] }[] = [
  { path: "/account", anyOf: [] },
  { path: "/settings/audit-logs", anyOf: ["AUDIT_READ"] },
  { path: "/settings", anyOf: ["SETTINGS_WRITE"] },
  { path: "/staff", anyOf: ["SETTINGS_WRITE"] },
  { path: "/finance", anyOf: ["FINANCE_READ"] },
  { path: "/promotions", anyOf: ["PROMOTION_WRITE"] },
  { path: "/inventory", anyOf: ["INVENTORY_READ", "INVENTORY_WRITE"] },
  { path: "/catalog/price-lists", anyOf: ["CATALOG_READ", "CATALOG_WRITE"] },
  { path: "/catalog/products/import", anyOf: ["CATALOG_WRITE"] },
  { path: "/catalog/products/new", anyOf: ["CATALOG_WRITE"] },
  { path: "/catalog", anyOf: ["CATALOG_READ"] },
  { path: "/shipping", exact: true, anyOf: ["SETTINGS_WRITE"] },
  { path: "/shipping/cod", anyOf: ["ORDER_WRITE", "FINANCE_WRITE"] },
  { path: "/shipping", anyOf: ["ORDER_READ", "FULFILLMENT_WRITE"] },
  { path: "/orders/new", anyOf: ["ORDER_WRITE"] },
  { path: "/orders", anyOf: ["ORDER_READ"] },
  { path: "/returns", anyOf: ["ORDER_READ"] },
  { path: "/messages", anyOf: ["CUSTOMER_READ"] },
  { path: "/customers", anyOf: ["CUSTOMER_READ"] },
  { path: "/warranties", anyOf: ["ORDER_READ"] },
];

export function canOpen(user: AuthPrincipal | null | undefined, href: string) {
  const path = href.split("?")[0] || "/";
  for (const r of ROUTE_RULES) {
    const hit = r.exact ? path === r.path : path === r.path || path.startsWith(`${r.path}/`);
    if (hit) return can(user, ...r.anyOf);
  }
  return true;
}
