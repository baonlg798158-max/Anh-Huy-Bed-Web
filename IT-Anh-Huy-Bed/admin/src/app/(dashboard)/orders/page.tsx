"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";
import { DatePicker } from "@/components/ux/DatePicker";
import { AdminApiError, adminApi } from "@/lib/admin-api";
import { CHANNEL_LABELS, type Channel } from "@/lib/ops-api";
import {
  formatDateTime,
  formatVnd,
  getFulfillmentStatusMeta,
  getOrderStatusMeta,
  getPaymentStatusMeta,
} from "@/lib/format";
import type {
  FulfillmentStatus,
  OrderStatus,
  OrderSummaryDto,
  PaymentStatus,
} from "@/lib/types";

const ORDER_TABS = [
  { key: "", label: "Tất cả" },
  { key: "DRAFT", label: "Nháp" },
  { key: "NEW", label: "Chờ xác nhận" },
  { key: "IN_PROGRESS", label: "Đang giao dịch" },
  { key: "COMPLETED", label: "Hoàn thành" },
  { key: "CANCELLED", label: "Đã hủy" },
];

const ORDER_STATUSES: OrderStatus[] = [
  "DRAFT",
  "PENDING_CONFIRMATION",
  "CONFIRMED",
  "PROCESSING",
  "COMPLETED",
  "CANCELLED",
];

const PAYMENT_STATUSES: PaymentStatus[] = [
  "UNPAID",
  "PENDING",
  "PARTIALLY_PAID",
  "PAID",
  "PARTIALLY_REFUNDED",
  "REFUNDED",
  "FAILED",
];

