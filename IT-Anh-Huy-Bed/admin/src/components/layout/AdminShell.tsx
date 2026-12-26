"use client";

import { Fragment, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  BarChart3,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessagesSquare,
  Package,
  PackageCheck,
  QrCode,
  Settings,
  ShieldCheck,
  TicketPercent,
  Truck,
  UserCheck,
  Users,
  Wallet,
  Warehouse,
  X,
} from "lucide-react";
import { AdminApiError, adminApi } from "@/lib/admin-api";
import { dashboardApi } from "@/lib/dashboard-api";
import { shippingApi } from "@/lib/shipping-api";
import { chatApi } from "@/lib/chat-api";
import type { AuthPrincipal } from "@/lib/types";
import { AccountMenu } from "@/components/ux/AccountMenu";
import { AdminUserContext, can, canOpen } from "@/lib/admin-user";

interface SubItem {
  label: string;
  href: string;
  /** Key into the live counters shown on the right of the item. */
  count?: "pendingConfirm" | "toPick" | "picking" | "packed";
}
interface NavGroup {
  label: string;
  icon: typeof LayoutDashboard;
  href?: string;
  items?: SubItem[];
  /** Số đếm hiện bên phải mục (dạng chấm đỏ). */
  badge?: "chat";
}

/** Sapo-style menu: groups open into sub-items. */
const NAV: NavGroup[] = [
  { label: "Tổng quan", href: "/", icon: LayoutDashboard },
  { label: "Tin nhắn", href: "/messages", icon: MessagesSquare, badge: "chat" },
  {
    label: "Đơn hàng", icon: ClipboardList, items: [
      { label: "Tạo đơn hàng", href: "/orders/new" },
      { label: "Danh sách đơn hàng", href: "/orders" },
      { label: "Đơn hàng nháp", href: "/orders?tab=DRAFT" },
      { label: "Trả hàng", href: "/returns" },
      { label: "Đơn chưa hoàn tất", href: "/orders?tab=IN_PROGRESS" },
    ],
  },
  {
    label: "Xử lý đơn hàng", icon: PackageCheck, items: [
      { label: "Chờ xác nhận", href: "/orders?tab=NEW", count: "pendingConfirm" },
      { label: "Chờ xử lý", href: "/shipping/packing?step=TO_PICK", count: "toPick" },
      { label: "In & đóng gói", href: "/shipping/packing?step=PICKING", count: "picking" },
      { label: "Bàn giao kiện hàng", href: "/shipping/packing?step=PACKED", count: "packed" },
      { label: "Tất cả kiện hàng", href: "/shipping/fulfillments" },
      { label: "Quét đóng gói", href: "/shipping/scan-pack" },
      { label: "Quét kiểm hàng", href: "/shipping/scan-check" },
      { label: "Biên bản bàn giao", href: "/shipping/handovers" },
      { label: "Quét nhận hàng hoàn", href: "/shipping/scan-returns" },
    ],
  },
  {
    label: "Vận chuyển", icon: Truck, items: [
      { label: "Tổng quan vận đơn", href: "/shipping/shipments" },
      { label: "Đối soát COD", href: "/shipping/cod" },
      { label: "Đơn vị vận chuyển & phí", href: "/shipping" },
    ],
  },
  {
    label: "Sản phẩm", icon: Package, items: [
      { label: "Danh sách sản phẩm", href: "/catalog/products" },
      { label: "Danh mục sản phẩm", href: "/catalog/categories" },
      { label: "Bảng giá", href: "/catalog/price-lists" },
      { label: "Nhập / xuất file", href: "/catalog/products/import" },
      { label: "In tem mã vạch", href: "/catalog/products/labels" },
    ],
  },
  {
    label: "Quản lý kho", icon: Warehouse, items: [
      { label: "Tồn kho", href: "/inventory" },
      { label: "Đặt hàng nhập", href: "/inventory/purchase-orders?status=DRAFT" },
      { label: "Nhập hàng", href: "/inventory/purchase-orders" },
      { label: "Trả hàng nhập", href: "/inventory/supplier-returns" },
      { label: "Chuyển kho", href: "/inventory/transfers" },
      { label: "Kiểm kho", href: "/inventory/stocktakes" },
      { label: "Nhà cung cấp", href: "/inventory/suppliers" },
      { label: "Vị trí lưu kho", href: "/inventory/locations" },
    ],
  },
  {
    label: "Khách hàng", icon: Users, items: [
      { label: "Danh sách khách hàng", href: "/customers" },
      { label: "Bảo hành", href: "/warranties" },
    ],
  },
  {
    label: "Khuyến mại", icon: TicketPercent, items: [
      { label: "Mã khuyến mại", href: "/promotions?mode=CODE" },
      { label: "Chương trình khuyến mại", href: "/promotions?mode=AUTO" },
    ],
  },
  { label: "Sổ quỹ", href: "/finance/cashbook", icon: Wallet },
  { label: "Thanh toán QR & MoMo", href: "/finance/bank-payments", icon: QrCode },
  { label: "Báo cáo", href: "/finance/reports", icon: BarChart3 },
  {
    label: "Cấu hình", icon: Settings, items: [
      { label: "Cài đặt chung", href: "/settings/general" },
      { label: "Nhân viên & phân quyền", href: "/staff" },
      { label: "Cấu hình mẫu in", href: "/settings/print-templates" },
      { label: "Nhật ký hệ thống", href: "/settings/audit-logs" },
    ],
  },
];

