"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/inventory", label: "Tồn kho" },
  { href: "/inventory/purchase-orders", label: "Nhập hàng" },
  { href: "/inventory/stocktakes", label: "Kiểm kho" },
  { href: "/inventory/suppliers", label: "Nhà cung cấp" },
];

/** Sub-navigation shared by the warehouse screens. */
export default function StockTabs({ show = false }: { show?: boolean }) {
  const path = usePathname();
  // Thanh menu bên trái đã có đủ mục "Quản lý kho" nên mặc định ẩn thanh tab này.
  if (!show) return null;
  return (
    <nav className="flex flex-wrap gap-1 border-b border-[var(--border-subtle)]" aria-label="Kho">
      {TABS.map((t) => {
        const active = t.href === "/inventory" ? path === "/inventory" : path.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${active ? "border-[var(--brand-primary)] font-semibold text-[var(--brand-primary)]" : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
