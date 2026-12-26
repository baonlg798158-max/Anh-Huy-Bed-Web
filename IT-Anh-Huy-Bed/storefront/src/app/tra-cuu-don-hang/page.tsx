"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  PackageSearch,
  QrCode,
  Search,
  Truck,
  User,
} from "lucide-react";
import { ApiError, lookupOrder } from "@/lib/api-client";
import { SHOWROOM_EASE } from "@/components/ui/MotionPrimitives";
import {
  formatDate,
  formatVnd,
  getFulfillmentStatusMeta,
  getOrderStatusMeta,
  getPaymentStatusMeta,
} from "@/lib/format";
import { OrderStatusTimeline } from "@/components/orders/OrderStatusTimeline";
import type { OrderLookupResult } from "@/lib/types";

const inputCls =
  "mt-1.5 h-11 w-full rounded-lg border border-[var(--border-subtle)] bg-white px-3.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--brand-primary)]";

function OrderLookupInner() {
  const sp = useSearchParams();
  const [orderCode, setOrderCode] = useState(sp.get("orderCode") ?? "");
  const [phone, setPhone] = useState(sp.get("phone") ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OrderLookupResult | null>(null);
  const autoRan = useRef(false);

  const runLookup = useCallback(async (code: string, tel: string) => {
    const c = code.trim().toUpperCase();
    const p = tel.trim();
    if (!c || !/^[0-9+\s.-]{9,15}$/.test(p)) {
      setError(
        "Vui lòng nhập đúng mã đơn hàng và số điện thoại đã dùng khi đặt."
      );
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await lookupOrder(c, p);
      setResult(res);
    } catch (err) {
      setResult(null);
      if (err instanceof ApiError && err.status === 404) {
        setError("Không tìm thấy đơn hàng khớp mã đơn và số điện thoại này.");
      } else {
        setError(
          err instanceof ApiError
            ? err.detail
            : "Không thể kết nối máy chủ để tra cứu đơn hàng."
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const c = sp.get("orderCode");
    const p = sp.get("phone");
    if (!autoRan.current && c && p) {
      autoRan.current = true;
      setOrderCode(c);
      setPhone(p);
      void runLookup(c, p);
    }
  }, [sp, runLookup]);

  const orderMeta = result ? getOrderStatusMeta(result.orderStatus) : null;
  const payMeta = result ? getPaymentStatusMeta(result.paymentStatus) : null;
  const shipMeta = result
    ? getFulfillmentStatusMeta(result.fulfillmentStatus)
    : null;

  return (
    <div className="mx-auto max-w-[var(--container-max)] px-4 py-8 sm:px-6 md:py-12 lg:px-10 2xl:px-14">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="text-xs text-[var(--text-secondary)]">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/" className="hover:text-[var(--brand-primary)]">
              Trang chủ
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li className="font-medium text-[var(--brand-primary)]">
            Tra cứu đơn hàng
          </li>
        </ol>
      </nav>

      {/* Header */}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--brand-gold-deep)]">
            Theo dõi đơn mua trực tuyến
          </p>
          <h1 className="font-editorial mt-1 text-2xl font-semibold text-[var(--brand-primary)] sm:text-[30px]">
            Tra cứu hành trình đơn hàng
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            Dành cho cả khách đặt nhanh không cần tài khoản — chỉ cần mã đơn và số điện thoại nhận hàng.
          </p>
        </div>

        <Link
          href="/tai-khoan/don-hang"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-gold-deep)] hover:text-[var(--brand-primary)]"
        >
          <User className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Xem đơn trong Tài khoản →</span>
        </Link>
      </div>

      {/* 2-Column Balanced Grid (mirrors /tra-cuu-bao-hanh & /thanh-toan) */}
      <div className="mt-7 grid gap-8 lg:grid-cols-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.46, ease: SHOWROOM_EASE }}
          className="lg:col-span-5"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runLookup(orderCode, phone);
            }}
            className="rounded-xl border border-[var(--border-subtle)] bg-white p-5 shadow-[var(--shadow-xs)] sm:p-6"
          >
            <h2 className="text-base font-semibold text-[var(--brand-primary)]">
              Thông tin tra cứu
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Nhập mã đơn được gửi qua màn hình xác nhận hoặc tin nhắn SMS/Zalo.
            </p>

            <div className="mt-5 space-y-4">
              <label className="block text-sm font-medium text-[var(--text-primary)]">
                Mã đơn hàng
                <input
                  value={orderCode}
                  onChange={(e) => setOrderCode(e.target.value.toUpperCase())}
                  placeholder="VD: AHB-20261225-0001"
                  required
                  className={`${inputCls} font-mono uppercase`}
                />
              </label>

              <label className="block text-sm font-medium text-[var(--text-primary)]">
                Số điện thoại đặt hàng
                <input
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="09xxxxxxxx"
                  required
                  className={inputCls}
                />
              </label>

              <button type="submit" disabled={loading} className="btn-cta w-full">
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Search className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{loading ? "Đang tìm…" : "Tra cứu đơn hàng"}</span>
              </button>
            </div>
          </form>

          <div className="mt-4 space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-white p-5 text-xs text-[var(--text-secondary)]">
            <p className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-sage)]" aria-hidden="true" />
              <span>Cập nhật đầy đủ từng mốc: Đã đặt · Xác nhận · Đóng gói · Đang giao · Hoàn tất.</span>
            </p>
            <p className="flex items-start gap-2.5">
              <Truck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-gold-deep)]" aria-hidden="true" />
              <span>Hiển thị mã vận đơn và đơn vị giao vận ngay khi đơn xuất kho.</span>
            </p>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 26 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.52, delay: 0.14, ease: SHOWROOM_EASE }}
          className="lg:col-span-7"
          aria-live="polite"
        >
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#DFA3A3] bg-[#FDF1F1] p-4 text-sm text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {result ? (
            <div className="animate-fade-up space-y-5 rounded-xl border border-[var(--border-subtle)] bg-white p-5 shadow-[var(--shadow-xs)] sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <PackageSearch
                      className="h-5 w-5 text-[var(--brand-gold-deep)]"
                      aria-hidden="true"
                    />
                    <h2 className="font-mono text-lg font-semibold text-[var(--brand-primary)]">
                      {result.orderCode}
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Đặt lúc {formatDate(result.createdAt)}
                    {result.customerName || result.maskedRecipientName
                      ? ` · Người nhận: ${result.customerName ?? result.maskedRecipientName}`
                      : ""}
                    {result.maskedAddress || result.shippingCity
                      ? ` · ${result.maskedAddress ?? result.shippingCity}`
                      : ""}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 text-xs font-semibold">
                  {orderMeta && (
                    <span className={`rounded-full border px-2.5 py-1 ${orderMeta.className}`}>
                      {orderMeta.label}
                    </span>
                  )}
                  {payMeta && (
                    <span className={`rounded-full border px-2.5 py-1 ${payMeta.className}`}>
                      {payMeta.label}
                    </span>
                  )}
                  {shipMeta && (
                    <span className={`rounded-full border px-2.5 py-1 ${shipMeta.className}`}>
                      {shipMeta.label}
                    </span>
                  )}
                </div>
              </div>

              {result.trackingCode && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--bg-page)] px-4 py-3 text-xs">
                  <span className="inline-flex items-center gap-2 font-medium text-[var(--text-primary)]">
                    <Truck className="h-4 w-4 text-[var(--brand-gold-deep)]" aria-hidden="true" />
                    <span>
                      Đơn vị vận chuyển:{" "}
                      <strong>{result.carrierName || "Đối tác giao vận"}</strong> · Mã vận đơn:{" "}
                      <code className="font-semibold">{result.trackingCode}</code>
                    </span>
                  </span>
                </div>
              )}

              <OrderStatusTimeline
                steps={result.statusTimeline}
                headingId="lookup-timeline-heading"
              />

              {result.lines && result.lines.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-[var(--brand-primary)]">
                    Chi tiết sản phẩm
                  </h3>
                  <ul className="mt-2 divide-y divide-[var(--border-subtle)] text-sm">
                    {result.lines.map((line, i) => {
                      const name = line.nameSnapshot || line.productName || "Sản phẩm";
                      const variant =
                        [line.sizeSnapshot, line.colorSnapshot]
                          .filter(Boolean)
                          .join(" · ") || line.variantLabel;
                      return (
                        <li
                          key={line.id ?? `${line.skuSnapshot ?? line.sku}-${i}`}
                          className="flex items-center justify-between gap-3 py-2.5"
                        >
                          <div>
                            <p className="font-medium text-[var(--text-primary)]">
                              {name}
                            </p>
                            <p className="text-xs text-[var(--text-secondary)]">
                              {[variant, `SL: ${line.quantity}`]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>
                          <span className="font-semibold text-[var(--brand-primary)]">
                            {formatVnd(line.lineTotalVnd)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-4">
                <div>
                  <span className="text-xs text-[var(--text-secondary)]">
                    Tổng giá trị đơn hàng
                  </span>
                  <p className="text-xl font-bold text-[var(--brand-primary)]">
                    {formatVnd(result.totalVnd)}
                  </p>
                </div>

                {result.paymentStatus !== "PAID" &&
                  result.orderStatus !== "CANCELLED" && (
                    <Link
                      href={`/thanh-toan?ma=${encodeURIComponent(result.orderCode)}`}
                      className="btn-cta text-xs"
                    >
                      <QrCode className="h-4 w-4" aria-hidden="true" />
                      <span>Thanh toán QR / MoMo cho đơn này</span>
                    </Link>
                  )}
              </div>
            </div>
          ) : (
            <div className="flex h-full min-h-[300px] flex-col items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-white p-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--bg-dawn-soft)] text-[var(--brand-gold-deep)]">
                <PackageSearch className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-base font-semibold text-[var(--brand-primary)]">
                Thông tin hành trình đơn hàng sẽ hiện tại đây
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">
                Nhập mã đơn và số điện thoại ở khung bên trái để kiểm tra tình trạng đóng gói, mã vận đơn và thời gian giao hàng dự kiến.
              </p>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}

export default function OrderLookupPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[var(--container-max)] px-4 py-10 text-sm text-[var(--text-secondary)] sm:px-6 lg:px-8">
          Đang tải…
        </div>
      }
    >
      <OrderLookupInner />
    </Suspense>
  );
}
