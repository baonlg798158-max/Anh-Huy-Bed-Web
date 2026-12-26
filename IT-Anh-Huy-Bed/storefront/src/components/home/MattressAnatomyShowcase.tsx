"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, Layers, Sparkles } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { SHOWROOM_EASE } from "@/components/ui/MotionPrimitives";

gsap.registerPlugin(ScrollTrigger, useGSAP);

interface SleepLayer {
  id: string;
  step: string;
  name: string;
  tag: string;
  desc: string;
  href: string;
  surface: string;
  edge: string;
  accent: string;
  spreadY: number;
}

const LAYERS: SleepLayer[] = [
  {
    id: "tencel",
    step: "01",
    name: "Lớp vỏ Tencel 60s sinh học",
    tag: "Chạm mát tức thì",
    desc: "Dệt từ sợi gỗ khuynh diệp tự nhiên, điều hòa nhiệt độ bề mặt, thấm hút ẩm nhanh và dịu nhẹ với làn da nhạy cảm.",
    href: "/san-pham?q=Tencel",
    surface: "linear-gradient(135deg, #FAF8F4 0%, #EFE8DC 100%)",
    edge: "#D8CEBC",
    accent: "#B88A3C",
    spreadY: -54,
  },
  {
    id: "quilting",
    step: "02",
    name: "Lớp chần bông Microfiber thoáng khí",
    tag: "Kháng khuẩn 4 mùa",
    desc: "Sợi bông siêu mịn đàn hồi nhẹ, giữ form phẳng phiu, tạo độ êm bồng bềnh chuẩn khách sạn 5 sao.",
    href: "/san-pham?q=Topper",
    surface: "linear-gradient(135deg, #F5EFE4 0%, #E7DCC8 100%)",
    edge: "#C9B99D",
    accent: "#9A7029",
    spreadY: -18,
  },
  {
    id: "foam",
    step: "03",
    name: "Lớp Memory Foam phân tán áp lực",
    tag: "Ôm trọn cột sống",
    desc: "Tự thích ứng theo đường cong vai – lưng – hông, giảm điểm tì nén giúp cơ thể thả lỏng sâu suốt đêm.",
    href: "/san-pham?q=Nệm",
    surface: "linear-gradient(135deg, #243A59 0%, #162438 100%)",
    edge: "#0E1A2B",
    accent: "#DFC088",
    spreadY: 18,
  },
  {
    id: "spring",
    step: "04",
    name: "Hệ lõi lò xo túi độc lập",
    tag: "Cách ly chuyển động",
    desc: "Hàng trăm cuộn lò xo thép bọc túi vải riêng biệt, triệt tiêu rung động khi người nằm cạnh xoay mình.",
    href: "/san-pham?category=nem",
    surface: "linear-gradient(135deg, #162438 0%, #0D1726 100%)",
    edge: "#08101C",
    accent: "#C89B49",
    spreadY: 54,
  },
];

/**
 * Showroom-grade GSAP ScrollTrigger interactive mattress/bedding exploded-layer showcase.
 * Cuộn tới đâu 4 lớp cấu tạo nệm & vỏ Tencel tự tách tầng mượt mà theo tiến trình cuộn.
 */
