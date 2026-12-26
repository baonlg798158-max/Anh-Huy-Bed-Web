"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Loader2,
  Package,
  RefreshCw,
  Truck,
} from "lucide-react";
import {
  ApiError,
  ensureCustomerSession,
  getMyOrderDetail,
  getMyOrders,
} from "@/lib/api-client";
import {
  formatDate,
  formatVnd,
  getFulfillmentStatusMeta,
  getOrderStatusMeta,
  getPaymentStatusMeta,
} from "@/lib/format";
import type { OrderDetail, OrderSummary, PageResponse } from "@/lib/types";
import { OrderStatusTimeline } from "@/components/orders/OrderStatusTimeline";

const LOGIN_HREF = "/dang-nhap?next=%2Ftai-khoan%2Fdon-hang";

export default function MyOrdersPage() {
  const router = useRouter();
  const autoOpened = useRef(false);
  const handleToggleDetailRef = useRef<((orderCode: string) => Promise<void>) | null>(null);

  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse<OrderSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [expandedCode, setExpandedCode] = useState<string | null>(null);
  const [detailsCache, setDetailsCache] = useState<Record<string, OrderDetail>>(
    {}
  );
  const [detailLoadingCode, setDetailLoadingCode] = useState<string | null>(
    null
  );
  const [detailErrors, setDetailErrors] = useState<Record<string, string>>({});

  const fetchOrders = useCallback(async () => {
    if (!(await ensureCustomerSession())) {
      router.replace(LOGIN_HREF);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const result = await getMyOrders(page, 10);
      setData(result);
      // Mở sẵn đơn mới nhất để khách thấy ngay đơn đang tới bước nào.
      if (page === 0 && result.items.length > 0 && !autoOpened.current) {
        autoOpened.current = true;
        void handleToggleDetailRef.current?.(result.items[0].orderCode);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace(LOGIN_HREF);
        return;
      }
      setError(
        err instanceof ApiError
          ? err.detail
          : "Không thể tải lịch sử đơn hàng. Vui lòng thử lại."
      );
    } finally {
      setLoading(false);
    }
  }, [page, router]);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  const handleToggleDetail = async (orderCode: string) => {
    if (expandedCode === orderCode) {
      setExpandedCode(null);
      return;
    }

    setExpandedCode(orderCode);
    if (detailsCache[orderCode]) {
      return;
    }

    setDetailLoadingCode(orderCode);
    setDetailErrors((prev) => {
      const next = { ...prev };
      delete next[orderCode];
      return next;
    });

    try {
      const detail = await getMyOrderDetail(orderCode);
      setDetailsCache((prev) => ({ ...prev, [orderCode]: detail }));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace(LOGIN_HREF);
        return;
      }
      setDetailErrors((prev) => ({
        ...prev,
        [orderCode]:
          err instanceof ApiError
            ? err.detail
            : "Không thể tải chi tiết đơn hàng.",
      }));
    } finally {
      setDetailLoadingCode((current) =>
        current === orderCode ? null : current
      );
    }
  };

  handleToggleDetailRef.current = handleToggleDetail;

  return (
    <div className="mx-auto max-w-[var(--container-max)] px-4 py-8 sm:px-6 md:py-12 lg:px-10 2xl:px-14">
      <nav aria-label="Breadcrumb" className="text-xs text-[var(--text-secondary)]">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/" className="hover:text-[var(--brand-primary)]">
              Trang chủ
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href="/tai-khoan" className="hover:text-[var(--brand-primary)]">
              Tài khoản
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li className="font-medium text-[var(--brand-primary)]">
            Lịch sử đơn hàng
          </li>
        </ol>
      </nav>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--brand-gold-deep)]">
            Quản lý đơn mua
          </p>
          <h1 className="font-editorial mt-1 text-2xl font-semibold text-[var(--brand-primary)] sm:text-[30px]">
            Lịch sử đơn hàng
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            Theo dõi toàn bộ đơn đã mua và hành trình đóng gói, vận chuyển chi tiết.
          </p>
        </div>

        <Link
          href="/tai-khoan"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-gold-deep)] hover:text-[var(--brand-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Quay lại tài khoản</span>
        </Link>
      </div>

      {/* Error banner */}
      {error && (
        <div
          role="alert"
          className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-md)] border border-[#DFA3A3] bg-[#FDF1F1] p-4 text-sm text-[#991B1B]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Không thể tải danh sách đơn hàng</p>
              <p className="mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void fetchOrders()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-sm)] border border-[#991B1B] bg-white px-4 text-sm font-medium text-[#991B1B] hover:bg-[#FDF1F1]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Thử lại</span>
          </button>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && (
        <div aria-busy="true" className="mt-8 space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && data && data.items.length === 0 && (
        <div className="mt-8 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-14 text-center">
          <ClipboardList
            className="mx-auto h-10 w-10 text-[var(--text-secondary)]"
            aria-hidden="true"
          />
          <h2 className="mt-4 text-lg font-semibold text-[var(--brand-primary)]">
            Bạn chưa có đơn hàng nào
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Nếu bạn từng đặt hàng bằng số điện thoại, hãy dùng đúng số đó cho
            tài khoản để các đơn cũ hiện ở đây.
          </p>
          <Link
            href="/san-pham"
            className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-sm)] bg-[var(--brand-primary)] px-5 text-sm font-medium text-white hover:bg-[var(--brand-primary-hover)]"
          >
            Xem sản phẩm
          </Link>
        </div>
      )}

      {/* Orders list */}
      {!loading && !error && data && data.items.length > 0 && (
        <>
          <div className="mt-8 space-y-4">
            {data.items.map((order) => {
              const orderMeta = getOrderStatusMeta(order.orderStatus);
              const paymentMeta = getPaymentStatusMeta(order.paymentStatus);
              const fulfillmentMeta = getFulfillmentStatusMeta(
                order.fulfillmentStatus
              );
              const isExpanded = expandedCode === order.orderCode;
              const detail = detailsCache[order.orderCode];
              const isDetailLoading = detailLoadingCode === order.orderCode;
              const detailError = detailErrors[order.orderCode];

              return (
                <article
                  key={order.id}
                  className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-mono text-base font-semibold text-[var(--brand-primary)]">
                          {order.orderCode}
                        </span>
                        <span className="text-xs text-[var(--text-secondary)]">
                          Đặt lúc {formatDate(order.createdAt)}
                        </span>
                      </div>

                      {/* 3 separate status axes */}
                      <div className="flex flex-wrap gap-2 pt-1">
                        <span
                          className={`inline-flex items-center rounded-[var(--radius-sm)] border px-2.5 py-0.5 text-xs font-medium ${orderMeta.className}`}
                        >
                          Đơn hàng: {orderMeta.label}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-[var(--radius-sm)] border px-2.5 py-0.5 text-xs font-medium ${paymentMeta.className}`}
                        >
                          Thanh toán: {paymentMeta.label}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-[var(--radius-sm)] border px-2.5 py-0.5 text-xs font-medium ${fulfillmentMeta.className}`}
                        >
                          Giao vận: {fulfillmentMeta.label}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-xs text-[var(--text-secondary)]">
                          Tổng thanh toán
                        </p>
                        <p className="text-lg font-semibold text-[var(--brand-accent)]">
                          {formatVnd(order.totalVnd)}
                        </p>
                      </div>

                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => void handleToggleDetail(order.orderCode)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 text-sm font-medium text-[var(--brand-primary)] hover:bg-[var(--bg-surface-muted)]"
                      >
                        <span>{isExpanded ? "Thu gọn" : "Xem chi tiết"}</span>
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Expanded detail panel */}
                  {isExpanded && (
                    <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-page)] p-5">
                      {isDetailLoading && (
                        <div className="flex items-center gap-2 py-4 text-sm text-[var(--text-secondary)]">
                          <Loader2
                            className="h-4 w-4 animate-spin"
                            aria-hidden="true"
                          />
                          <span>Đang tải chi tiết đơn hàng...</span>
                        </div>
                      )}

                      {detailError && !isDetailLoading && (
                        <div
                          role="alert"
                          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[#DFA3A3] bg-[#FDF1F1] p-3.5 text-sm text-[#991B1B]"
                        >
                          <span>{detailError}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setExpandedCode(null);
                              void handleToggleDetail(order.orderCode);
                            }}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-[#991B1B] bg-white px-3 text-xs font-medium text-[#991B1B]"
                          >
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Thử lại</span>
                          </button>
                        </div>
                      )}

                      {detail && !isDetailLoading && (
                        <div className="space-y-5">
                          <OrderStatusTimeline
                            steps={detail.statusTimeline}
                            headingId={`timeline-${order.id}`}
                          />

                          {/* Shipping & Tracking metadata */}
                          <div className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                            {(detail.recipientName || detail.shippingAddress) && (
                              <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                                  Thông tin nhận hàng
                                </p>
                                {detail.recipientName && (
                                  <p className="mt-1.5 font-medium text-[var(--text-primary)]">
                                    {detail.recipientName}
                                    {detail.recipientPhone
                                      ? ` • ${detail.recipientPhone}`
                                      : ""}
                                  </p>
                                )}
                                {detail.shippingAddress && (
                                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                                    {detail.shippingAddress}
                                  </p>
                                )}
                              </div>
                            )}

                            <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                                Vận chuyển
                              </p>
                              <div className="mt-1.5 flex items-center gap-2 text-[var(--text-primary)]">
                                <Truck
                                  className="h-4 w-4 text-[var(--brand-accent)]"
                                  aria-hidden="true"
                                />
                                <span>
                                  {detail.carrierName || "Giao hàng tiêu chuẩn"}
                                </span>
                              </div>
                              {detail.trackingCode && (
                                <p className="mt-1 font-mono text-xs text-[var(--text-secondary)]">
                                  Mã vận đơn: {detail.trackingCode}
                                </p>
                              )}
                            </div>

                            <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                                Tổng kết chi phí
                              </p>
                              <dl className="mt-1.5 space-y-1 text-xs">
                                {typeof detail.subtotalVnd === "number" && (
                                  <div className="flex justify-between">
                                    <dt className="text-[var(--text-secondary)]">
                                      Tạm tính
                                    </dt>
                                    <dd>{formatVnd(detail.subtotalVnd)}</dd>
                                  </div>
                                )}
                                {typeof detail.discountVnd === "number" &&
                                  detail.discountVnd > 0 && (
                                    <div className="flex justify-between text-[#14532D]">
                                      <dt>Giảm giá</dt>
                                      <dd>-{formatVnd(detail.discountVnd)}</dd>
                                    </div>
                                  )}
                                {typeof detail.shippingFeeVnd === "number" && (
                                  <div className="flex justify-between">
                                    <dt className="text-[var(--text-secondary)]">
                                      Phí giao hàng
                                    </dt>
                                    <dd>{formatVnd(detail.shippingFeeVnd)}</dd>
                                  </div>
                                )}
                                <div className="flex justify-between border-t border-[var(--border-subtle)] pt-1 text-sm font-semibold text-[var(--brand-primary)]">
                                  <dt>Tổng cộng</dt>
                                  <dd>{formatVnd(detail.totalVnd)}</dd>
                                </div>
                              </dl>
                            </div>
                          </div>

                          {/* Order lines */}
                          <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
                              <Package
                                className="h-4 w-4 text-[var(--brand-accent)]"
                                aria-hidden="true"
                              />
                              <h3 className="text-sm font-semibold text-[var(--brand-primary)]">
                                Sản phẩm trong đơn ({detail.lines?.length ?? 0})
                              </h3>
                            </div>
                            {detail.lines && detail.lines.length > 0 ? (
                              <ul className="divide-y divide-[var(--border-subtle)]">
                                {detail.lines.map((line, idx) => {
                                  const name = line.nameSnapshot || line.productName || "Sản phẩm";
                                  const sku = line.skuSnapshot || line.sku || "—";
                                  const variant =
                                    [line.sizeSnapshot, line.colorSnapshot]
                                      .filter(Boolean)
                                      .join(" · ") || line.variantLabel;
                                  return (
                                  <li
                                    key={line.id ?? `${sku}-${idx}`}
                                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                                  >
                                    <div>
                                      <p className="font-medium text-[var(--text-primary)]">
                                        {name}
                                      </p>
                                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                                        SKU:{" "}
                                        <span className="font-mono">
                                          {sku}
                                        </span>
                                        {variant
                                          ? ` • ${variant}`
                                          : ""}
                                        {` • SL: ${line.quantity} × ${formatVnd(line.unitPriceVnd)}`}
                                      </p>
                                    </div>
                                    <p className="font-semibold text-[var(--brand-primary)]">
                                      {formatVnd(line.lineTotalVnd)}
                                    </p>
                                  </li>
                                  );
                                })}
                              </ul>
                            ) : (
                              <p className="px-4 py-4 text-sm text-[var(--text-secondary)]">
                                Không có dòng sản phẩm chi tiết.
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {/* Pagination */}
          {data.totalPages > 1 && (
            <nav
              aria-label="Phân trang lịch sử đơn hàng"
              className="mt-8 flex items-center justify-between border-t border-[var(--border-subtle)] pt-6"
            >
              <button
                type="button"
                disabled={page <= 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--brand-primary)] hover:bg-[var(--bg-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Trang trước</span>
              </button>

              <p className="text-sm text-[var(--text-secondary)]">
                Trang{" "}
                <strong className="text-[var(--text-primary)]">
                  {data.page + 1}
                </strong>{" "}
                /{" "}
                <strong className="text-[var(--text-primary)]">
                  {data.totalPages}
                </strong>
              </p>

              <button
                type="button"
                disabled={page + 1 >= data.totalPages}
                onClick={() =>
                  setPage((p) => Math.min(data.totalPages - 1, p + 1))
                }
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--brand-primary)] hover:bg-[var(--bg-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span>Trang sau</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
