"use client";

import Link from "next/link";
import { motion } from "motion/react";
import {
  Clock,
  MapPin,
  PackageSearch,
  Phone,
  QrCode,
  ShieldCheck,
  Sparkles,
  Truck,
} from "lucide-react";
import type { HeaderCategory } from "@/components/layout/SiteHeader";
import { phoneDigits } from "@/lib/store-info";
import { SHOWROOM_EASE } from "@/components/ui/MotionPrimitives";

interface SiteFooterProps {
  phone: string;
  address: string;
  storeName?: string;
  categories: HeaderCategory[];
}

export function SiteFooter({
  phone,
  address,
  storeName = "Ánh Huy Bed",
  categories,
}: SiteFooterProps) {
  const digits = phoneDigits(phone);
  const year = new Date().getFullYear();

  const catLinks =
    categories.length > 0
      ? categories.slice(0, 6)
      : [
          { slug: "chan-ga-goi", name: "Bộ Chăn Ga Gối", children: [] },
          { slug: "nem", name: "Nệm Chính Hãng", children: [] },
          { slug: "ruot-goi-topper", name: "Ruột Gối & Topper", children: [] },
          { slug: "mung-phu-kien", name: "Mùng & Phụ Kiện Phòng Ngủ", children: [] },
        ];

  return (
    <footer className="relative mt-16 bg-[var(--bg-night-deep)] text-[var(--text-on-night)]">
      {/* Animated gold top hairline sweeping left-to-right */}
      <motion.span
        aria-hidden="true"
        initial={{ scaleX: 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true, amount: "some" }}
        transition={{ duration: 0.72, ease: SHOWROOM_EASE }}
        className="absolute inset-x-0 top-0 h-[2px] origin-left bg-gradient-to-r from-[#B88A3C] via-[#F2DCA8] to-[#B88A3C]"
      />
      {/* Top Value Strip */}
      <div className="border-b border-white/10 bg-[var(--bg-night)]">
        <div className="mx-auto grid max-w-[var(--container-max)] grid-cols-2 gap-4 px-4 py-5 sm:px-6 lg:grid-cols-4 lg:px-10 2xl:px-14">
          {[
            {
              icon: Truck,
              title: "Giao & lắp tận giường",
              desc: "Kiểm hàng đúng mẫu, đúng kích thước trước khi nhận",
            },
            {
              icon: ShieldCheck,
              title: "Bảo hành điện tử",
              desc: "Tra cứu trực tuyến minh bạch bằng số điện thoại",
            },
            {
              icon: Sparkles,
              title: "Chất liệu tuyển chọn",
              desc: "Tencel, Cotton, Modal thoáng mát, êm dịu làn da",
            },
            {
              icon: QrCode,
              title: "Thanh toán linh hoạt",
              desc: "VietQR tự động, ví MoMo hoặc nhận hàng trả tiền (COD)",
            },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[var(--brand-gold-light)]">
                <item.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-white">{item.title}</p>
                <p className="mt-0.5 text-xs text-[var(--text-on-night-muted)]">
                  {item.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main 4-Column Footer */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: "some" }}
        transition={{ duration: 0.56, delay: 0.12, ease: SHOWROOM_EASE }}
        className="mx-auto grid max-w-[var(--container-max)] gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-12 lg:px-10 2xl:px-14"
      >
        {/* Brand Column */}
        <div className="lg:col-span-4">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-badge.png"
              alt={`Logo ${storeName}`}
              width={48}
              height={48}
              className="h-12 w-12 rounded-full object-contain"
            />
            <div>
              <p className="font-editorial text-xl font-semibold text-white">
                {storeName}
              </p>
              <p className="mt-0.5 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[var(--brand-gold-light)]">
                Sức Khỏe Giấc Ngủ Gia Đình Việt
              </p>
            </div>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-[var(--text-on-night-muted)]">
            Chuyên chăn, ga, gối, nệm và mùng phòng ngủ chuẩn kích thước giường Việt (1m2 đến 2m2). Tư vấn tận tâm theo thói quen nằm và độ tuổi của từng thành viên.
          </p>

          <div className="mt-5 space-y-2.5 text-sm text-[var(--text-on-night-muted)]">
            {address && (
              <p className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-gold-light)]" aria-hidden="true" />
                <span>{address}</span>
              </p>
            )}
            {digits && (
              <p className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 shrink-0 text-[var(--brand-gold-light)]" aria-hidden="true" />
                <a
                  href={`tel:${digits}`}
                  className="font-semibold text-white hover:text-[var(--brand-gold-light)]"
                >
                  {phone}
                </a>
              </p>
            )}
            <p className="flex items-center gap-2.5">
              <Clock className="h-4 w-4 shrink-0 text-[var(--brand-gold-light)]" aria-hidden="true" />
              <span>Mở cửa mỗi ngày · Hỗ trợ tư vấn trực tuyến</span>
            </p>
          </div>
        </div>

        {/* Categories */}
        <div className="lg:col-span-3">
          <h3 className="text-xs font-bold uppercase tracking-widest text-[var(--brand-gold-light)]">
            Bộ sưu tập
          </h3>
          <ul className="mt-4 space-y-2.5 text-sm text-[var(--text-on-night-muted)]">
            <li>
              <Link href="/san-pham" className="hover:text-white">
                Tất cả sản phẩm mới
              </Link>
            </li>
            {catLinks.map((c) => (
              <li key={c.slug}>
                <Link
                  href={`/san-pham?category=${encodeURIComponent(c.slug)}`}
                  className="hover:text-white"
                >
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {/* Customer Care */}
        <div className="lg:col-span-3">
          <h3 className="text-xs font-bold uppercase tracking-widest text-[var(--brand-gold-light)]">
            Dịch vụ &amp; Tra cứu
          </h3>
          <ul className="mt-4 space-y-2.5 text-sm text-[var(--text-on-night-muted)]">
            <li>
              <Link
                href="/tra-cuu-don-hang"
                className="inline-flex items-center gap-1.5 hover:text-white"
              >
                <PackageSearch className="h-3.5 w-3.5 text-[var(--brand-gold-light)]" aria-hidden="true" />
                <span>Tra cứu đơn hàng không cần đăng nhập</span>
              </Link>
            </li>
            <li>
              <Link
                href="/tra-cuu-bao-hanh"
                className="inline-flex items-center gap-1.5 hover:text-white"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--brand-gold-light)]" aria-hidden="true" />
                <span>Tra cứu phiếu bảo hành điện tử</span>
              </Link>
            </li>
            <li>
              <Link href="/thanh-toan" className="hover:text-white">
                Thanh toán lại đơn bằng QR / MoMo
              </Link>
            </li>
            <li>
              <Link href="/gio-hang" className="hover:text-white">
                Giỏ hàng &amp; báo giá trực tuyến
              </Link>
            </li>
            <li>
              <Link href="/tai-khoan" className="hover:text-white">
                Tài khoản &amp; sổ địa chỉ nhận hàng
              </Link>
            </li>
          </ul>
        </div>

        {/* Quick Size Guide */}
        <div className="lg:col-span-2">
          <h3 className="text-xs font-bold uppercase tracking-widest text-[var(--brand-gold-light)]">
            Kích thước chuẩn
          </h3>
          <ul className="mt-4 space-y-2 text-xs text-[var(--text-on-night-muted)]">
            <li>
              <Link href="/san-pham?size=1m2x2m" className="hover:text-white">
                Giường đơn: 1m2 × 2m
              </Link>
            </li>
            <li>
              <Link href="/san-pham?size=1m4x2m" className="hover:text-white">
                Giường nhỡ: 1m4 × 2m
              </Link>
            </li>
            <li>
              <Link href="/san-pham?size=1m6x2m" className="hover:text-white">
                Queen tiêu chuẩn: 1m6 × 2m
              </Link>
            </li>
            <li>
              <Link href="/san-pham?size=1m8x2m" className="hover:text-white">
                King rộng rãi: 1m8 × 2m
              </Link>
            </li>
            <li>
              <Link href="/san-pham?size=2mx2m2" className="hover:text-white">
                Super King: 2m0 × 2m2
              </Link>
            </li>
          </ul>
        </div>
      </motion.div>

      {/* Bottom Copyright */}
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-[var(--container-max)] flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-[var(--text-on-night-muted)] sm:flex-row sm:px-6 lg:px-10 2xl:px-14">
          <p>© {year} {storeName}. Bảo lưu mọi quyền.</p>
          <p>Giá &amp; tồn kho được đồng bộ trực tiếp theo thời gian thực.</p>
        </div>
      </div>
    </footer>
  );
}
