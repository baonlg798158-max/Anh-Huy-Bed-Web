"use client";

// Trang đầu của nhân viên: tin nhắn khách chưa đọc và đơn đang chờ mình xử lý.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { MessagesSquare, PackageCheck, Package, Plus, ScanLine, Truck, Users } from "lucide-react";
import { Card, Notice, PageHeader, errText } from "@/components/ui/kit";
import { chatApi, type ChatConversation } from "@/lib/chat-api";
import { dashboardApi, type Todo } from "@/lib/dashboard-api";
import { shippingApi, type Counts } from "@/lib/shipping-api";
import { formatDateTime } from "@/lib/format";
import { can, useAdminUser } from "@/lib/admin-user";

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });

export default function StaffHome() {
  const user = useAdminUser();
  const canChat = can(user, "CUSTOMER_READ");
  const canOrders = can(user, "ORDER_READ");
  const [unread, setUnread] = useState<ChatConversation[] | null>(null);
  const [todo, setTodo] = useState<Todo | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const d = today();
      const [chats, dash, c] = await Promise.all([
        canChat ? chatApi.list({ status: "OPEN" }) : Promise.resolve(null),
        canOrders ? dashboardApi.get(d, d) : Promise.resolve(null),
        canOrders ? shippingApi.counts() : Promise.resolve(null),
      ]);
      setUnread(chats ? chats.filter((x) => x.unread > 0) : null);
      setTodo(dash ? dash.todo : null);
      setCounts(c);
      setErr(null);
    } catch (e) {
      setErr(errText(e, "Không tải được việc cần làm."));
    }
  }, [canChat, canOrders]);

  useEffect(() => {
    void load();
    const t = setInterval(() => document.visibilityState === "visible" && void load(), 30_000);
    window.addEventListener("anhhuy:chat-read", load);
    return () => {
      clearInterval(t);
      window.removeEventListener("anhhuy:chat-read", load);
    };
  }, [load]);

  const tiles = [
    canChat && { label: "Tin nhắn chưa đọc", n: unread?.length, href: "/messages", icon: MessagesSquare },
    canOrders && { label: "Đơn chờ xác nhận", n: todo?.pendingConfirm, href: "/orders?tab=NEW", icon: PackageCheck },
    canOrders && { label: "Chờ lấy hàng", n: counts?.toPick, href: "/shipping/packing?step=TO_PICK", icon: Package },
    canOrders && { label: "Đang đóng gói", n: counts?.picking, href: "/shipping/packing?step=PICKING", icon: Package },
    canOrders && { label: "Chờ bàn giao vận chuyển", n: counts?.packed, href: "/shipping/packing?step=PACKED", icon: Truck },
    canOrders && { label: "Hẹn giao hôm nay", n: todo?.deliveryToday, href: "/orders?tab=IN_PROGRESS", icon: Truck },
  ].filter(Boolean) as { label: string; n: number | undefined; href: string; icon: typeof Package }[];

  const actions = [
    can(user, "ORDER_WRITE") && { label: "Tạo đơn hàng", href: "/orders/new", icon: Plus },
    can(user, "ORDER_READ", "FULFILLMENT_WRITE") && { label: "Quét đóng gói", href: "/shipping/scan-pack", icon: ScanLine },
    can(user, "ORDER_READ") && { label: "Vận đơn", href: "/shipping/shipments", icon: Truck },
    can(user, "CATALOG_READ") && { label: "Sản phẩm", href: "/catalog/products", icon: Package },
    can(user, "CUSTOMER_READ") && { label: "Khách hàng", href: "/customers", icon: Users },
  ].filter(Boolean) as { label: string; href: string; icon: typeof Package }[];

  return (
    <main className="space-y-5">
      <PageHeader title={`Chào ${user?.fullName ?? "bạn"}`} subtitle="Việc cần làm của bạn. Trang tự cập nhật mỗi 30 giây." />
      <Notice msg={err ? { ok: false, text: err } : null} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((t) => {
          const Icon = t.icon;
          const hot = (t.n ?? 0) > 0;
          return (
            <Link key={t.href} href={t.href}
              className={`flex items-center gap-3 rounded-lg border p-4 transition-colors hover:border-[var(--brand-primary)]/50 ${hot ? "border-[var(--brand-primary)]/40 bg-[var(--brand-primary)]/5" : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"}`}>
              <Icon className={`h-6 w-6 shrink-0 ${hot ? "text-[var(--brand-primary)]" : "text-[var(--text-secondary)]"}`} aria-hidden="true" />
              <span className="flex-1 text-sm font-medium text-[var(--text-primary)]">{t.label}</span>
              <span className={`text-2xl font-semibold tabular-nums ${hot ? "text-[var(--brand-primary)]" : "text-[var(--text-secondary)]"}`}>{t.n ?? "…"}</span>
            </Link>
          );
        })}
      </div>

      {canChat && (
        <Card title="Khách đang chờ trả lời" actions={<Link href="/messages" className="text-sm font-medium text-[var(--brand-primary)] hover:underline">Mở hộp tin nhắn</Link>}>
          {unread === null ? (
            <p className="text-sm text-[var(--text-secondary)]">Đang tải...</p>
          ) : unread.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">Không có tin nhắn mới.</p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {unread.slice(0, 8).map((c) => (
                <li key={c.id}>
                  <Link href={`/messages?id=${c.id}`} className="flex items-start gap-3 py-2.5 hover:bg-[var(--bg-page)]">
                    <span className="mt-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold text-white">{c.unread}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-[var(--text-primary)]">{c.name} · {c.phone}</span>
                      <span className="block truncate text-sm text-[var(--text-secondary)]">{c.lastPreview ?? ""}</span>
                    </span>
                    <span className="shrink-0 text-xs text-[var(--text-secondary)]">{formatDateTime(c.lastMessageAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {actions.length > 0 && (
        <Card title="Làm nhanh">
          <div className="flex flex-wrap gap-2">
            {actions.map((a) => {
              const Icon = a.icon;
              return (
                <Link key={a.href} href={a.href} className="inline-flex h-10 items-center gap-2 rounded border border-[var(--border-subtle)] bg-white px-4 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]/40 hover:bg-[var(--bg-page)]">
                  <Icon className="h-4 w-4" aria-hidden="true" /> {a.label}
                </Link>
              );
            })}
          </div>
        </Card>
      )}
    </main>
  );
}
