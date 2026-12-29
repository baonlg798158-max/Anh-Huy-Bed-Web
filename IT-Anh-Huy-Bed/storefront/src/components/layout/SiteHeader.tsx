"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { SHOWROOM_EASE } from "@/components/ui/MotionPrimitives";
import {
  ChevronDown,
  ChevronRight,
  Menu,
  PackageSearch,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  User,
  X,
} from "lucide-react";
import {
  CUSTOMER_AUTH_EVENT,
  getCustomerToken,
} from "@/lib/api-client";
import { openCartDrawer, useCart } from "@/lib/cart";
import { phoneDigits } from "@/lib/store-info";
import { SearchAutocomplete } from "@/components/ux/SearchAutocomplete";

export interface HeaderCategory {
  slug: string;
  name: string;
  children: { slug: string; name: string }[];
}

interface SiteHeaderProps {
  categories: HeaderCategory[];
  phone: string;
}

const POPULAR_SIZES = [
  { label: "1m2 × 2m", value: "1m2x2m" },
  { label: "1m4 × 2m", value: "1m4x2m" },
  { label: "1m6 × 2m", value: "1m6x2m" },
  { label: "1m8 × 2m", value: "1m8x2m" },
  { label: "2m0 × 2m2", value: "2mx2m2" },
];

const PRICE_RANGES = [
  { label: "Dưới 1 triệu", value: "0-1000000" },
  { label: "Từ 1 – 3 triệu", value: "1000000-3000000" },
  { label: "Từ 3 – 6 triệu", value: "3000000-6000000" },
  { label: "Từ 6 – 10 triệu", value: "6000000-10000000" },
  { label: "Trên 10 triệu", value: "10000000-" },
];

const FS_KEY = "anhhuy_fs";
type FontScale = "s" | "m" | "l";

export const TEXT_SIZE_BOOT_SCRIPT = `try{var f=localStorage.getItem("anhhuy_fs");if(f==="m"||f==="l")document.documentElement.setAttribute("data-fs",f);}catch(e){}`;