export function MattressAnatomyShowcase() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);

  useGSAP(
    () => {
      const layerEls = gsap.utils.toArray<HTMLElement>(".sleep-layer-slab");
      if (!layerEls.length) return;

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: sectionRef.current,
          start: "top 75%",
          end: "bottom 55%",
          scrub: 0.75,
        },
      });

      layerEls.forEach((el, idx) => {
        const targetY = LAYERS[idx]?.spreadY ?? 0;
        tl.fromTo(
          el,
          { y: idx * 6 - 9, scale: 0.96 },
          { y: targetY, scale: 1, ease: "none" },
          0
        );
      });
    },
    { scope: sectionRef }
  );

  const activeLayer = LAYERS[activeIdx] ?? LAYERS[0];

  return (
    <section
      ref={sectionRef}
      aria-label="Cấu tạo đa tầng giấc ngủ chuẩn Ánh Huy"
      className="mt-14 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-white shadow-[var(--shadow-xs)]"
    >
      <div className="grid items-center gap-8 p-6 sm:p-9 lg:grid-cols-12 lg:gap-10">
        {/* Left: Exploded 3D Isometric Layers driven by GSAP ScrollTrigger */}
        <div className="lg:col-span-6">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--brand-gold-deep)]">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cấu trúc giấc ngủ 4 tầng</span>
          </div>
          <h2 className="font-editorial mt-1.5 text-2xl font-semibold text-[var(--brand-primary)] sm:text-[28px]">
            Tách lớp chuẩn mực êm sâu khi bạn cuộn trang
          </h2>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Cuộn nhẹ để xem từng lớp vật liệu nâng đỡ tách ra, hoặc chạm trực tiếp vào từng tầng để xem công dụng.
          </p>

          {/* 3D Isometric Stack Stage */}
          <div className="relative mt-6 flex h-[300px] items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-gradient-to-b from-[#FAF8F4] to-[#F1EAE0] sm:h-[340px]">
            <div className="relative flex h-44 w-64 items-center justify-center sm:w-72">
              {LAYERS.map((layer, idx) => {
                const isActive = idx === activeIdx;
                const isDark = idx >= 2;
                return (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    onMouseEnter={() => setActiveIdx(idx)}
                    style={{
                      zIndex: LAYERS.length - idx,
                    }}
                    aria-pressed={isActive}
                    className="sleep-layer-slab group absolute inset-x-0 mx-auto w-[235px] cursor-pointer text-left focus-visible:outline-none sm:w-[270px]"
                  >
                    <div
                      style={{
                        background: layer.surface,
                        borderBottomColor: layer.edge,
                        transform: "perspective(900px) rotateX(54deg) rotateZ(-26deg)",
                      }}
                      className={`relative h-[132px] w-full rounded-xl border-b-[10px] transition-all duration-300 ${
                        isActive
                          ? "ring-2 ring-[#C89B49] shadow-[0_22px_36px_-14px_rgba(13,23,38,0.34)]"
                          : "border border-black/10 opacity-92 shadow-[0_14px_24px_-12px_rgba(13,23,38,0.22)] hover:opacity-100"
                      }`}
                    >
                      <div className="flex h-full flex-col justify-between p-4">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-[0.2em] ${
                            isDark ? "text-[#E6CA93]" : "text-[#9A7029]"
                          }`}
                        >
                          Tầng {layer.step}
                        </span>
                        <span
                          className={`text-xs font-semibold leading-tight ${
                            isDark ? "text-white" : "text-[#162438]"
                          }`}
                        >
                          {layer.name}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Interactive Layer Details List (Alternating Left/Right Interlocking Slide) */}
        <div className="space-y-2.5 lg:col-span-6">
          {LAYERS.map((layer, idx) => {
            const isActive = idx === activeIdx;
            return (
              <motion.button
                key={layer.id}
                type="button"
                initial={{ opacity: 0, x: idx % 2 === 0 ? 32 : -24 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: "some" }}
                transition={{
                  duration: 0.48,
                  delay: idx * 0.09,
                  ease: SHOWROOM_EASE,
                }}
                onClick={() => setActiveIdx(idx)}
                onMouseEnter={() => setActiveIdx(idx)}
                className={`w-full rounded-xl border p-4 text-left transition-colors duration-200 ${
                  isActive
                    ? "border-[var(--brand-primary)] bg-[var(--bg-page)] shadow-xs"
                    : "border-[var(--border-subtle)] bg-white hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold transition-colors ${
                        isActive
                          ? "bg-[var(--brand-primary)] text-[#E6CA93]"
                          : "bg-[var(--bg-dawn-soft)] text-[var(--brand-gold-deep)]"
                      }`}
                    >
                      {layer.step}
                    </span>
                    <h3 className="text-sm font-semibold text-[var(--brand-primary)] sm:text-[15px]">
                      {layer.name}
                    </h3>
                  </div>
                  <span className="hidden shrink-0 rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-[var(--brand-gold-deep)] border border-[var(--border-subtle)] sm:inline-block">
                    {layer.tag}
                  </span>
                </div>
                <p className="mt-2 pl-10 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-[13px]">
                  {layer.desc}
                </p>
              </motion.button>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--brand-gold-deep)]" aria-hidden="true" />
              <span>Đang xem: {activeLayer.name}</span>
            </span>
            <Link
              href={activeLayer.href}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-primary)] hover:text-[var(--brand-gold-deep)]"
            >
              <span>Xem các mẫu thuộc dòng này</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
