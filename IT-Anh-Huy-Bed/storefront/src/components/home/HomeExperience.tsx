"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import useEmblaCarousel from "embla-carousel-react";
import Fade from "embla-carousel-fade";
import {
  ArrowRight,
  BedDouble,
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  MessageCircle,
  Phone,
  ShieldCheck,
  Star,
  Truck,
} from "lucide-react";
import { resolveMediaUrl } from "@/lib/api-client";
import { safeHref } from "@/lib/safe-url";
import { phoneDigits, type HomeLook, type HomeReview } from "@/lib/store-info";
import {
  Reveal,
  SHOWROOM_EASE,
  StaggerGrid,
  StaggerItem,
} from "@/components/ui/MotionPrimitives";
import { ProductCard } from "@/components/catalog/ProductCard";
import { VoucherShelf } from "@/components/vouchers/VoucherShelf";
import { LookDialog } from "@/components/home/LookDialog";
import { MattressAnatomyShowcase } from "@/components/home/MattressAnatomyShowcase";
import { OPEN_CHAT_EVENT } from "@/components/layout/ChatPanel";
import type { PublicProductSummary } from "@/lib/types";

export interface HomeSlide {
  title: string;
  subtitle: string;
  link: string;
  imageUrl?: string | null;
  eyebrow?: string;
}

export interface HomeCategorySection {
  slug: string;
  name: string;
  imageUrl?: string | null;
  children: { slug: string; name: string }[];
  products: PublicProductSummary[];
}

interface HomeExperienceProps {
  slides: HomeSlide[];
  categories: HomeCategorySection[];
  newest: PublicProductSummary[];
  valuePicks: PublicProductSummary[];
  looks: HomeLook[];
  reviews: HomeReview[];
  phone: string;
  backendAvailable: boolean;
}

const SLIDE_INTERVAL_MS = 6200;

function splitBalancedLines(text: string): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  if (words.length <= 4) return [clean];
  const mid = Math.ceil(clean.length / 2);
  let splitIdx = 1;
  let acc = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < words.length - 1; i++) {
    acc += words[i].length + (i > 0 ? 1 : 0);
    const diff = Math.abs(acc - mid);
    if (diff < bestDiff) {
      bestDiff = diff;
      splitIdx = i + 1;
    }
  }
  return [words.slice(0, splitIdx).join(" "), words.slice(splitIdx).join(" ")];
}

const FALLBACK_CATEGORY_IMAGES: Record<string, string> = {
  "chan-ga-goi": "/images/cat-bedding.jpg",
  nem: "/images/cat-mattress.jpg",
  "ruot-goi-topper": "/images/cat-pillow.jpg",
  "mung-phu-kien": "/images/cat-accessories.jpg",
};

