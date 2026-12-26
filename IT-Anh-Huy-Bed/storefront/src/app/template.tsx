"use client";

import { motion } from "motion/react";
import { SHOWROOM_EASE } from "@/components/ui/MotionPrimitives";

/**
 * Hiệu ứng chuyển trang mượt chuẩn GPU (chỉ dùng opacity + transform, tuyệt đối không dùng filter blur
 * để tránh rasterize toàn màn hình và giữ nguyên position: sticky mượt 60-144 FPS).
 */
export default function RouteTransitionTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      {/* Subtle luxury gold transition sweep */}
      <motion.div
        aria-hidden="true"
        initial={{ scaleX: 0, opacity: 0.9 }}
        animate={{ scaleX: [0, 1, 1], opacity: [0.95, 0.95, 0] }}
        transition={{ duration: 0.55, times: [0, 0.58, 1], ease: SHOWROOM_EASE }}
        className="pointer-events-none fixed left-0 right-0 top-0 z-[65] h-[3px] origin-left bg-gradient-to-r from-[#B88A3C] via-[#F2DCA8] to-[#B88A3C]"
      />

      {/* Pure GPU compositor page reveal (no filter blur!) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, ease: SHOWROOM_EASE }}
      >
        {children}
      </motion.div>
    </div>
  );
}