const FULFILLMENT_STATUSES: FulfillmentStatus[] = [
  "UNFULFILLED",
  "PICKING",
  "PACKED",
  "HANDED_OVER",
  "IN_TRANSIT",
  "DELIVERED",
  "RETURNING",
  "RETURNED",
];

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderSummaryDto[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalItems, setTotalItems] = useState(0);

  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [orderStatus, setOrderStatus] = useState<OrderStatus | "">("");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | "">("");
  const [fulfillmentStatus, setFulfillmentStatus] = useState<FulfillmentStatus | "">("");
  const [fromDate, setFromDate] = useState("");
  const [tab, setTab] = useState("");
  const [channel, setChannel] = useState("");
  const [pageSize, setPageSize] = useState(20);
  const [tabCounts, setTabCounts] = useState<Record<string, number>>({});
  const [toDate, setToDate] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Deep links from the dashboard counters, e.g. /orders?tab=NEW or ?paymentStatus=UNPAID.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("tab")) setTab(q.get("tab")!);
    if (q.get("q")) { setSearchInput(q.get("q")!); setAppliedSearch(q.get("q")!); }
    if (q.get("paymentStatus")) setPaymentStatus(q.get("paymentStatus") as PaymentStatus);
    if (q.get("fulfillmentStatus")) setFulfillmentStatus(q.get("fulfillmentStatus") as FulfillmentStatus);
  }, []);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listOrders({
        q: appliedSearch || undefined,
        orderStatus: orderStatus || undefined,
        paymentStatus: paymentStatus || undefined,
        fulfillmentStatus: fulfillmentStatus || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        tab: tab || undefined,
        channel: channel || undefined,
        page,
        size: pageSize,
      });
      adminApi.orderTabCounts().then(setTabCounts).catch(() => undefined);
      setOrders(res.items ?? []);
      setTotalItems(res.totalItems ?? 0);
      setTotalPages(res.totalPages ?? 0);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.detail
          : "Không thể tải danh sách đơn hàng."
      );
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, orderStatus, paymentStatus, fulfillmentStatus, fromDate, toDate, tab, channel, pageSize, page]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  function handleFilterSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPage(0);
    setAppliedSearch(searchInput.trim());
  }

  function handleResetFilters() {
    setSearchInput("");
    setAppliedSearch("");
    setOrderStatus("");
    setPaymentStatus("");
    setFulfillmentStatus("");
    setFromDate("");
    setToDate("");
    setTab("");
    setChannel("");
    setPage(0);
  }

  return (
    <main className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">
            Quản lý Đơn hàng &amp; Giao vận
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Lọc đa chiều theo ngày, trạng thái đơn, trạng thái thanh toán và trạng thái đóng gói.
          </p>
        </div>
        <div className="flex gap-2">
        <button
          type="button"
          onClick={() => void loadOrders()}
          disabled={loading}
          className="inline-flex h-9 items-center gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>Làm mới</span>
        </button>
        <Link
          href="/orders/new"
          className="inline-flex h-9 items-center gap-2 rounded bg-[var(--brand-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--brand-primary-hover)]"
        >
          + Tạo đơn hàng
        </Link>
        </div>
      </header>

      {/* Filters */}
      <form
        onSubmit={handleFilterSubmit}
        className="grid gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-2 lg:grid-cols-12"
      >
        <div className="lg:col-span-4">
          <label htmlFor="ord-q" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Tìm mã đơn / tên / SĐT khách / mã vận đơn
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]"
              aria-hidden="true"
            />
            <input
              id="ord-q"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="AHB-2026..., 090..."
              className="h-9 w-full rounded border border-[var(--border-subtle)] pl-9 pr-3 text-sm"
            />
          </div>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="ord-from" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Từ ngày
          </label>
          <DatePicker
            id="ord-from"
            aria-label="Từ ngày"
            clearable
            value={fromDate}
            onChange={(v) => {
              setFromDate(v);
              setPage(0);
            }}
            className="h-9 w-full rounded border border-[var(--border-subtle)] px-2.5 text-sm"
          />
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="ord-to" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Đến ngày
          </label>
          <DatePicker
            id="ord-to"
            aria-label="Đến ngày"
            clearable
            value={toDate}
            onChange={(v) => {
              setToDate(v);
              setPage(0);
            }}
            className="h-9 w-full rounded border border-[var(--border-subtle)] px-2.5 text-sm"
          />
        </div>

        <div className="lg:col-span-4 flex items-end gap-2">
          <button
            type="submit"
            className="h-9 flex-1 rounded bg-[var(--brand-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--brand-primary-hover)]"
          >
            Tìm kiếm
          </button>
          <button
            type="button"
            onClick={handleResetFilters}
            className="h-9 rounded border border-[var(--border-subtle)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-slate-50"
          >
            Xóa lọc
          </button>
        </div>

        <div className="lg:col-span-4">
          <label htmlFor="ord-status" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Trạng thái đơn (OrderStatus)
          </label>
          <select
            id="ord-status"
            value={orderStatus}
            onChange={(e) => {
              setOrderStatus(e.target.value as OrderStatus | "");
              setPage(0);
            }}
            className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
          >
            <option value="">Tất cả</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {getOrderStatusMeta(s).label} ({s})
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-4">
          <label htmlFor="ord-pay" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Trạng thái thanh toán (PaymentStatus)
          </label>
          <select
            id="ord-pay"
            value={paymentStatus}
            onChange={(e) => {
              setPaymentStatus(e.target.value as PaymentStatus | "");
              setPage(0);
            }}
            className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
          >
            <option value="">Tất cả</option>
            {PAYMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {getPaymentStatusMeta(s).label} ({s})
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-4">
          <label htmlFor="ord-fulfill" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Trạng thái giao vận (FulfillmentStatus)
          </label>
          <select
            id="ord-fulfill"
            value={fulfillmentStatus}
            onChange={(e) => {
              setFulfillmentStatus(e.target.value as FulfillmentStatus | "");
              setPage(0);
            }}
            className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
          >
            <option value="">Tất cả</option>
            {FULFILLMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {getFulfillmentStatusMeta(s).label} ({s})
              </option>
            ))}
          </select>
        </div>
      </form>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-danger)]" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <nav aria-label="Lọc nhanh đơn hàng" className="flex flex-wrap gap-1 border-b border-[var(--border-subtle)]">
        {ORDER_TABS.map((t) => (
          <button key={t.key} type="button" aria-pressed={tab === t.key}
            onClick={() => { setTab(t.key); setPage(0); }}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === t.key ? "border-[var(--brand-primary)] text-[var(--brand-primary)]" : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}>
            {t.label}
            <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 text-xs text-[var(--text-secondary)]">{tabCounts[t.key || "ALL"] ?? 0}</span>
          </button>
        ))}
      </nav>

      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3 text-xs text-[var(--text-secondary)]">
          <span>
            Tổng số: <strong className="text-[var(--text-primary)]">{totalItems}</strong> đơn hàng
          </span>
          <span className="flex items-center gap-3">
            <select aria-label="Lọc theo kênh bán" value={channel} onChange={(e) => { setChannel(e.target.value); setPage(0); }}
              className="h-7 rounded border border-[var(--border-subtle)] bg-white px-1.5 text-xs">
              <option value="">Mọi kênh</option>
              {Object.entries(CHANNEL_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select aria-label="Số dòng mỗi trang" value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(0); }}
              className="h-7 rounded border border-[var(--border-subtle)] bg-white px-1.5 text-xs">
              {[20, 50, 100].map((n) => <option key={n} value={n}>{n} dòng/trang</option>)}
            </select>
            <span>Trang {totalPages > 0 ? page + 1 : 0} / {totalPages}</span>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-[var(--text-secondary)]">
              <tr className="border-b border-[var(--border-subtle)]">
                <th className="px-4 py-2.5 font-medium">Mã đơn</th>
                <th className="px-4 py-2.5 font-medium">Khách hàng</th>
                <th className="px-4 py-2.5 font-medium">Nguồn</th>
                <th className="px-4 py-2.5 font-medium">Đơn hàng</th>
                <th className="px-4 py-2.5 font-medium">Thanh toán</th>
                <th className="px-4 py-2.5 font-medium">Giao vận</th>
                <th className="px-4 py-2.5 text-right font-medium">Tổng tiền</th>
                <th className="px-4 py-2.5 font-medium">Ngày tạo</th>
                <th className="px-4 py-2.5 text-right font-medium">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Đang tải đơn hàng...
                    </span>
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                    Không có đơn hàng nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                orders.map((o) => {
                  const os = getOrderStatusMeta(o.orderStatus);
                  const ps = getPaymentStatusMeta(o.paymentStatus);
                  const fs = getFulfillmentStatusMeta(o.fulfillmentStatus);
                  return (
                    <tr key={o.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold">
                        <Link
                          href={`/orders/${o.id}`}
                          className="text-[var(--brand-primary)] hover:underline"
                        >
                          {o.orderCode}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-[var(--text-primary)]">{o.customerName}</div>
                        <div className="text-xs text-[var(--text-secondary)]">{o.customerPhone}</div>
                      </td>
                      <td className="px-4 py-2.5 text-xs">{CHANNEL_LABELS[o.channel as Channel] ?? o.channel}</td>
                      <td className="px-4 py-2.5">
                        <span className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${os.className}`}>
                          {os.label}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${ps.className}`}>
                          {ps.label}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${fs.className}`}>
                          {fs.label}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold">{formatVnd(o.totalVnd)}</td>
                      <td className="px-4 py-2.5 text-xs text-[var(--text-secondary)]">
                        {formatDateTime(o.createdAt)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Link
                          href={`/orders/${o.id}`}
                          aria-label={`Xem đơn hàng ${o.orderCode}`}
                          className="inline-flex h-8 items-center gap-1 rounded border border-[var(--border-subtle)] px-2.5 text-xs font-medium hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Xem</span>
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-4 py-3">
            <button
              type="button"
              disabled={page <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="inline-flex h-8 items-center gap-1 rounded border border-[var(--border-subtle)] px-3 text-xs disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Trang trước
            </button>
            <span className="text-xs text-[var(--text-secondary)]">
              Trang {page + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex h-8 items-center gap-1 rounded border border-[var(--border-subtle)] px-3 text-xs disabled:opacity-40"
            >
              Trang sau
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
