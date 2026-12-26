"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { MotionConfig, motion, useScroll, useSpring } from "motion/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Toaster } from "sonner";

gsap.registerPlugin(ScrollTrigger);

function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="pointer-events-none fixed left-0 right-0 top-0 z-[60] h-[2.5px] origin-left bg-gradient-to-r from-[#B88A3C] via-[#DFC088] to-[#B88A3C]"
    />
  );
}

/**
 * Global Motion Provider (Zero scroll-hijacking: native 60-144Hz compositor scroll):
 * - MotionConfig reducedMotion="user"
 * - Top gold scroll-progress hairline
 * - GSAP ScrollTrigger refresh on route change
 * - Sonner toast notifications
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });
    return () => cancelAnimationFrame(id);
  }, [pathname]);

  return (
    <MotionConfig
      reducedMotion="never"
      transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
    >
      <ScrollProgressBar />
      {children}
      <Toaster
        position="bottom-left"
        richColors
        closeButton
        toastOptions={{
          style: {
            fontFamily: "var(--font-sans), system-ui, sans-serif",
            borderRadius: "10px",
            border: "1px solid var(--border-subtle)",
          },
        }}
      />
    </MotionConfig>
  );
}