export function SiteHeader({ categories, phone }: SiteHeaderProps) {
  const pathname = usePathname();
  const { count } = useCart();
  const digits = phoneDigits(phone);

  const [scrolled, setScrolled] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [fontScale, setFontScale] = useState<FontScale>("s");
  const [badgePop, setBadgePop] = useState(false);
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);
  const prevCount = useRef(count);
  const megaTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const syncAuth = () => setLoggedIn(Boolean(getCustomerToken()));
    syncAuth();
    window.addEventListener(CUSTOMER_AUTH_EVENT, syncAuth);
    return () => window.removeEventListener(CUSTOMER_AUTH_EVENT, syncAuth);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(FS_KEY);
      if (saved === "m" || saved === "l") setFontScale(saved);
    } catch {
      // Ignore private browsing
    }
  }, []);

  useEffect(() => {
    if (count > prevCount.current) {
      setBadgePop(false);
      requestAnimationFrame(() => setBadgePop(true));
    }
    prevCount.current = count;
  }, [count]);

  useEffect(() => {
    setMegaOpen(false);
    setMobileOpen(false);
    setMobileSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen]);

  const applyFontScale = (next: FontScale) => {
    setFontScale(next);
    try {
      if (next === "s") {
        document.documentElement.removeAttribute("data-fs");
        localStorage.removeItem(FS_KEY);
      } else {
        document.documentElement.setAttribute("data-fs", next);
        localStorage.setItem(FS_KEY, next);
      }
    } catch {
      // Ignore storage error
    }
  };

  const openMega = () => {
    if (megaTimer.current) clearTimeout(megaTimer.current);
    setMegaOpen(true);
  };
  const closeMegaDelayed = () => {
    if (megaTimer.current) clearTimeout(megaTimer.current);
    megaTimer.current = setTimeout(() => setMegaOpen(false), 130);
  };

  const flatSearchCats = categories.flatMap((c) => [
    { slug: c.slug, name: c.name },
    ...c.children,
  ]);

  const displayCats: HeaderCategory[] =
    categories.length > 0
      ? categories
      : [
          { slug: "chan-ga-goi", name: "Chăn Ga Gối", children: [] },
          { slug: "nem", name: "Nệm Cao Cấp", children: [] },
          { slug: "ruot-goi-topper", name: "Ruột Gối & Topper", children: [] },
          { slug: "mung-phu-kien", name: "Mùng & Phụ Kiện", children: [] },
        ];

  return (
    <>
      {/* 1. Top Announcement & Utility Bar (Slide down + sliding gold font-scale pill) */}
      <motion.div
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, ease: SHOWROOM_EASE }}
        className="hd-strip bg-[var(--brand-red)] text-[11.5px] text-[var(--text-on-night-muted)] [--text-on-night:#fff3e6] [--text-on-night-muted:#f5d9c6] [--brand-gold-light:#f8d98f]"
      >
        <div className="mx-auto flex h-9 max-w-[var(--container-max)] items-center justify-between gap-3 px-4 sm:px-6 lg:px-10 2xl:px-14">
          <span className="group inline-flex min-w-0 items-center gap-1.5 truncate font-medium text-[var(--text-on-night)]">
            <Truck
              className="h-3.5 w-3.5 shrink-0 text-[var(--brand-gold-light)] transition-transform duration-300 group-hover:translate-x-1"
              aria-hidden="true"
            />
            <span className="truncate">
              Giao &amp; lắp đặt tận phòng · Bảo hành điện tử chính hãng
            </span>
          </span>

          <div className="flex shrink-0 items-center gap-4">
            <Link
              href="/tra-cuu-don-hang"
              className="hidden items-center gap-1 whitespace-nowrap transition hover:-translate-y-0.5 hover:text-white sm:inline-flex"
            >
              <PackageSearch className="h-3.5 w-3.5 text-[var(--brand-gold-light)]" aria-hidden="true" />
              <span>Tra cứu đơn</span>
            </Link>
            <Link
              href="/tra-cuu-bao-hanh"
              className="hidden items-center gap-1 whitespace-nowrap transition hover:-translate-y-0.5 hover:text-white md:inline-flex"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--brand-gold-light)]" aria-hidden="true" />
              <span>Bảo hành</span>
            </Link>
            {digits && (
              <a
                href={`tel:${digits}`}
                className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-[var(--brand-gold-light)] transition hover:-translate-y-0.5 hover:text-white"
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{phone}</span>
              </a>
            )}

            {/* Non-blocking Font Size Switcher with sliding gold spring pill */}
            <div
              className="inline-flex items-center rounded-full border border-white/15 bg-white/5 p-0.5"
              role="group"
              aria-label="Chỉnh cỡ chữ"
            >
              {(
                [
                  { id: "s", label: "A", title: "Cỡ chữ chuẩn" },
                  { id: "m", label: "A+", title: "Cỡ chữ lớn" },
                  { id: "l", label: "A++", title: "Cỡ chữ rất lớn" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.title}
                  aria-pressed={fontScale === opt.id}
                  onClick={() => applyFontScale(opt.id)}
                  className={`relative rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold leading-none transition-colors ${
                    fontScale === opt.id
                      ? "text-[#0D1726]"
                      : "text-white/70 hover:text-white"
                  }`}
                >
                  {fontScale === opt.id && (
                    <motion.span
                      layoutId="header-fs-pill"
                      transition={{ type: "spring", stiffness: 460, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[var(--brand-gold)]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </motion.div>

      {/* 2. Sticky 2-Tier Edena Retail Header */}
      <header
        className={`hd-warm sticky top-0 z-40 border-b bg-[var(--hd-bg)] transition-shadow duration-200 ${
          scrolled
            ? "border-[var(--border-subtle)] shadow-[0_8px_22px_-14px_rgba(110,35,16,0.35)]"
            : "border-[var(--border-subtle)]"
        }`}
      >
        {/* Row 1: Brand + Full Search + Utility Actions */}
        <div className="mx-auto flex h-[72px] sm:h-[84px] max-w-[var(--container-max)] items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8 lg:px-10 2xl:px-14">
          {/* Mobile Menu Trigger */}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Mở danh mục sản phẩm"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--brand-primary)] transition active:scale-95 lg:hidden"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          {/* Brand Logo (Emblem spring pop + Wordmark slide) */}
          <Link
            href="/"
            className="group flex min-w-0 shrink items-center gap-2.5 sm:gap-3.5 rounded-lg py-0.5 focus-visible:outline-none"
          >
            <motion.img
              src="/logo-badge.png"
              alt="Logo Ánh Huy Bed"
              width={64}
              height={64}
              initial={{ opacity: 0, scale: 0.72, rotate: -14 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 360, damping: 24, delay: 0.06 }}
              whileHover={{ scale: 1.08, rotate: 4 }}
              className="h-11 w-11 sm:h-16 sm:w-16 rounded-2xl object-cover shadow-[0_8px_18px_-8px_rgba(110,35,16,0.6)] ring-1 ring-[var(--brand-red)]/30"
            />
            <motion.div
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, delay: 0.12, ease: SHOWROOM_EASE }}
              className="whitespace-nowrap leading-none"
            >
              <span className="font-editorial block text-[20px] sm:text-[26px] font-bold tracking-[-0.02em] text-[var(--brand-primary)] transition-colors group-hover:text-[var(--brand-gold-deep)]">
                Ánh Huy
              </span>
              <span className="mt-1.5 hidden sm:block text-[10.5px] font-semibold uppercase tracking-[0.2em] text-[var(--brand-gold-deep)]">
                Chăn · Ga · Gối · Nệm
              </span>
            </motion.div>
          </Link>

          {/* Desktop Spacious Search Box (Center expand reveal) */}
          <motion.div
            initial={{ opacity: 0, scaleX: 0.9 }}
            animate={{ opacity: 1, scaleX: 1 }}
            transition={{ duration: 0.44, delay: 0.14, ease: SHOWROOM_EASE }}
            className="hidden max-w-lg flex-1 origin-center lg:block"
          >
            <SearchAutocomplete categories={flatSearchCats} shortcut />
          </motion.div>

          {/* Right Action Controls (Slide from right + tactile button spring) */}
          <motion.div
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.42, delay: 0.18, ease: SHOWROOM_EASE }}
            className="flex shrink-0 items-center gap-2"
          >
            <button
              type="button"
              onClick={() => setMobileSearchOpen((v) => !v)}
              aria-label="Tìm kiếm sản phẩm"
              aria-expanded={mobileSearchOpen}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-primary)] lg:hidden"
            >
              {mobileSearchOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4 fill-none stroke-current stroke-2"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-4.2-4.2" />
                </svg>
              )}
            </button>

            <Link
              href={loggedIn ? "/tai-khoan" : "/dang-nhap"}
              aria-label={loggedIn ? "Tài khoản của tôi" : "Đăng nhập tài khoản"}
              className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-transparent px-3 text-[13.5px] font-medium text-[var(--text-primary)] transition hover:-translate-y-0.5 hover:border-[var(--border-subtle)] hover:bg-[var(--bg-page)]"
            >
              <User className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
              <span className="hidden sm:inline">
                {loggedIn ? "Tài khoản" : "Đăng nhập"}
              </span>
            </Link>

            <motion.button
              type="button"
              whileHover={{ y: -1.5 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => openCartDrawer()}
              aria-label={`Mở giỏ hàng (${count} sản phẩm)`}
              className="btn-cta relative !min-h-0 h-10 !rounded-full px-4 text-[13.5px] font-semibold"
            >
              <ShoppingBag className="h-4 w-4 text-[var(--brand-gold-light)]" aria-hidden="true" />
              <span className="hidden sm:inline">Giỏ hàng</span>
              <span
                onAnimationEnd={() => setBadgePop(false)}
                className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--brand-gold)] px-1.5 text-[11px] font-bold text-[#0D1726] ${
                  badgePop ? "animate-badge-pop" : ""
                }`}
              >
                {count}
              </span>
            </motion.button>
          </motion.div>
        </div>

        {/* Row 2: Dedicated Single-Line Category Navigation Bar (Staggered rise + Magnetic hover indicator) */}
        <div className="relative hidden bg-[var(--hd-bg-soft)] lg:block">
          <motion.span
            aria-hidden="true"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.52, delay: 0.16, ease: SHOWROOM_EASE }}
            className="absolute inset-x-0 top-0 h-px origin-left bg-[var(--border-subtle)]/80"
          />
          <div className="mx-auto flex h-11 max-w-[var(--container-max)] items-center justify-between gap-6 px-4 sm:px-6 lg:px-10 2xl:px-14">
            <nav
              aria-label="Điều hướng chính"
              onMouseLeave={() => setHoveredNav(null)}
              className="flex items-center gap-1.5"
            >
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.36, delay: 0.18, ease: SHOWROOM_EASE }}
                className="relative"
                onMouseEnter={() => {
                  setHoveredNav("collection");
                  openMega();
                }}
                onMouseLeave={closeMegaDelayed}
              >
                <Link
                  href="/san-pham"
                  aria-expanded={megaOpen}
                  onFocus={openMega}
                  className="relative inline-flex h-11 items-center gap-1.5 whitespace-nowrap px-3 text-[13.5px] font-semibold text-[var(--brand-primary)] transition hover:text-[var(--brand-gold-deep)]"
                >
                  {(hoveredNav === "collection" || megaOpen) && (
                    <motion.span
                      layoutId="header-nav-indicator"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="pointer-events-none absolute inset-x-1 bottom-0 h-[2px] rounded-full bg-[var(--brand-gold)]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">Bộ sưu tập</span>
                  <ChevronDown
                    className={`relative z-10 h-3.5 w-3.5 transition-transform duration-200 ${
                      megaOpen ? "rotate-180 text-[var(--brand-gold-deep)]" : ""
                    }`}
                    aria-hidden="true"
                  />
                </Link>
              </motion.div>

              {displayCats.slice(0, 5).map((cat, idx) => (
                <motion.div
                  key={cat.slug}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.36,
                    delay: 0.22 + idx * 0.045,
                    ease: SHOWROOM_EASE,
                  }}
                  onMouseEnter={() => setHoveredNav(cat.slug)}
                  className="relative"
                >
                  <Link
                    href={`/san-pham?category=${encodeURIComponent(cat.slug)}`}
                    className="relative inline-flex h-11 items-center whitespace-nowrap px-3 text-[13.5px] font-medium text-[var(--text-primary)] transition hover:text-[var(--brand-gold-deep)]"
                  >
                    {hoveredNav === cat.slug && (
                      <motion.span
                        layoutId="header-nav-indicator"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="pointer-events-none absolute inset-x-1 bottom-0 h-[2px] rounded-full bg-[var(--brand-gold)]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{cat.name}</span>
                  </Link>
                </motion.div>
              ))}

              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.36, delay: 0.44, ease: SHOWROOM_EASE }}
                onMouseEnter={() => setHoveredNav("promo")}
                className="relative"
              >
                <Link
                  href="/#uu-dai"
                  className="relative inline-flex h-11 items-center gap-1.5 whitespace-nowrap px-3 text-[13.5px] font-semibold text-[var(--brand-sale)] transition hover:opacity-85"
                >
                  {hoveredNav === "promo" && (
                    <motion.span
                      layoutId="header-nav-indicator"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="pointer-events-none absolute inset-x-1 bottom-0 h-[2px] rounded-full bg-[var(--brand-sale)]"
                      aria-hidden="true"
                    />
                  )}
                  <Sparkles className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
                  <span className="relative z-10">Ưu đãi</span>
                </Link>
              </motion.div>
            </nav>

            {/* Quick Bed-Size Jump Links (Staggered pop from right) */}
            <div className="hidden items-center gap-2 text-xs text-[var(--text-secondary)] xl:flex">
              <motion.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.35, delay: 0.32 }}
                className="text-[11px] font-medium text-[var(--text-muted)]"
              >
                Size chuẩn:
              </motion.span>
              {["1m6x2m", "1m8x2m", "2mx2m2"].map((sz, idx) => (
                <motion.div
                  key={sz}
                  initial={{ opacity: 0, scale: 0.82, x: 10 }}
                  animate={{ opacity: 1, scale: 1, x: 0 }}
                  transition={{
                    type: "spring",
                    stiffness: 360,
                    damping: 24,
                    delay: 0.36 + idx * 0.06,
                  }}
                  whileHover={{ y: -1.5 }}
                  whileTap={{ scale: 0.95 }}
                >
                  <Link
                    href={`/san-pham?size=${sz}`}
                    className="inline-block rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-primary)] transition hover:border-[var(--brand-primary)] hover:bg-white"
                  >
                    {sz.replace("x", " × ")}
                  </Link>
                </motion.div>
              ))}
            </div>
          </div>
        </div>

        {/* Mobile Expandable Search Bar */}
        <AnimatePresence>
          {mobileSearchOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.24, ease: SHOWROOM_EASE }}
              className="overflow-hidden border-t border-[var(--border-subtle)] bg-white lg:hidden"
            >
              <div className="px-4 py-3">
                <SearchAutocomplete
                  categories={flatSearchCats}
                  onNavigate={() => setMobileSearchOpen(false)}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Desktop Multi-Column Mega-Menu (Edena-style: Category Tree + Sizes + Price Tiers) */}
        <AnimatePresence>
          {megaOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: SHOWROOM_EASE }}
              onMouseEnter={openMega}
              onMouseLeave={closeMegaDelayed}
              className="hidden border-t border-[var(--border-subtle)] bg-white shadow-[var(--shadow-dropdown)] lg:block"
            >
            <div className="mx-auto grid max-w-[var(--container-max)] grid-cols-12 gap-8 px-6 py-7 lg:px-10 2xl:px-14">
              {/* Columns 1–6: Product Categories */}
              <div className="col-span-6">
                <p className="text-xs font-bold uppercase tracking-widest text-[var(--brand-gold-deep)]">
                  Danh mục sản phẩm
                </p>
                <div className="mt-3.5 grid grid-cols-2 gap-x-6 gap-y-4">
                  {displayCats.map((cat) => (
                    <div key={cat.slug}>
                      <Link
                        href={`/san-pham?category=${encodeURIComponent(cat.slug)}`}
                        onClick={() => setMegaOpen(false)}
                        className="inline-flex items-center gap-1 text-sm font-bold text-[var(--brand-primary)] hover:text-[var(--brand-gold-deep)]"
                      >
                        <span>{cat.name}</span>
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                      {cat.children.length > 0 && (
                        <ul className="mt-1.5 space-y-1">
                          {cat.children.slice(0, 5).map((sub) => (
                            <li key={sub.slug}>
                              <Link
                                href={`/san-pham?category=${encodeURIComponent(sub.slug)}`}
                                onClick={() => setMegaOpen(false)}
                                className="text-xs text-[var(--text-secondary)] hover:text-[var(--brand-primary)]"
                              >
                                {sub.name}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Columns 7–9: Shop by Bed Size */}
              <div className="col-span-3 border-l border-[var(--border-subtle)] pl-6">
                <p className="text-xs font-bold uppercase tracking-widest text-[var(--brand-gold-deep)]">
                  Chọn theo kích thước
                </p>
                <div className="mt-3.5 flex flex-wrap gap-2">
                  {POPULAR_SIZES.map((sz) => (
                    <Link
                      key={sz.value}
                      href={`/san-pham?size=${encodeURIComponent(sz.value)}`}
                      onClick={() => setMegaOpen(false)}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand-primary)] hover:bg-white"
                    >
                      {sz.label}
                    </Link>
                  ))}
                </div>
              </div>

              {/* Columns 10–12: Shop by Price Tier */}
              <div className="col-span-3 border-l border-[var(--border-subtle)] pl-6">
                <p className="text-xs font-bold uppercase tracking-widest text-[var(--brand-gold-deep)]">
                  Chọn theo mức giá
                </p>
                <ul className="mt-3.5 space-y-2">
                  {PRICE_RANGES.map((pr) => (
                    <li key={pr.value}>
                      <Link
                        href={`/san-pham?price=${encodeURIComponent(pr.value)}`}
                        onClick={() => setMegaOpen(false)}
                        className="inline-flex items-center gap-1.5 text-sm text-[var(--text-secondary)] hover:font-semibold hover:text-[var(--brand-primary)]"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-gold)]" aria-hidden="true" />
                        <span>{pr.label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* 3. Mobile Slide-Over Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div
            className="fixed inset-0 z-50 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Menu điều hướng"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="fixed inset-0 bg-[#0D1726]/55 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.34, ease: SHOWROOM_EASE }}
              className="relative z-10 flex h-full w-[86vw] max-w-sm flex-col bg-white shadow-2xl"
            >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--brand-red)] px-4 py-3.5 text-white">
              <div className="flex items-center gap-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo-badge.png"
                  alt=""
                  width={38}
                  height={38}
                  className="h-9 w-9 rounded-full object-contain"
                />
                <span className="font-editorial text-lg font-bold">Ánh Huy Bed</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Đóng menu"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white/80 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4">
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--brand-gold-deep)]">
                Danh mục sản phẩm
              </p>
              <ul className="mt-2 divide-y divide-[var(--border-subtle)]">
                <li>
                  <Link
                    href="/san-pham"
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[46px] items-center justify-between text-sm font-bold text-[var(--brand-primary)]"
                  >
                    <span>Tất cả sản phẩm</span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </li>
                {displayCats.map((cat) => (
                  <li key={cat.slug} className="py-1">
                    <Link
                      href={`/san-pham?category=${encodeURIComponent(cat.slug)}`}
                      onClick={() => setMobileOpen(false)}
                      className="flex min-h-[44px] items-center justify-between text-sm font-semibold text-[var(--text-primary)]"
                    >
                      <span>{cat.name}</span>
                      <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                    </Link>
                    {cat.children.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-1.5 pl-2">
                        {cat.children.map((sub) => (
                          <Link
                            key={sub.slug}
                            href={`/san-pham?category=${encodeURIComponent(sub.slug)}`}
                            onClick={() => setMobileOpen(false)}
                            className="rounded-md bg-[var(--bg-page)] px-2.5 py-1 text-xs text-[var(--text-secondary)]"
                          >
                            {sub.name}
                          </Link>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>

              <p className="mt-5 text-xs font-bold uppercase tracking-widest text-[var(--brand-gold-deep)]">
                Chọn nhanh kích thước
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {POPULAR_SIZES.map((sz) => (
                  <Link
                    key={sz.value}
                    href={`/san-pham?size=${encodeURIComponent(sz.value)}`}
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    {sz.label}
                  </Link>
                ))}
              </div>

              <p className="mt-6 text-xs font-bold uppercase tracking-widest text-[var(--brand-gold-deep)]">
                Tiện ích khách hàng
              </p>
              <div className="mt-2 grid gap-2 text-sm">
                <Link
                  href="/tra-cuu-don-hang"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center gap-2.5 rounded-lg bg-[var(--bg-page)] px-3 font-medium"
                >
                  <PackageSearch className="h-4 w-4 text-[var(--brand-gold-deep)]" aria-hidden="true" />
                  <span>Tra cứu hành trình đơn hàng</span>
                </Link>
                <Link
                  href="/tra-cuu-bao-hanh"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center gap-2.5 rounded-lg bg-[var(--bg-page)] px-3 font-medium"
                >
                  <ShieldCheck className="h-4 w-4 text-[var(--brand-gold-deep)]" aria-hidden="true" />
                  <span>Tra cứu bảo hành điện tử</span>
                </Link>
                <Link
                  href="/thanh-toan"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center gap-2.5 rounded-lg bg-[var(--bg-page)] px-3 font-medium"
                >
                  <Truck className="h-4 w-4 text-[var(--brand-gold-deep)]" aria-hidden="true" />
                  <span>Thanh toán QR / MoMo cho đơn đã đặt</span>
                </Link>
                <Link
                  href={loggedIn ? "/tai-khoan" : "/dang-nhap"}
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center gap-2.5 rounded-lg bg-[var(--bg-page)] px-3 font-medium"
                >
                  <User className="h-4 w-4 text-[var(--brand-gold-deep)]" aria-hidden="true" />
                  <span>{loggedIn ? "Quản lý tài khoản & đơn mua" : "Đăng nhập / Đăng ký"}</span>
                </Link>
              </div>
            </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
