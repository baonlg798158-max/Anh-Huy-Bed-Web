"use client";

import OrderShippingPanel from "@/components/shipping/OrderShippingPanel";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CreditCard,
  Loader2,
  MapPin,
  Package,
  User,
} from "lucide-react";
import { AdminApiError, adminApi } from "@/lib/admin-api";
import { opsApi, type OrderPromotion } from "@/lib/ops-api";
import {
  formatDateTime,
  formatVnd,
  getFulfillmentStatusMeta,
  getOrderStatusMeta,
  getPaymentStatusMeta,
} from "@/lib/format";
import OrderActionsPanel from "./OrderActionsPanel";
import OrderExtrasPanel from "./OrderExtrasPanel";
import OrderProgress from "./OrderProgress";
import type {
  OrderDetailDto,
} from "@/lib/types";


export default function OrderDetailClient({ orderId }: { orderId: number }) {
  const [order, setOrder] = useState<OrderDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [promos, setPromos] = useState<OrderPromotion[]>([]);

  const loadOrder = useCallback(async () => {
    if (Number.isNaN(orderId)) {
      setError("Mã đơn hàng không hợp lệ.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setOrder(await adminApi.getOrder(orderId));
      opsApi.orderPromotions(orderId).then(setPromos).catch(() => setPromos([]));
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.detail
          : "Không thể tải chi tiết đơn hàng."
      );
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-sm text-[var(--text-secondary)]">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        <span>Đang tải chi tiết đơn hàng...</span>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-6 text-sm text-red-900">
        <p className="font-semibold">Không thể tải đơn hàng</p>
        <p className="mt-1">{error ?? "Không tìm thấy đơn hàng."}</p>
        <Link
          href="/orders"
          className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-primary)] underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Quay lại danh sách đơn hàng
        </Link>
      </div>
    );
  }

  const os = getOrderStatusMeta(order.orderStatus);
  const ps = getPaymentStatusMeta(order.paymentStatus);
  const fs = getFulfillmentStatusMeta(order.fulfillmentStatus);
  const addressParts = [
    order.shippingAddress,
    order.shippingWard,
    order.shippingDistrict,
    order.shippingProvince,
  ].filter(Boolean);

  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div className="flex items-center gap-3">
          <Link
            href="/orders"
            aria-label="Quay lại danh sách đơn hàng"
            className="inline-flex h-9 w-9 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
          <div>
            <h1 className="text-xl font-semibold text-[var(--text-primary)]">
              Đơn hàng {order.orderCode}
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              ID #{order.id} · Tạo lúc {formatDateTime(order.createdAt)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded border px-2.5 py-1 text-xs font-medium ${os.className}`}>
            Đơn: {os.label}
          </span>
          <span className={`rounded border px-2.5 py-1 text-xs font-medium ${ps.className}`}>
            Thanh toán: {ps.label}
          </span>
          <span className={`rounded border px-2.5 py-1 text-xs font-medium ${fs.className}`}>
            Giao vận: {fs.label}
          </span>
        </div>
      </header>

      <OrderProgress order={order} />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 8 cols: Order Lines + Fulfillment Panel */}
        <div className="space-y-6 lg:col-span-8">
          {/* Order Lines Snapshot */}
          <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
              <Package className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Chi tiết dòng sản phẩm (Snapshot giá tại thời điểm đặt)
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-[var(--text-secondary)]">
                  <tr className="border-b border-[var(--border-subtle)]">
                    <th className="px-4 py-2.5 font-medium">SKU</th>
                    <th className="px-4 py-2.5 font-medium">Sản phẩm / Biến thể</th>
                    <th className="px-4 py-2.5 text-center font-medium">SL</th>
                    <th className="px-4 py-2.5 text-right font-medium">Đơn giá</th>
                    <th className="px-4 py-2.5 text-right font-medium">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {(order.lines ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-xs text-[var(--text-secondary)]">
                        Đơn hàng chưa có dòng sản phẩm.
                      </td>
                    </tr>
                  ) : (
                    order.lines.map((line) => (
                      <tr key={line.id}>
                        <td className="px-4 py-2.5 font-mono text-xs font-medium">
                          {line.skuSnapshot}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-[var(--text-primary)]">
                            {line.nameSnapshot}
                          </div>
                          <div className="text-xs text-[var(--text-secondary)]">
                            {[line.sizeSnapshot, line.colorSnapshot]
                              .filter(Boolean)
                              .join(" · ") || "—"}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-center font-medium">
                          {line.quantity}
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs">
                          {formatVnd(line.unitPriceVnd)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold">
                          {formatVnd(line.lineTotalVnd)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="border-t border-[var(--border-subtle)] bg-slate-50/70 p-4 text-sm">
              <div className="ml-auto max-w-xs space-y-1.5">
                {order.subtotalVnd != null && (
                  <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                    <span>Tạm tính</span>
                    <span>{formatVnd(order.subtotalVnd)}</span>
                  </div>
                )}
                {order.discountVnd != null && order.discountVnd > 0 && (
                  <div className="flex justify-between text-xs text-emerald-700">
                    <span>Giảm giá</span>
                    <span>-{formatVnd(order.discountVnd)}</span>
                  </div>
                )}
                {promos.map((p, i) => (
                  <div key={i} className="flex justify-between gap-3 pl-3 text-[11px] text-emerald-700/80">
                    <span>{p.code ? `Mã ${p.code}` : p.name}{p.released ? " (đã hoàn lượt)" : ""}</span>
                    <span>-{formatVnd(p.discountVnd + p.shippingDiscountVnd)}</span>
                  </div>
                ))}
                {order.shippingFeeVnd != null && (
                  <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                    <span>Phí vận chuyển</span>
                    <span>{formatVnd(order.shippingFeeVnd)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[var(--border-subtle)] pt-2 text-base font-semibold text-[var(--text-primary)]">
                  <span>Tổng thanh toán</span>
                  <span className="text-[var(--brand-primary)]">{formatVnd(order.totalVnd)}</span>
                </div>
              </div>
            </div>
          </section>

          <OrderShippingPanel orderId={order.id} orderStatus={order.orderStatus} reloadKey={order.updatedAt} />
        </div>

        {/* Right 4 cols: Customer, Shipping, Payment */}
        <aside className="space-y-6 lg:col-span-4">
          <OrderActionsPanel order={order} onChanged={setOrder} />
          <OrderExtrasPanel order={order} onOrderChanged={() => void loadOrder()} />
          <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2.5">
              <User className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
              <h2 className="text-sm font-semibold">Khách hàng</h2>
            </div>
            <dl className="mt-3 space-y-2 text-xs">
              <div>
                <dt className="text-[var(--text-secondary)]">Họ tên</dt>
                <dd className="font-medium text-[var(--text-primary)]">
                  {order.customerId ? (
                    <Link
                      href={`/customers/${order.customerId}`}
                      className="text-[var(--brand-primary)] hover:underline"
                    >
                      {order.customerName}
                    </Link>
                  ) : (
                    order.customerName
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-secondary)]">Số điện thoại</dt>
                <dd className="font-medium">{order.customerPhone}</dd>
              </div>
              {order.customerEmail && (
                <div>
                  <dt className="text-[var(--text-secondary)]">Email</dt>
                  <dd className="font-medium">{order.customerEmail}</dd>
                </div>
              )}
            </dl>
          </section>

          <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2.5">
              <MapPin className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
              <h2 className="text-sm font-semibold">Địa chỉ giao hàng</h2>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[var(--text-primary)]">
              {addressParts.length > 0 ? addressParts.join(", ") : "Chưa có thông tin địa chỉ."}
            </p>
            {order.note && (
              <p className="mt-2 rounded bg-slate-50 p-2 text-xs text-[var(--text-secondary)]">
                Ghi chú đơn: {order.note}
              </p>
            )}
          </section>

          <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2.5">
              <CreditCard className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
              <h2 className="text-sm font-semibold">Thanh toán</h2>
            </div>
            <dl className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-[var(--text-secondary)]">Trạng thái</dt>
                <dd>
                  <span className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${ps.className}`}>
                    {ps.label}
                  </span>
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-secondary)]">Phương thức</dt>
                <dd className="font-medium">{order.paymentMethod || "COD / Chưa rõ"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-secondary)]">Tổng phải thu</dt>
                <dd className="font-semibold text-[var(--brand-primary)]">
                  {formatVnd(order.totalVnd)}
                </dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>
    </main>
  );
}
