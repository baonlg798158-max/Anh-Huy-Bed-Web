"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Search,
  ShieldCheck,
  ShieldOff,
} from "lucide-react";
import { ApiError, lookupWarranty } from "@/lib/api-client";
import { SHOWROOM_EASE } from "@/components/ui/MotionPrimitives";
import type { PublicWarranty } from "@/lib/types";

const dateFmt = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

function formatDay(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(`${value}T00:00:00`);
  return Number.isNaN(d.getTime()) ? value : dateFmt.format(d);
}

const inputCls =
  "mt-1.5 h-11 w-full rounded-lg border border-[var(--border-subtle)] bg-white px-3.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--brand-primary)]";

interface Props {
  initialPhone: string;
  initialCode: string;
}

export function WarrantyLookupClient({ initialPhone, initialCode }: Props) {
  const [phone, setPhone] = useState(initialPhone);
  const [code, setCode] = useState(initialCode);
  const [errors, setErrors] = useState<{ phone?: string; code?: string }>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<PublicWarranty[] | null>(null);
  const autoRan = useRef(false);

  const run = useCallback(async (p: string, c: string) => {
    const next: { phone?: string; code?: string } = {};
    if (!/^[0-9+\s.-]{9,15}$/.test(p.trim())) {
      next.phone = "Số điện thoại chưa đúng (9–15 chữ số).";
    }
    if (!c.trim()) {
      next.code = "Vui lòng nhập mã đơn hoặc mã bảo hành.";
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    setError(null);
    try {
      const data = await lookupWarranty(p, c);
      setResults(Array.isArray(data) ? data : []);
    } catch (err) {
      setResults(null);
      if (err instanceof ApiError && err.status === 404) {
        setResults([]);
      } else {
        setError(
          err instanceof ApiError
            ? err.detail
            : "Không kết nối được máy chủ. Vui lòng thử lại sau ít phút."
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!autoRan.current && initialPhone && initialCode) {
      autoRan.current = true;
      void run(initialPhone, initialCode);
    }
  }, [initialPhone, initialCode, run]);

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
            Tra cứu bảo hành
          </li>
        </ol>
      </nav>

      {/* Header */}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--brand-gold-deep)]">
            Bảo hành điện tử chính hãng
          </p>
          <h1 className="font-editorial mt-1 text-2xl font-semibold text-[var(--brand-primary)] sm:text-[30px]">
            Tra cứu phiếu bảo hành điện tử
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
            Nhập số điện thoại mua hàng và mã đơn (hoặc mã bảo hành) để xem thời hạn bảo hành nệm, gối, chăn ga.
          </p>
        </div>
        <Link
          href="/tra-cuu-don-hang"
          className="text-xs font-semibold text-[var(--brand-gold-deep)] hover:text-[var(--brand-primary)]"
        >
          Tra cứu hành trình đơn hàng →
        </Link>
      </div>

      {/* 2-Column Balanced Grid */}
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
              void run(phone, code);
            }}
            noValidate
            className="rounded-xl border border-[var(--border-subtle)] bg-white p-5 shadow-[var(--shadow-xs)] sm:p-6"
          >
            <h2 className="text-base font-semibold text-[var(--brand-primary)]">
              Thông tin tra cứu bảo hành
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Phiếu bảo hành được kích hoạt tự động ngay khi đơn hàng hoàn tất giao nhận.
            </p>

            <div className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="w-phone"
                  className="block text-sm font-medium text-[var(--text-primary)]"
                >
                  Số điện thoại mua hàng
                </label>
                <input
                  id="w-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="09xxxxxxxx"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  aria-invalid={Boolean(errors.phone)}
                  aria-describedby={errors.phone ? "w-phone-err" : undefined}
                  className={inputCls}
                />
                {errors.phone && (
                  <p id="w-phone-err" className="mt-1 text-xs text-[#991B1B]">
                    {errors.phone}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="w-code"
                  className="block text-sm font-medium text-[var(--text-primary)]"
                >
                  Mã đơn hàng hoặc mã bảo hành
                </label>
                <input
                  id="w-code"
                  placeholder="VD: AHB-20261225-0001 hoặc BH-..."
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  aria-invalid={Boolean(errors.code)}
                  aria-describedby={errors.code ? "w-code-err" : undefined}
                  className={`${inputCls} font-mono uppercase`}
                />
                {errors.code && (
                  <p id="w-code-err" className="mt-1 text-xs text-[#991B1B]">
                    {errors.code}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-cta w-full disabled:opacity-70"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Search className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{loading ? "Đang tra cứu…" : "Tra cứu bảo hành"}</span>
              </button>
            </div>
          </form>

          <div className="mt-4 space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-white p-5 text-xs text-[var(--text-secondary)]">
            <p className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-sage)]" aria-hidden="true" />
              <span>Không lo mất phiếu giấy — toàn bộ thời hạn lưu trực tuyến theo số điện thoại.</span>
            </p>
            <p className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-gold-deep)]" aria-hidden="true" />
              <span>Hỗ trợ tiếp nhận bảo hành tại nhà đối với các dòng nệm chính hãng.</span>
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
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#DFA3A3] bg-[#FDF1F1] p-4 text-sm text-[#991B1B]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>{error}</p>
            </div>
          )}

          {results !== null && results.length === 0 && !error && (
            <div className="flex h-full min-h-[300px] flex-col items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-white p-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--bg-page)] text-[var(--text-secondary)]">
                <ShieldOff className="h-6 w-6" aria-hidden="true" />
              </span>
              <p className="mt-4 text-base font-semibold text-[var(--brand-primary)]">
                Không tìm thấy phiếu bảo hành khớp thông tin
              </p>
              <p className="mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">
                Kiểm tra lại số điện thoại và mã đơn/mã bảo hành, hoặc nhắn khung Tư vấn góc phải để cửa hàng tra cứu giúp bạn.
              </p>
            </div>
          )}

          {results && results.length > 0 && (
            <ul className="space-y-4">
              {results.map((w) => (
                <li
                  key={w.warrantyCode}
                  className="animate-fade-up rounded-xl border border-[var(--border-subtle)] bg-white p-5 shadow-[var(--shadow-xs)] sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                        Mã bảo hành {w.warrantyCode}
                        {w.orderCode ? ` · Đơn ${w.orderCode}` : ""}
                      </p>
                      <h2 className="mt-1 text-lg font-semibold text-[var(--brand-primary)]">
                        {w.productName}
                      </h2>
                      {w.sku && (
                        <p className="text-xs text-[var(--text-secondary)]">
                          SKU: {w.sku}
                        </p>
                      )}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                        w.expired
                          ? "bg-[#FDF1F1] text-[#991B1B]"
                          : "bg-[var(--bg-sprout-soft)] text-[var(--brand-sage)]"
                      }`}
                    >
                      {w.expired ? (
                        <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {w.expired ? "Hết hạn bảo hành" : `Còn ${w.daysLeft} ngày`}
                    </span>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-x-8 gap-y-2 border-t border-[var(--border-subtle)] pt-3.5 text-sm text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarClock
                        className="h-4 w-4 text-[var(--brand-gold-deep)]"
                        aria-hidden="true"
                      />
                      {formatDay(w.startsOn)} → {formatDay(w.endsOn)}
                    </span>
                    {w.customerName && <span>Khách hàng: {w.customerName}</span>}
                    {w.maskedPhone && <span>SĐT: {w.maskedPhone}</span>}
                  </div>
                  {w.claims && w.claims.length > 0 && (
                    <p className="mt-3 text-xs font-medium text-[var(--text-secondary)]">
                      Đã ghi nhận {w.claims.length} lần yêu cầu bảo hành.
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}

          {results === null && !error && (
            <div className="flex h-full min-h-[300px] flex-col items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-white p-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--bg-dawn-soft)] text-[var(--brand-gold-deep)]">
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-base font-semibold text-[var(--brand-primary)]">
                Phiếu bảo hành điện tử sẽ hiển thị tại đây
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">
                Nhập số điện thoại mua hàng và mã đơn hàng ở khung bên trái để kiểm tra ngày kích hoạt và thời gian bảo hành còn lại.
              </p>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