export function HomeExperience({
  slides,
  categories,
  newest,
  valuePicks,
  looks,
  reviews,
  phone,
  backendAvailable,
}: HomeExperienceProps) {
  const digits = phoneDigits(phone);
  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [activeTab, setActiveTab] = useState<string>("new");
  const [openLookIdx, setOpenLookIdx] = useState<number | null>(null);

  const safeSlides: HomeSlide[] =
    slides.length > 0
      ? slides
      : [
          {
            eyebrow: "Bộ Sưu Tập Chủ Đạo",
            title: "Chăn Ga Gối Nệm Êm Sâu Từng Giấc Ngủ",
            subtitle:
              "Chất liệu Tencel mát mịn, Cotton thoáng khí bốn mùa và nệm nâng đỡ chuẩn cột sống. Đủ kích thước giường từ 1m2 đến 2m2.",
            link: "/san-pham",
            imageUrl: "/images/hero-bedroom.jpg",
          },
        ];

  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: safeSlides.length > 1 }, [
    Fade(),
  ]);

  const onEmblaSelect = useCallback(() => {
    if (!emblaApi) return;
    setSlideIdx(emblaApi.selectedScrollSnap());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    onEmblaSelect();
    emblaApi.on("select", onEmblaSelect);
    return () => {
      emblaApi.off("select", onEmblaSelect);
    };
  }, [emblaApi, onEmblaSelect]);

  useEffect(() => {
    if (!emblaApi || safeSlides.length <= 1 || paused) return;
    const id = setInterval(() => {
      emblaApi.scrollNext();
    }, SLIDE_INTERVAL_MS);
    return () => clearInterval(id);
  }, [emblaApi, safeSlides.length, paused]);

  const currentSlide = safeSlides[slideIdx] ?? safeSlides[0];

  const tabs = [
    { id: "new", label: "Sản phẩm mới", items: newest },
    ...(valuePicks.length > 0
      ? [{ id: "value", label: "Giá tốt dễ mua", items: valuePicks }]
      : []),
    ...categories
      .filter((c) => c.products.length > 0)
      .slice(0, 4)
      .map((c) => ({ id: `cat-${c.slug}`, label: c.name, items: c.products })),
  ];
  const currentTab = tabs.find((t) => t.id === activeTab) ?? tabs[0];

  const fallbackTiles: HomeCategorySection[] =
    categories.length > 0
      ? categories.slice(0, 4)
      : [
          {
            slug: "chan-ga-goi",
            name: "Bộ Chăn Ga Gối",
            imageUrl: "/images/cat-bedding.jpg",
            children: [
              { slug: "tencel", name: "Tencel mát mịn" },
              { slug: "cotton", name: "Cotton thoáng khí" },
            ],
            products: [],
          },
          {
            slug: "nem",
            name: "Nệm Nâng Đỡ Cột Sống",
            imageUrl: "/images/cat-mattress.jpg",
            children: [
              { slug: "nem-foam", name: "Nệm Foam" },
              { slug: "nem-lo-xo", name: "Nệm Lò Xo" },
            ],
            products: [],
          },
          {
            slug: "ruot-goi-topper",
            name: "Ruột Gối & Topper",
            imageUrl: "/images/cat-pillow.jpg",
            children: [
              { slug: "goi-nam", name: "Ruột gối êm" },
              { slug: "topper", name: "Topper làm mềm nệm" },
            ],
            products: [],
          },
          {
            slug: "mung-phu-kien",
            name: "Mùng & Phụ Kiện",
            imageUrl: "/images/cat-accessories.jpg",
            children: [{ slug: "bao-ve-nem", name: "Tấm bảo vệ nệm" }],
            products: [],
          },
        ];

  return (
    <div>
      {/* 1. FULL-BLEED EDITORIAL HERO (Embla Fade + GPU Entrance, zero scroll-jank) */}
      <section
        aria-label="Bộ sưu tập nổi bật"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        className="relative w-full overflow-hidden bg-[#121F32] text-white"
      >
        {/* Embla Fade Carousel Backdrop */}
        <div
          ref={emblaRef}
          className="absolute inset-0 overflow-hidden"
          aria-hidden="true"
        >
          <div className="flex h-full">
            {safeSlides.map((s, idx) => {
              const img = resolveMediaUrl(s.imageUrl) || "/images/hero-bedroom.jpg";
              return (
                <div
                  key={`bg-${idx}`}
                  className="relative min-w-0 flex-[0_0_100%] overflow-hidden"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img}
                    alt=""
                    className="h-full w-full object-cover object-[68%_center] sm:object-[62%_center]"
                  />
                </div>
              );
            })}
          </div>
          {/* Balanced Directional Scrim */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0E1A2B]/92 via-[#132238]/66 to-[#132238]/12 sm:via-[#132238]/55" />
        </div>

        {/* Aligned Content Grid (Fluid across all monitor aspect ratios) */}
        <div className="relative z-10 mx-auto flex min-h-[clamp(440px,56vh,680px)] max-w-[var(--container-max)] items-center px-4 py-12 sm:px-6 lg:px-10 2xl:px-14">
          <AnimatePresence mode="wait">
            <motion.div
              key={`copy-${slideIdx}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35 }}
              className="max-w-[580px] 2xl:max-w-[640px]"
            >
              {/* 1. Eyebrow: Gạch vàng vẽ ra trước -> chữ trượt từ dưới lên */}
              <div className="inline-flex items-center gap-2.5 text-[11.5px] font-semibold uppercase tracking-[0.22em] text-[#E6CA93]">
                <motion.span
                  aria-hidden="true"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.38, ease: SHOWROOM_EASE }}
                  className="h-px w-7 origin-left bg-[#E6CA93]"
                />
                <span className="overflow-hidden">
                  <motion.span
                    className="block"
                    initial={{ y: "115%", opacity: 0 }}
                    animate={{ y: "0%", opacity: 1 }}
                    transition={{
                      duration: 0.42,
                      delay: 0.28,
                      ease: SHOWROOM_EASE,
                    }}
                  >
                    {currentSlide.eyebrow || "Ánh Huy Sleep Studio"}
                  </motion.span>
                </span>
              </div>

              {/* 2. Headline: Hiệu ứng khối quét ngang lộ chữ */}
              <div className="mt-3.5">
                <h1 className="font-editorial text-3xl font-semibold leading-[1.2] tracking-[-0.025em] text-white sm:text-4xl lg:text-[44px]">
                  <span className="relative inline-block overflow-hidden">
                    <motion.span
                      className="block"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.01, delay: 0.72 }}
                    >
                      {currentSlide.title ||
                        "Chăn Ga Gối Nệm Êm Sâu Từng Giấc Ngủ"}
                    </motion.span>
                    <motion.span
                      aria-hidden="true"
                      initial={{ x: "-102%" }}
                      animate={{ x: ["-102%", "0%", "102%"] }}
                      transition={{
                        duration: 0.68,
                        delay: 0.42,
                        times: [0, 0.48, 1],
                        ease: [0.65, 0, 0.35, 1],
                      }}
                      className="pointer-events-none absolute inset-0 bg-[#C89B49]"
                    />
                  </span>
                </h1>
              </div>

              {/* 3. Subtitle: Hiệu ứng xếp hình — dòng trên xếp vào trước, dòng dưới xếp sau */}
              <p className="mt-4 max-w-[500px] space-y-1 text-sm leading-relaxed text-white/85 sm:text-[15px]">
                {splitBalancedLines(
                  currentSlide.subtitle ||
                    "Chất liệu Tencel mát mịn, Cotton thoáng khí bốn mùa và nệm nâng đỡ chuẩn cột sống. Đủ kích thước từ 1m2 đến 2m2."
                ).map((line, lineIdx) => (
                  <span key={lineIdx} className="block overflow-hidden">
                    <motion.span
                      className="block"
                      initial={{
                        y: lineIdx === 0 ? "-110%" : "110%",
                        x: lineIdx === 0 ? -18 : 18,
                        opacity: 0,
                      }}
                      animate={{ y: "0%", x: 0, opacity: 1 }}
                      transition={{
                        duration: 0.5,
                        delay: 0.92 + lineIdx * 0.16,
                        ease: SHOWROOM_EASE,
                      }}
                    >
                      {line}
                    </motion.span>
                  </span>
                ))}
              </p>

              {/* 4. 2 nút CTA: Hiện ra kiểu viên thuốc (pill morph pop) */}
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <motion.div
                  initial={{ opacity: 0, scaleX: 0.42, scaleY: 0.85 }}
                  animate={{ opacity: 1, scaleX: 1, scaleY: 1 }}
                  transition={{
                    type: "spring",
                    stiffness: 340,
                    damping: 24,
                    delay: 1.24,
                  }}
                  className="origin-left"
                >
                  <Link
                    href={safeHref(currentSlide.link || "/san-pham")}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-[#C89B49] px-6 text-sm font-semibold text-[#0D1726] shadow-sm transition hover:-translate-y-0.5 hover:bg-[#D7AE62] active:translate-y-0"
                  >
                    <span>Khám phá bộ sưu tập</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, scaleX: 0.42, scaleY: 0.85 }}
                  animate={{ opacity: 1, scaleX: 1, scaleY: 1 }}
                  transition={{
                    type: "spring",
                    stiffness: 340,
                    damping: 24,
                    delay: 1.35,
                  }}
                  className="origin-left"
                >
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new Event(OPEN_CHAT_EVENT))}
                    className="inline-flex h-11 items-center gap-2 rounded-full border border-white/30 bg-[#0D1726]/45 px-6 text-sm font-medium text-white transition hover:border-white/55 hover:bg-[#0D1726]/65"
                  >
                    <MessageCircle
                      className="h-4 w-4 text-[#E6CA93]"
                      aria-hidden="true"
                    />
                    <span>Tư vấn chọn size</span>
                  </button>
                </motion.div>
              </div>

              {/* 5. 3 cam kết dưới cùng: Hiệu ứng trồi lên từ dưới theo nhịp */}
              <div className="relative mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 pt-5 text-xs text-white/80">
                <motion.span
                  aria-hidden="true"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{
                    duration: 0.48,
                    delay: 1.4,
                    ease: SHOWROOM_EASE,
                  }}
                  className="absolute inset-x-0 top-0 h-px origin-left bg-white/15"
                />
                {[
                  "Đủ size 1m2 – 2m2",
                  "Giao lắp tận phòng",
                  "Bảo hành điện tử",
                ].map((item, idx) => (
                  <span key={item} className="overflow-hidden">
                    <motion.span
                      className="inline-flex items-center gap-1.5"
                      initial={{ y: "120%", opacity: 0 }}
                      animate={{ y: "0%", opacity: 1 }}
                      transition={{
                        duration: 0.44,
                        delay: 1.48 + idx * 0.1,
                        ease: SHOWROOM_EASE,
                      }}
                    >
                      <Check
                        className="h-3.5 w-3.5 text-[#E6CA93]"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </motion.span>
                  </span>
                ))}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Embla Slider Controls */}
        {safeSlides.length > 1 && (
          <div className="relative z-10 border-t border-white/10 bg-[#0D1726]/60">
            <div className="mx-auto flex max-w-[var(--container-max)] items-center justify-between px-4 py-2.5 sm:px-6 lg:px-8">
              <div className="flex items-center gap-2">
                {safeSlides.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Chuyển đến slide ${idx + 1}`}
                    onClick={() => emblaApi?.scrollTo(idx)}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      idx === slideIdx
                        ? "w-7 bg-[#E6CA93]"
                        : "w-2 bg-white/35 hover:bg-white/60"
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Slide trước"
                  onClick={() => emblaApi?.scrollPrev()}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/20 text-white/80 transition hover:bg-white/15 hover:text-white"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Slide tiếp theo"
                  onClick={() => emblaApi?.scrollNext()}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/20 text-white/80 transition hover:bg-white/15 hover:text-white"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 2. ANCHORED FULL-WIDTH 4-PILLAR TRUST STRIP (Domino Flip-in + Icon Spring Pop) */}
      <section className="border-b border-[var(--border-subtle)] bg-white">
        <div
          className="mx-auto grid max-w-[var(--container-max)] grid-cols-2 divide-y divide-[var(--border-subtle)] px-4 sm:px-6 lg:grid-cols-4 lg:divide-x lg:divide-y-0 lg:px-10 2xl:px-14"
          style={{ perspective: "900px" }}
        >
          {[
            {
              icon: Truck,
              title: "Giao & lắp tận phòng",
              desc: "Kiểm tra đúng mẫu mới nhận",
            },
            {
              icon: ShieldCheck,
              title: "Bảo hành điện tử",
              desc: "Tra cứu nhanh qua SĐT",
            },
            {
              icon: Layers,
              title: "Đủ kích thước giường",
              desc: "1m2 · 1m4 · 1m6 · 1m8 · 2m2",
            },
            {
              icon: Phone,
              title: "Tư vấn tận tâm 1:1",
              desc: "Chọn đúng độ êm cột sống",
            },
          ].map((p, idx) => (
            <motion.div
              key={p.title}
              initial={{ opacity: 0, rotateX: -38, y: 16 }}
              whileInView={{ opacity: 1, rotateX: 0, y: 0 }}
              viewport={{ once: true, amount: "some" }}
              transition={{
                duration: 0.5,
                delay: idx * 0.09,
                ease: SHOWROOM_EASE,
              }}
              whileHover={{ y: -2 }}
              className={`group flex origin-top items-center gap-3.5 py-4 ${
                idx > 0 ? "lg:pl-6" : ""
              } ${idx < 3 ? "lg:pr-6" : ""}`}
            >
              <motion.span
                initial={{ scale: 0.4, opacity: 0 }}
                whileInView={{ scale: 1, opacity: 1 }}
                viewport={{ once: true, amount: "some" }}
                transition={{
                  type: "spring",
                  stiffness: 380,
                  damping: 20,
                  delay: 0.14 + idx * 0.09,
                }}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-dawn-soft)] text-[var(--brand-gold-deep)] transition-colors duration-300 group-hover:bg-[var(--brand-primary)] group-hover:text-[#E6CA93]"
              >
                <p.icon className="h-4 w-4" aria-hidden="true" />
              </motion.span>
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-semibold text-[var(--brand-primary)] transition-colors group-hover:text-[var(--brand-gold-deep)]">
                  {p.title}
                </p>
                <p className="truncate text-xs text-[var(--text-secondary)]">
                  {p.desc}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* MAIN PAGE CONTENT CONTAINER (Fluid wide-screen scaling) */}
      <div className="mx-auto max-w-[var(--container-max)] px-4 sm:px-6 lg:px-10 2xl:px-14">
        {/* 3. VISUAL CATEGORY TILES (Curtain Wipe Image Reveal + Title Slide) */}
        <section className="mt-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--brand-gold-deep)]">
                <motion.span
                  aria-hidden="true"
                  initial={{ scaleX: 0 }}
                  whileInView={{ scaleX: 1 }}
                  viewport={{ once: true, amount: "some" }}
                  transition={{ duration: 0.36, ease: SHOWROOM_EASE }}
                  className="h-px w-5 origin-left bg-[var(--brand-gold)]"
                />
                <span className="overflow-hidden">
                  <motion.span
                    className="block"
                    initial={{ y: "110%" }}
                    whileInView={{ y: "0%" }}
                    viewport={{ once: true, amount: "some" }}
                    transition={{
                      duration: 0.42,
                      delay: 0.16,
                      ease: SHOWROOM_EASE,
                    }}
                  >
                    Danh mục chủ đạo
                  </motion.span>
                </span>
              </div>
              <div className="overflow-hidden">
                <motion.h2
                  initial={{ y: "100%", opacity: 0 }}
                  whileInView={{ y: "0%", opacity: 1 }}
                  viewport={{ once: true, amount: "some" }}
                  transition={{
                    duration: 0.48,
                    delay: 0.18,
                    ease: SHOWROOM_EASE,
                  }}
                  className="font-editorial mt-1 text-2xl font-semibold text-[var(--brand-primary)] sm:text-[28px]"
                >
                  Trọn bộ chăm sóc giấc ngủ
                </motion.h2>
              </div>
            </div>
            <Link
              href="/san-pham"
              className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[var(--brand-gold-deep)] transition hover:text-[var(--brand-primary)]"
            >
              <span>Xem toàn bộ danh mục</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
            {fallbackTiles.map((cat, idx) => {
              const tileImg =
                resolveMediaUrl(
                  cat.imageUrl ??
                    cat.products.find((p) => p.primaryImageUrl)
                      ?.primaryImageUrl ??
                    null
                ) ||
                FALLBACK_CATEGORY_IMAGES[cat.slug] ||
                "/images/cat-bedding.jpg";
              return (
                <motion.div
                  key={cat.slug}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: "some" }}
                  transition={{
                    duration: 0.5,
                    delay: idx * 0.1,
                    ease: SHOWROOM_EASE,
                  }}
                >
                  <Link
                    href={`/san-pham?category=${encodeURIComponent(cat.slug)}`}
                    className="edena-card group flex h-full flex-col overflow-hidden"
                  >
                    <motion.div
                      initial={{ clipPath: "inset(100% 0% 0% 0%)" }}
                      whileInView={{ clipPath: "inset(0% 0% 0% 0%)" }}
                      viewport={{ once: true, amount: "some" }}
                      transition={{
                        duration: 0.62,
                        delay: 0.08 + idx * 0.1,
                        ease: [0.65, 0, 0.35, 1],
                      }}
                      className="card-sheen relative aspect-[16/10] w-full overflow-hidden bg-[var(--bg-surface-muted)]"
                    >
                      {tileImg ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={tileImg}
                          alt={cat.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-106"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[var(--brand-primary)]/70">
                          <BedDouble className="h-8 w-8" aria-hidden="true" />
                        </div>
                      )}
                    </motion.div>
                    <motion.div
                      initial={{ opacity: 0, x: -16 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true, amount: "some" }}
                      transition={{
                        duration: 0.44,
                        delay: 0.28 + idx * 0.1,
                        ease: SHOWROOM_EASE,
                      }}
                      className="flex items-center justify-between gap-2 p-4"
                    >
                      <div className="min-w-0">
                        <h3 className="truncate text-[15px] font-semibold text-[var(--brand-primary)] transition-colors group-hover:text-[var(--brand-gold-deep)]">
                          {cat.name}
                        </h3>
                        <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                          {cat.children.length > 0
                            ? cat.children.map((x) => x.name).join(" · ")
                            : "Khám phá các mẫu mới nhất"}
                        </p>
                      </div>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-200 group-hover:translate-x-1 group-hover:text-[var(--brand-gold-deep)]"
                        aria-hidden="true"
                      />
                    </motion.div>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* 4. VOUCHER SHELF */}
        <VoucherShelf />

        {/* 5. TABBED FEATURED PRODUCTS (Gold Line Heading + layoutId Tab + Diagonal Wave Grid) */}
        <Reveal as="section" className="mt-14">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--brand-gold-deep)]">
                <motion.span
                  aria-hidden="true"
                  initial={{ scaleX: 0 }}
                  whileInView={{ scaleX: 1 }}
                  viewport={{ once: true, amount: "some" }}
                  transition={{ duration: 0.36, ease: SHOWROOM_EASE }}
                  className="h-px w-5 origin-left bg-[var(--brand-gold)]"
                />
                <span className="overflow-hidden">
                  <motion.span
                    className="block"
                    initial={{ y: "110%" }}
                    whileInView={{ y: "0%" }}
                    viewport={{ once: true, amount: "some" }}
                    transition={{
                      duration: 0.4,
                      delay: 0.16,
                      ease: SHOWROOM_EASE,
                    }}
                  >
                    Tuyển chọn nổi bật
                  </motion.span>
                </span>
              </div>
              <h2 className="font-editorial mt-1 text-2xl font-semibold text-[var(--brand-primary)] sm:text-[28px]">
                Sản phẩm được yêu thích
              </h2>
            </div>

            {tabs.length > 1 && (
              <div
                role="tablist"
                aria-label="Chọn nhóm sản phẩm"
                className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1"
              >
                {tabs.map((t) => {
                  const on = currentTab?.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      onClick={() => setActiveTab(t.id)}
                      className={`relative h-9 shrink-0 rounded-lg px-4 text-xs font-semibold transition-colors ${
                        on
                          ? "text-white"
                          : "border border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {on && (
                        <motion.span
                          layoutId="home-featured-tab-pill"
                          transition={{
                            type: "spring",
                            stiffness: 420,
                            damping: 32,
                          }}
                          className="absolute inset-0 rounded-lg bg-[var(--brand-primary)]"
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10">{t.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {!backendAvailable ? (
            <div className="mt-6 flex flex-col items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-white px-6 py-7 sm:flex-row sm:px-8">
              <div>
                <p className="text-sm font-semibold text-[var(--brand-primary)]">
                  Danh mục sản phẩm sẽ hiển thị tự động ngay khi kết nối máy chủ API.
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Bạn vẫn có thể xem trước khung bộ sưu tập, bộ lọc kích thước, giỏ hàng và tra cứu đơn.
                </p>
              </div>
              <Link href="/san-pham" className="btn-cta shrink-0">
                <span>Mở trang bộ sưu tập</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ) : currentTab && currentTab.items.length > 0 ? (
            <AnimatePresence mode="wait">
              <motion.div
                key={currentTab.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22 }}
                className="mt-6 grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-3 lg:grid-cols-4"
              >
                {currentTab.items.slice(0, 8).map((p, idx) => (
                  <motion.div
                    key={p.id}
                    initial={{ opacity: 0, y: 20, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{
                      duration: 0.42,
                      delay: idx * 0.055,
                      ease: SHOWROOM_EASE,
                    }}
                  >
                    <ProductCard product={p} />
                  </motion.div>
                ))}
              </motion.div>
            </AnimatePresence>
          ) : (
            <div className="mt-6 rounded-xl border border-[var(--border-subtle)] bg-white p-8 text-center text-sm text-[var(--text-secondary)]">
              Chưa có sản phẩm trong mục này. Quý khách có thể xem tất cả mẫu ở{" "}
              <Link
                href="/san-pham"
                className="font-semibold text-[var(--brand-primary)] underline"
              >
                trang Bộ sưu tập
              </Link>
              .
            </div>
          )}
        </Reveal>

        {/* 6. GSAP SCROLLTRIGGER MATTRESS & BEDDING 4-LAYER ANATOMY SHOWCASE */}
        <MattressAnatomyShowcase />

        {/* 7. INDIVIDUAL CATEGORY ROWS */}
        {categories
          .filter((c) => c.products.length > 0)
          .map((cat) => (
            <Reveal key={cat.slug} as="section" className="mt-14">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
                <div>
                  <h2 className="font-editorial text-xl font-semibold text-[var(--brand-primary)] sm:text-2xl">
                    {cat.name}
                  </h2>
                  {cat.children.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-3">
                      {cat.children.slice(0, 5).map((sub) => (
                        <Link
                          key={sub.slug}
                          href={`/san-pham?category=${encodeURIComponent(sub.slug)}`}
                          className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--brand-gold-deep)]"
                        >
                          {sub.name}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
                <Link
                  href={`/san-pham?category=${encodeURIComponent(cat.slug)}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[var(--brand-gold-deep)] hover:text-[var(--brand-primary)]"
                >
                  <span>Xem tất cả</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <StaggerGrid className="mt-5 grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
                {cat.products.slice(0, 4).map((p) => (
                  <StaggerItem key={p.id}>
                    <ProductCard product={p} />
                  </StaggerItem>
                ))}
              </StaggerGrid>
            </Reveal>
          ))}

        {/* 8. SHOP-THE-LOOK INTERACTIVE BEDROOM SHOWCASE (Zoom-out Image + Water-drop Hotspot Pop) */}
        {looks.length > 0 && (
          <Reveal as="section" className="mt-14">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--brand-gold-deep)]">
                  Phối cảnh phòng ngủ thực tế
                </p>
                <h2 className="font-editorial mt-1 text-2xl font-semibold text-[var(--brand-primary)] sm:text-[28px]">
                  Chạm vào điểm ghim để mua trọn bộ
                </h2>
              </div>
            </div>

            <div className="mt-5 grid gap-5 md:grid-cols-2">
              {looks.map((look, idx) => (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: "some" }}
                  transition={{
                    duration: 0.56,
                    delay: idx * 0.12,
                    ease: SHOWROOM_EASE,
                  }}
                  className="edena-card group relative overflow-hidden"
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--bg-page)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <motion.img
                      initial={{ scale: 1.09 }}
                      whileInView={{ scale: 1 }}
                      viewport={{ once: true, amount: "some" }}
                      transition={{ duration: 0.85, ease: SHOWROOM_EASE }}
                      src={look.imageUrl}
                      alt={look.title || `Phối cảnh ${idx + 1}`}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                    {look.items.map((pin, pIdx) => (
                      <motion.button
                        key={pIdx}
                        type="button"
                        initial={{ scale: 0, opacity: 0 }}
                        whileInView={{ scale: 1, opacity: 1 }}
                        viewport={{ once: true, amount: "some" }}
                        transition={{
                          type: "spring",
                          stiffness: 420,
                          damping: 18,
                          delay: 0.35 + pIdx * 0.12,
                        }}
                        onClick={() => setOpenLookIdx(idx)}
                        style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                        aria-label={`Xem món số ${pIdx + 1} trong phối cảnh`}
                        className="hotspot-ring absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--brand-primary)] text-xs font-bold text-white shadow-md transition hover:scale-110"
                      >
                        {pIdx + 1}
                      </motion.button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
                    <div>
                      <h3 className="font-semibold text-[var(--brand-primary)]">
                        {look.title || `Phối cảnh phòng ngủ #${idx + 1}`}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        {look.subtitle || `${look.items.length} sản phẩm phối đồng bộ`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOpenLookIdx(idx)}
                      className="btn-line min-h-[38px] shrink-0 px-3.5 text-xs"
                    >
                      Xem trọn bộ
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>

            {openLookIdx !== null && looks[openLookIdx] && (
              <LookDialog
                look={looks[openLookIdx]}
                index={openLookIdx}
                onClose={() => setOpenLookIdx(null)}
              />
            )}
          </Reveal>
        )}

        {/* 9. CUSTOMER REVIEWS (Fan-out Tilt -> Flat + Sequential Star Pop) */}
        {reviews.length > 0 && (
          <Reveal as="section" className="mt-14">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--brand-gold-deep)]">
              Khách hàng chia sẻ
            </p>
            <h2 className="font-editorial mt-1 text-2xl font-semibold text-[var(--brand-primary)] sm:text-[26px]">
              Trải nghiệm thực tế từ gia đình Việt
            </h2>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {reviews.slice(0, 6).map((r, i) => (
                <motion.article
                  key={i}
                  initial={{
                    opacity: 0,
                    y: 22,
                    rotate: i % 2 === 0 ? -2.2 : 2.2,
                  }}
                  whileInView={{ opacity: 1, y: 0, rotate: 0 }}
                  viewport={{ once: true, amount: "some" }}
                  transition={{
                    duration: 0.56,
                    delay: i * 0.08,
                    ease: SHOWROOM_EASE,
                  }}
                  className="h-full rounded-xl border border-[var(--border-subtle)] bg-white p-5 shadow-[var(--shadow-xs)] transition-shadow hover:shadow-[var(--shadow-card)]"
                >
                  <div className="flex items-center gap-1 text-[var(--brand-gold)]">
                    {Array.from({ length: r.rating ?? 5 }).map((_, s) => (
                      <motion.span
                        key={s}
                        initial={{ scale: 0, opacity: 0 }}
                        whileInView={{ scale: 1, opacity: 1 }}
                        viewport={{ once: true, amount: "some" }}
                        transition={{
                          type: "spring",
                          stiffness: 420,
                          damping: 20,
                          delay: 0.25 + i * 0.06 + s * 0.05,
                        }}
                      >
                        <Star className="h-4 w-4 fill-current" aria-hidden="true" />
                      </motion.span>
                    ))}
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-[var(--text-primary)]">
                    “{r.text}”
                  </p>
                  <div className="mt-4 flex items-center gap-2.5 border-t border-[var(--border-subtle)] pt-3">
                    {r.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={r.avatarUrl}
                        alt=""
                        className="h-9 w-9 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-dawn-soft)] text-xs font-semibold text-[var(--brand-primary)]">
                        {r.name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <div>
                      <p className="text-xs font-semibold text-[var(--brand-primary)]">
                        {r.name}
                      </p>
                      {r.place && (
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {r.place}
                        </p>
                      )}
                    </div>
                  </div>
                </motion.article>
              ))}
            </div>
          </Reveal>
        )}

        {/* 10. CONSULTATION CTA BANNER (Stage-Curtain Center Expand + Pill Pop) */}
        <section className="mt-14">
          <motion.div
            initial={{ opacity: 0, scaleX: 0.92, y: 18 }}
            whileInView={{ opacity: 1, scaleX: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.58, ease: SHOWROOM_EASE }}
            className="flex flex-col items-start justify-between gap-5 rounded-xl bg-[var(--bg-night)] px-6 py-7 text-white sm:flex-row sm:items-center sm:px-9 sm:py-8"
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E6CA93]">
                Chưa chắc giường nhà mình mặc vừa size nào?
              </p>
              <div className="overflow-hidden">
                <motion.h2
                  initial={{ y: "100%", opacity: 0 }}
                  whileInView={{ y: "0%", opacity: 1 }}
                  viewport={{ once: true, amount: "some" }}
                  transition={{
                    duration: 0.48,
                    delay: 0.18,
                    ease: SHOWROOM_EASE,
                  }}
                  className="font-editorial mt-1.5 text-xl font-semibold sm:text-2xl"
                >
                  Nhắn chiều rộng &amp; độ dày nệm — Ánh Huy chọn chuẩn giúp bạn
                </motion.h2>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <motion.button
                type="button"
                initial={{ opacity: 0, scale: 0.65 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true, amount: "some" }}
                transition={{
                  type: "spring",
                  stiffness: 340,
                  damping: 22,
                  delay: 0.28,
                }}
                onClick={() => window.dispatchEvent(new Event(OPEN_CHAT_EVENT))}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[#C89B49] px-6 text-sm font-semibold text-[#0D1726] transition hover:-translate-y-0.5 hover:bg-[#D7AE62]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>Chat trực tuyến</span>
              </motion.button>
              {digits && (
                <motion.a
                  href={`tel:${digits}`}
                  initial={{ opacity: 0, scale: 0.65 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true, amount: "some" }}
                  transition={{
                    type: "spring",
                    stiffness: 340,
                    damping: 22,
                    delay: 0.36,
                  }}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 text-sm font-medium text-white transition hover:bg-white/20"
                >
                  <Phone className="h-4 w-4 text-[#E6CA93]" aria-hidden="true" />
                  <span>Gọi {phone}</span>
                </motion.a>
              )}
            </div>
          </motion.div>
        </section>
      </div>
    </div>
  );
}
