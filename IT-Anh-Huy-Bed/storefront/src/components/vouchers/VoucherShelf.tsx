"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { Sparkles } from "lucide-react";
import { useVouchers } from "@/lib/vouchers";
import { SHOWROOM_EASE } from "@/components/ui/MotionPrimitives";
import { VoucherCard } from "./VoucherCard";

export function VoucherShelf() {
  const { vouchers, saved, ready, loggedIn } = useVouchers();
  if (!ready || vouchers.length === 0) return null;

  const savedCount = vouchers.filter((v) => saved.includes(v.id)).length;

  return (
    <section
      id="uu-dai"
      aria-label="Ưu đãi và Voucher hôm nay"
      className="mt-10 rounded-2xl border border-[var(--border-subtle)] bg-white p-5 shadow-[var(--shadow-xs)] sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[var(--brand-gold-deep)]" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[var(--brand-primary)]">
            Mã ưu đãi dành riêng cho bạn
          </h2>
          {savedCount > 0 && (
            <span className="rounded-full bg-[var(--bg-sprout-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--brand-sage)]">
              Đã lưu {savedCount}
            </span>
          )}
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          {loggedIn ? (
            "Mã đã lưu tự động đồng bộ vào tài khoản của bạn."
          ) : (
            <>
              Lưu nhanh để áp ở giỏ hàng ·{" "}
              <Link
                href="/dang-nhap"
                className="font-semibold text-[var(--brand-primary)] underline"
              >
                Đăng nhập
              </Link>{" "}
              để giữ lâu dài.
            </>
          )}
        </p>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {vouchers.slice(0, 6).map((v, idx) => (
          <motion.div
            key={v.id}
            initial={{ opacity: 0, x: 34 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{
              duration: 0.48,
              delay: idx * 0.08,
              ease: SHOWROOM_EASE,
            }}
          >
            <VoucherCard v={v} saved={saved.includes(v.id)} />
          </motion.div>
        ))}
      </div>
    </section>
  );
}
