"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import RangePicker from "@/components/finance/RangePicker";
import RevenueBars from "@/components/finance/RevenueBars";
import { Card, Loading, Notice, PageHeader, errText, tdCls, thCls } from "@/components/ui/kit";
import { formatDateTime, formatVnd } from "@/lib/format";
import { RANGE_PRESETS } from "@/lib/finance-api";
import { OrderHeatmap } from "@/components/ux/OrderHeatmap";
import StaffHome from "@/components/staff/StaffHome";
import { can, useAdminUser } from "@/lib/admin-user";
import { actionLabel, activityLink, dashboardApi, pctChange, type Dashboard, type Kpi } from "@/lib/dashboard-api";

const fmtDay = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Chủ/quản lý (xem được tài chính) thấy tổng quan; nhân viên thấy trang việc cần làm. */
export default function DashboardPage() {
  const user = useAdminUser();
  return can(user, "FINANCE_READ") ? <OwnerDashboard /> : <StaffHome />;
}

function OwnerDashboard() {
  const [[from, to], setRange] = useState<[string, string]>(() => RANGE_PRESETS[1].range());
  const [d, setD] = useState<Dashboard | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setD(null);
    try {
      setD(await dashboardApi.get(from, to));
      setErr(null);
    } catch (e) {
      setErr(errText(e, "Không tải được trang tổng quan."));
    }
  }, [from, to]);

  useEffect(() => { void load(); }, [load]);

  const k = d?.kpis;
  const t = d?.todo;
  const todos = t ? [
    { label: "Chờ xác nhận", n: t.pendingConfirm, href: "/orders?tab=NEW", urgent: true },
    { label: "Chờ đóng gói", n: t.toPack, href: "/shipping/packing", urgent: true },
    { label: "Đang giao", n: t.shipping, href: "/shipping/shipments" },
    { label: "Hẹn giao hôm nay", n: t.deliveryToday, href: "/orders?tab=IN_PROGRESS", urgent: true },
    { label: "Chưa thanh toán", n: t.unpaid, href: "/orders?paymentStatus=UNPAID" },
    { label: "Đơn nháp", n: t.drafts, href: "/orders?tab=DRAFT" },
    { label: "Trả hàng chờ nhận", n: t.returnsWaiting, href: "/returns?status=REQUESTED" },
    { label: "Chờ hoàn tiền", n: t.refundWaiting, href: "/returns?status=RESTOCKED", urgent: true },
    { label: `Sắp hết hàng (≤ ${t.lowStockThreshold})`, n: t.lowStock, href: "/inventory?lowStock=1", urgent: true },
    { label: "Lô hết hạn trong 60 ngày", n: t.expiringLots, href: "/inventory" },
    { label: "Phiếu nhập nháp", n: t.purchaseDrafts, href: "/inventory/purchase-orders" },
  ] : [];

  return (
    <main className="space-y-5">
      <PageHeader title="Tổng quan" subtitle="Việc cần làm hôm nay và kết quả bán hàng trong khoảng thời gian bạn chọn." />
      <RangePicker from={from} to={to} onChange={(f, tt) => setRange([f, tt])} />
      <Notice msg={err ? { ok: false, text: err } : null} />
      {!d || !k || !t ? (!err && <Loading />) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {k.netRevenueVnd && <KpiTile label="Doanh thu thuần" k={k.netRevenueVnd} money />}
            {k.grossProfitVnd && <KpiTile label="Lãi gộp" k={k.grossProfitVnd} money />}
            <KpiTile label="Đơn đặt mới" k={k.ordersPlaced} />
            <KpiTile label="Đơn hoàn thành" k={k.ordersCompleted} />
            {k.avgOrderVnd && <KpiTile label="Giá trị TB / đơn" k={k.avgOrderVnd} money />}
            <KpiTile label="Sản phẩm bán ra" k={k.itemsSold} />
            <KpiTile label="Khách mới" k={k.newCustomers} />
          </div>
          <p className="-mt-2 text-xs text-[var(--text-secondary)]">So với {fmtDay(d.prevFrom)} – {fmtDay(d.prevTo)}. Doanh thu tính khi đơn hoàn thành.</p>

          <Card title="Việc cần làm">
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {todos.map((x) => (
                <li key={x.label}>
                  <Link href={x.href} className="flex items-center justify-between rounded-lg px-3 py-2.5 ring-1 ring-[var(--border-subtle)] hover:bg-[var(--surface-muted,#f8f8f8)]">
                    <span className="text-sm text-[var(--text-secondary)]">{x.label}</span>
                    <span className={`text-lg font-semibold tabular-nums ${x.n > 0 && x.urgent ? "text-[var(--brand-primary)]" : x.n > 0 ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]"}`}>{x.n}</span>
                  </Link>
                </li>
              ))}
              {t.customerDebtVnd !== null && (
                <li><Link href="/customers#cong-no" className="flex items-center justify-between rounded-lg px-3 py-2.5 ring-1 ring-[var(--border-subtle)] hover:bg-[var(--surface-muted,#f8f8f8)]">
                  <span className="text-sm text-[var(--text-secondary)]">Khách còn nợ</span>
                  <span className="font-semibold tabular-nums">{formatVnd(t.customerDebtVnd)}</span>
                </Link></li>
              )}
              {t.codPendingVnd !== null && (
                <li><Link href="/shipping/cod" className="flex items-center justify-between rounded-lg px-3 py-2.5 ring-1 ring-[var(--border-subtle)] hover:bg-[var(--surface-muted,#f8f8f8)]">
                  <span className="text-sm text-[var(--text-secondary)]">COD chờ đối soát</span>
                  <span className="font-semibold tabular-nums">{formatVnd(t.codPendingVnd)}</span>
                </Link></li>
              )}
              {t.supplierDebtVnd !== null && (
                <li><Link href="/inventory/suppliers" className="flex items-center justify-between rounded-lg px-3 py-2.5 ring-1 ring-[var(--border-subtle)] hover:bg-[var(--surface-muted,#f8f8f8)]">
                  <span className="text-sm text-[var(--text-secondary)]">Nợ nhà cung cấp</span>
                  <span className="font-semibold tabular-nums">{formatVnd(t.supplierDebtVnd)}</span>
                </Link></li>
              )}
            </ul>
          </Card>

          <div className="grid gap-5 lg:grid-cols-3">
            <div className="lg:col-span-2">
              {d.showMoney ? (
                <Card title="Doanh thu theo ngày">
                  <RevenueBars rows={d.byDay.map((x) => ({ day: x.day, orders: x.orders, revenueVnd: x.revenueVnd ?? 0, profitVnd: 0 }))} from={d.from} to={d.to} />
                </Card>
              ) : (
                <Card title="Đơn hoàn thành theo ngày">
                  <ul className="divide-y divide-[var(--border-subtle)] text-sm">
                    {d.byDay.filter((x) => x.orders > 0).map((x) => <li key={x.day} className="flex justify-between py-1.5"><span>{fmtDay(x.day)}</span><span className="tabular-nums">{x.orders} đơn</span></li>)}
                    {d.byDay.every((x) => x.orders === 0) && <li className="py-2 text-[var(--text-secondary)]">Chưa có đơn hoàn thành.</li>}
                  </ul>
                </Card>
              )}
            </div>
            <div className="space-y-5">
            <Card title="Lượng đơn theo ngày & tháng">
              <p className="-mt-2 mb-1 text-xs text-[var(--text-secondary)]">12 tuần gần nhất, không theo khoảng ngày ở trên. Kéo thanh trượt hoặc bấm vào một ô.</p>
              <OrderHeatmap />
            </Card>
            <Card title="Hoạt động gần đây">
              {d.activity.length === 0 ? <p className="text-sm text-[var(--text-secondary)]">Chưa có hoạt động.</p> : (
                <ol className="space-y-2.5">
                  {d.activity.map((a) => {
                    const href = activityLink(a);
                    return (
                      <li key={a.id} className="text-sm leading-snug">
                        <span className="font-medium">{a.actorName}</span>{" "}
                        {href ? <Link href={href} className="text-[var(--brand-primary)] hover:underline">{actionLabel(a)}</Link> : <span>{actionLabel(a)}</span>}
                        <div className="text-xs text-[var(--text-secondary)]">{formatDateTime(a.at)}</div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </Card>
            </div>
          </div>

          <Card title="Bán chạy trong kỳ" actions={<Link href="/finance/reports" className="text-sm text-[var(--brand-primary)] hover:underline">Xem báo cáo</Link>}>
            {d.topProducts.length === 0 ? <p className="text-sm text-[var(--text-secondary)]">Chưa có đơn hoàn thành trong kỳ.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead><tr><th className={thCls}>Sản phẩm</th><th className={`${thCls} text-right`}>SL</th>{d.showMoney && <th className={`${thCls} text-right`}>Doanh thu</th>}</tr></thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {d.topProducts.map((p) => (
                      <tr key={`${p.variantId}-${p.sku}`}>
                        <td className={tdCls}><div>{p.name}</div><div className="text-xs text-[var(--text-secondary)]">{p.sku}</div></td>
                        <td className={`${tdCls} text-right tabular-nums`}>{p.quantity}</td>
                        {d.showMoney && <td className={`${tdCls} text-right tabular-nums`}>{formatVnd(p.revenueVnd)}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </main>
  );
}

function KpiTile({ label, k, money }: { label: string; k: Kpi; money?: boolean }) {
  const pct = pctChange(k);
  const up = pct !== null && pct > 0;
  const down = pct !== null && pct < 0;
  const Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
  return (
    <div className="rounded-xl bg-white p-4 ring-1 ring-[var(--border-subtle)]">
      <div className="text-sm text-[var(--text-secondary)]">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{money ? formatVnd(k.current) : k.current.toLocaleString("vi-VN")}</div>
      <div className={`mt-1 inline-flex items-center gap-1 text-xs ${up ? "text-emerald-700" : down ? "text-red-700" : "text-[var(--text-secondary)]"}`}>
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {pct === null ? (k.previous === 0 && k.current > 0 ? "Mới trong kỳ" : "Không đổi") : `${up ? "+" : ""}${pct}% so với kỳ trước`}
      </div>
    </div>
  );
}