function splitHref(href: string) {
  const [path, query = ""] = href.split("?");
  return { path, query: new URLSearchParams(query) };
}

/** A sub-item is active when the path matches and every query param in its link is present in the URL. */
function itemScore(href: string, pathname: string, search: string) {
  const { path, query } = splitHref(href);
  const cur = new URLSearchParams(search);
  const pathOk = path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`);
  if (!pathOk) return -1;
  for (const [k, v] of query) if (cur.get(k) !== v) return -1;
  return path.length * 10 + [...query].length;
}

function SearchWatcher({ onChange }: { onChange: (s: string) => void }) {
  const sp = useSearchParams();
  const s = sp.toString();
  useEffect(() => onChange(s), [s, onChange]);
  return null;
}

export default function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthPrincipal | null>(null);
  const [authState, setAuthState] = useState<"loading" | "authenticated" | "error">("loading");
  const [authError, setAuthError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const onSearch = useCallback((s: string) => setSearch(s), []);
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [counts, setCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    setCollapsed(localStorage.getItem("admin.nav.collapsed") === "1");
  }, []);

  // Menu theo quyền: mục nào người này không được mở thì không hiện.
  const nav = useMemo(() => NAV.flatMap((g) => {
    if (g.href) return canOpen(user, g.href) ? [g] : [];
    const items = g.items!.filter((i) => canOpen(user, i.href));
    return items.length ? [{ ...g, items }] : [];
  }), [user]);

  // Best-matching menu entry for the current URL (path + query).
  const activeHref = useMemo(() => {
    let best = { href: "", score: -1 };
    for (const g of nav) {
      for (const it of g.items ?? (g.href ? [{ label: g.label, href: g.href }] : [])) {
        const sc = itemScore(it.href, pathname, search);
        if (sc > best.score) best = { href: it.href, score: sc };
      }
    }
    return best.href;
  }, [pathname, search, nav]);

  // Open the group that holds the current page.
  useEffect(() => {
    const g = nav.find((x) => x.items?.some((i) => i.href === activeHref));
    if (g) setOpen((o) => (o[g.label] ? o : { ...o, [g.label]: true }));
  }, [activeHref, nav]);

  // Live counters for "Xử lý đơn hàng" (tính ngày theo múi giờ Việt Nam).
  useEffect(() => {
    if (authState !== "authenticated" || !can(user, "ORDER_READ", "FULFILLMENT_WRITE")) return;
    const vnToday = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
    shippingApi.counts().then((c) => setCounts((x) => ({ ...x, toPick: c.toPick, picking: c.picking, packed: c.packed }))).catch(() => undefined);
    dashboardApi.get(vnToday, vnToday).then((d) => setCounts((x) => ({ ...x, pendingConfirm: d.todo.pendingConfirm }))).catch(() => undefined);
  }, [pathname, authState, user]);

  // Tin nhắn chưa đọc từ khách (chat trên web): hỏi lại mỗi 20 giây.
  useEffect(() => {
    if (authState !== "authenticated" || !can(user, "CUSTOMER_READ")) return;
    const load = () => chatApi.unread().then((u) => setCounts((x) => ({ ...x, chat: u.conversations }))).catch(() => undefined);
    void load();
    const t = setInterval(() => document.visibilityState === "visible" && void load(), 20_000);
    window.addEventListener("anhhuy:chat-read", load);
    return () => {
      clearInterval(t);
      window.removeEventListener("anhhuy:chat-read", load);
    };
  }, [authState, user]);

  function toggleCollapsed() {
    setCollapsed((c) => {
      localStorage.setItem("admin.nav.collapsed", c ? "0" : "1");
      return !c;
    });
  }

  useEffect(() => {
    let active = true;
    async function verifySession() {
      try {
        const profile = await adminApi.me();
        if (!active) return;
        setUser(profile);
        setAuthState("authenticated");
      } catch (err) {
        if (!active) return;
        if (err instanceof AdminApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setAuthError(
          err instanceof Error
            ? err.message
            : "Không thể xác minh phiên đăng nhập."
        );
        setAuthState("error");
      }
    }
    void verifySession();
    return () => {
      active = false;
    };
  }, [router]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await adminApi.logout();
    } finally {
      router.replace("/login");
    }
  }

  if (authState === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] p-6">
        <div className="flex items-center gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-4 text-sm text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--brand-primary)]" aria-hidden="true" />
          <span>Đang xác thực phiên làm việc...</span>
        </div>
      </div>
    );
  }

  if (authState === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] p-6">
        <div className="w-full max-w-md rounded-lg border border-red-300 bg-[var(--bg-surface)] p-6">
          <h1 className="text-base font-semibold text-[var(--status-danger)]">
            Không thể tải phiên quản trị
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">{authError}</p>
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded bg-[var(--brand-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--brand-primary-hover)]"
            >
              Thử lại
            </button>
            <Link
              href="/login"
              className="rounded border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium text-[var(--text-primary)]"
            >
              Về trang đăng nhập
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const narrow = collapsed && !mobileMenuOpen;
  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-white/10 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded bg-[var(--brand-primary)] text-white">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          {!narrow && (
            <div>
              <p className="text-sm font-semibold text-white">Ánh Huy Bed</p>
              <p className="text-xs text-white/70">Quản lý bán hàng</p>
            </div>
          )}
        </div>
        <button type="button" onClick={toggleCollapsed} aria-label={collapsed ? "Mở rộng menu" : "Thu gọn menu"} title={collapsed ? "Mở rộng menu" : "Thu gọn menu"}
          className="hidden rounded p-1 text-white/70 hover:bg-white/10 hover:text-white lg:block">
          {collapsed ? <ChevronsRight className="h-4 w-4" aria-hidden="true" /> : <ChevronsLeft className="h-4 w-4" aria-hidden="true" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Đóng thanh điều hướng"
          className="rounded p-1 text-white/80 hover:bg-white/10 lg:hidden"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Phân hệ quản trị" className="mt-4 flex-1 space-y-0.5 overflow-y-auto pr-1">
        {nav.map((g) => {
          const Icon = g.icon;
          const groupActive = g.href ? activeHref === g.href : g.items!.some((i) => i.href === activeHref);
          const row = `flex min-h-[38px] w-full items-center gap-2.5 rounded px-3 text-sm font-medium transition-colors ${
            groupActive && (g.href || narrow) ? "bg-[var(--brand-primary)] text-white" : groupActive ? "text-white" : "text-[var(--text-sidebar)] hover:bg-white/10 hover:text-white"
          }`;
          if (g.href) {
            return (
              <Link key={g.label} href={g.href} title={narrow ? g.label : undefined} onClick={() => setMobileMenuOpen(false)} className={row}>
                <span className="relative">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {narrow && g.badge && (counts[g.badge] ?? 0) > 0 && <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-500" aria-hidden="true" />}
                </span>
                {!narrow && <span className="flex-1">{g.label}</span>}
                {!narrow && g.badge && (counts[g.badge] ?? 0) > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold text-white" aria-label={`${counts[g.badge]} cuộc trò chuyện chưa đọc`}>
                    {counts[g.badge] > 99 ? "99+" : counts[g.badge]}
                  </span>
                )}
              </Link>
            );
          }
          const isOpen = !!open[g.label] && !narrow;
          return (
            <div key={g.label}>
              <button type="button" className={row} aria-expanded={isOpen} title={narrow ? g.label : undefined}
                onClick={() => {
                  if (narrow) { router.push(g.items![0].href); return; }
                  setOpen((o) => ({ ...o, [g.label]: !o[g.label] }));
                }}>
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!narrow && <span className="flex-1 text-left">{g.label}</span>}
                {!narrow && <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />}
              </button>
              {isOpen && (
                <ul className="mb-1 mt-0.5 space-y-0.5">
                  {g.items!.map((it) => {
                    const active = it.href === activeHref;
                    const n = it.count ? counts[it.count] : undefined;
                    return (
                      <li key={it.href}>
                        <Link href={it.href} onClick={() => setMobileMenuOpen(false)} aria-current={active ? "page" : undefined}
                          className={`flex min-h-[32px] items-center justify-between rounded py-1 pl-9 pr-3 text-[13px] transition-colors ${
                            active ? "bg-white/15 font-semibold text-white" : "text-[var(--text-sidebar)] hover:bg-white/10 hover:text-white"
                          }`}>
                          <span>{it.label}</span>
                          {n !== undefined && <span className={`text-xs ${n > 0 ? "font-semibold text-white" : "text-white/50"}`}>{n}</span>}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>

      {user && !narrow && (
        <div className="mt-4 border-t border-white/10 pt-4">
          <div className="flex items-start gap-2.5 px-1">
            <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-white/75" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{user.fullName}</p>
              <p className="truncate text-xs text-white/70">{user.email}</p>
              {user.roles?.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {user.roles.map((role) => (
                    <span
                      key={role}
                      className="inline-block rounded bg-white/10 px-1.5 py-0.5 text-[11px] font-medium text-white/90"
                    >
                      {role}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="mt-3 flex h-9 w-full items-center justify-center gap-2 rounded border border-white/20 px-3 text-xs font-medium text-white transition-colors hover:bg-white/10 disabled:opacity-60"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{loggingOut ? "Đang đăng xuất..." : "Đăng xuất"}</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-page)]">
      {/* Desktop Sidebar */}
      <Suspense fallback={null}><SearchWatcher onChange={onSearch} /></Suspense>
      <aside className={`sticky top-0 hidden h-screen shrink-0 bg-[var(--bg-sidebar)] text-[var(--text-sidebar)] lg:block ${collapsed ? "w-16 px-2 py-4" : "w-64 p-4"}`}>
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 bg-[var(--bg-sidebar)] p-4 text-[var(--text-sidebar)]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở thanh điều hướng"
              className="rounded border border-[var(--border-subtle)] p-1.5 text-[var(--text-primary)] lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="text-sm font-medium text-[var(--text-secondary)]">
              Hệ thống quản trị vận hành Ánh Huy Bed
            </span>
          </div>

          {user && (
            <div className="flex items-center gap-3 text-xs text-[var(--text-secondary)]">
              <span className="hidden sm:inline">
                Nhân viên: <strong className="text-[var(--text-primary)]">{user.fullName}</strong>
              </span>
              <AccountMenu
                name={user.fullName}
                email={user.email}
                roles={user.roles}
                onSettings={() => router.push("/account")}
                onLogout={handleLogout}
                loggingOut={loggingOut}
              />
            </div>
          )}
        </header>

        <div className="flex-1 p-4 lg:p-6">
          <AdminUserContext.Provider value={user}>
            <Fragment key={pathname}>
              {canOpen(user, pathname) ? children : (
                <div role="alert" className="max-w-lg rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
                  <h1 className="text-base font-semibold text-[var(--text-primary)]">Bạn không có quyền mở trang này</h1>
                  <p className="mt-2 text-sm text-[var(--text-secondary)]">Trang này chỉ dành cho chủ cửa hàng hoặc quản lý. Nếu cần, hãy nhờ chủ cửa hàng cấp thêm quyền.</p>
                  <Link href="/" className="mt-4 inline-block text-sm font-medium text-[var(--brand-primary)] hover:underline">Về trang việc cần làm</Link>
                </div>
              )}
            </Fragment>
          </AdminUserContext.Provider>
        </div>
      </div>
    </div>
  );
}
