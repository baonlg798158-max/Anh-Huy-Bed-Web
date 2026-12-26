"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { CheckCircle2, QrCode, ShieldCheck, Smartphone } from "lucide-react";
import { QrPaymentPanel } from "@/components/payment/QrPaymentPanel";
import { SHOWROOM_EASE } from "@/components/ui/MotionPrimitives";

const inputCls =
  "mt-1.5 h-11 w-full rounded-lg border border-[var(--border-subtle)] bg-white px-3.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--brand-primary)]";

/** Thanh toán lại một đơn bằng QR / MoMo: nhập mã đơn + số điện thoại đặt hàng. */
export default function PayOrderPage() {
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [active, setActive] = useState<{ code: string; phone: string } | null>(
    null
  );

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const ma = sp.get("ma");
    if (ma) setCode(ma);
  }, []);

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
            Thanh toán đơn hàng
          </li>
        </ol>
      </nav>

      {/* Header */}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--brand-gold-deep)]">
            Cổng thanh toán trực tuyến
          </p>
          <h1 className="font-editorial mt-1 text-2xl font-semibold text-[var(--brand-primary)] sm:text-[30px]">
            Thanh toán đơn hàng qua VietQR &amp; MoMo
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
            Nhập mã đơn và số điện thoại đặt hàng để lấy mã QR chính xác theo số tiền còn lại của đơn.
          </p>
        </div>
        <Link
          href="/tra-cuu-don-hang"
          className="text-xs font-semibold text-[var(--brand-gold-deep)] hover:text-[var(--brand-primary)]"
        >
          Tra cứu trạng thái đơn hàng →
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
            className="rounded-xl border border-[var(--border-subtle)] bg-white p-5 shadow-[var(--shadow-xs)] sm:p-6"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim() && phone.trim()) {
                setActive({ code: code.trim(), phone: phone.trim() });
              }
            }}
          >
            <h2 className="text-base font-semibold text-[var(--brand-primary)]">
              Nhập thông tin đơn hàng
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Hệ thống đối chiếu đúng mã đơn và số điện thoại trước khi hiển thị QR thanh toán.
            </p>

            <div className="mt-5 space-y-4">
              <label className="block text-sm font-medium text-[var(--text-primary)]">
                Mã đơn hàng
                <input
                  className={`${inputCls} font-mono uppercase`}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="VD: AHB-20261225-0001"
                  required
                />
              </label>

              <label className="block text-sm font-medium text-[var(--text-primary)]">
                Số điện thoại đặt hàng
                <input
                  className={inputCls}
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="09xxxxxxxx"
                  required
                />
              </label>

              <button type="submit" className="btn-cta w-full">
                <QrCode className="h-4 w-4" aria-hidden="true" />
                <span>Lấy mã thanh toán</span>
              </button>
            </div>
          </form>

          {/* Compact Reassurance Box */}
          <div className="mt-4 space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-white p-5 text-xs text-[var(--text-secondary)]">
            <p className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-sage)]" aria-hidden="true" />
              <span>Nội dung chuyển khoản và số tiền được điền sẵn tự động, không sợ sai sót.</span>
            </p>
            <p className="flex items-start gap-2.5">
              <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-gold-deep)]" aria-hidden="true" />
              <span>Hỗ trợ mọi ứng dụng ngân hàng Việt Nam (VietQR) và ví điện tử MoMo.</span>
            </p>
            <p className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>Trạng thái thanh toán cập nhật tự động sau khi chuyển khoản thành công.</span>
            </p>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 26 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.52, delay: 0.14, ease: SHOWROOM_EASE }}
          className="lg:col-span-7"
        >
          {active ? (
            <QrPaymentPanel
              key={`${active.code}|${active.phone}`}
              orderCode={active.code}
              phone={active.phone}
            />
          ) : (
            <div className="flex h-full min-h-[300px] flex-col items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-white p-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--bg-dawn-soft)] text-[var(--brand-gold-deep)]">
                <QrCode className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-base font-semibold text-[var(--brand-primary)]">
                Mã QR thanh toán sẽ hiển thị tại đây
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">
                Điền mã đơn (bắt đầu bằng <code className="rounded bg-[var(--bg-page)] px-1.5 py-0.5 font-mono text-xs text-[var(--brand-primary)]">AHB-</code>) và số điện thoại ở khung bên trái để lấy mã QR chuyển khoản ngay.
              </p>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
