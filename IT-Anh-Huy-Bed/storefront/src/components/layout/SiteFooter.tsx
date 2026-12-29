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
import { InkLandscape } from "@/components/layout/InkLandscape";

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
    <footer className="relative mt-16">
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
      <div className="border-b border-white/10 bg-[var(--brand-red)] text-[var(--text-on-night)] [--text-on-night-muted:#f5d9c6] [--brand-gold-light:#f8d98f]">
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

      {/* Chân trang tranh mực */}
      <div className="site-footer">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.56, delay: 0.12, ease: SHOWROOM_EASE }}
          className="footer-inner"
        >
          <div className="footer-grid">
            {/* Thương hiệu + liên hệ */}
            <div className="f-brand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo-badge.png" alt={`Logo ${storeName}`} width={96} height={96} className="h-24 w-24 rounded-2xl object-cover shadow-[0_10px_22px_-10px_rgba(110,35,16,0.6)] ring-2 ring-[#F2B54A]/80" />
              <p className="font-editorial mt-4 text-3xl font-semibold">{storeName}</p>
              <p className="brand-blurb">
                Chuyên chăn, ga, gối, nệm và mùng phòng ngủ chuẩn kích thước giường Việt (1m2 đến 2m2). Tư vấn tận tâm theo thói quen nằm và độ tuổi của từng thành viên.
              </p>
              <ul className="contact-list">
                {address && (
                  <li><MapPin className="h-4 w-4" aria-hidden="true" /><span>{address}</span></li>
                )}
                {digits && (
                  <li><Phone className="h-4 w-4" aria-hidden="true" /><a href={`tel:${digits}`}>{phone}</a></li>
                )}
                <li><Clock className="h-4 w-4" aria-hidden="true" /><span>Mở cửa mỗi ngày · Hỗ trợ tư vấn trực tuyến</span></li>
              </ul>
            </div>

            {/* Bộ sưu tập */}
            <div>
              <h3 className="col-title">Bộ sưu tập</h3>
              <ul className="link-list">
                <li><Link href="/san-pham">Tất cả sản phẩm mới</Link></li>
                {catLinks.map((c) => (
              <li key={c.slug}>
                <Link
                  href={`/san-pham?category=${encodeURIComponent(c.slug)}`}
                  
                >
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
            </div>

            {/* Dịch vụ & tra cứu */}
            <div>
              <h3 className="col-title">Dịch vụ &amp; Tra cứu</h3>
              <ul className="link-list">
                <li><Link href="/tra-cuu-don-hang"><PackageSearch className="h-3.5 w-3.5" aria-hidden="true" /><span>Tra cứu đơn hàng không cần đăng nhập</span></Link></li>
                <li><Link href="/tra-cuu-bao-hanh"><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /><span>Tra cứu phiếu bảo hành điện tử</span></Link></li>
                <li><Link href="/thanh-toan">Thanh toán lại đơn bằng QR / MoMo</Link></li>
                <li><Link href="/gio-hang">Giỏ hàng &amp; báo giá trực tuyến</Link></li>
                <li><Link href="/tai-khoan">Tài khoản &amp; sổ địa chỉ nhận hàng</Link></li>
              </ul>
            </div>

            {/* Kích thước chuẩn */}
            <div>
              <h3 className="col-title">Kích thước chuẩn</h3>
              <ul className="link-list">
                <li><Link href="/san-pham?size=1m2x2m">Giường đơn: 1m2 × 2m</Link></li>
                <li><Link href="/san-pham?size=1m4x2m">Giường nhỡ: 1m4 × 2m</Link></li>
                <li><Link href="/san-pham?size=1m6x2m">Queen tiêu chuẩn: 1m6 × 2m</Link></li>
                <li><Link href="/san-pham?size=1m8x2m">King rộng rãi: 1m8 × 2m</Link></li>
                <li><Link href="/san-pham?size=2mx2m2">Super King: 2m0 × 2m2</Link></li>
              </ul>
            </div>
          </div>
        </motion.div>
        <div className="footer-media" aria-hidden="true">
          <InkLandscape />
        </div>
        <div className="footer-bottom">
          <p>© {year} {storeName}. Bảo lưu mọi quyền.</p>
          <p>Giá &amp; tồn kho được đồng bộ trực tiếp theo thời gian thực.</p>
        </div>
      </div>
    </footer>
  );
}
