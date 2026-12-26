"use client";

import { motion, type Variants } from "motion/react";

export const SHOWROOM_EASE = [0.22, 1, 0.36, 1] as const;

interface RevealProps {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
  y?: number;
  as?: "div" | "section" | "article" | "li";
}

const MOTION_TAGS = {
  div: motion.div,
  section: motion.section,
  article: motion.article,
  li: motion.li,
} as const;

/**
 * GPU Scroll-reveal powered by Motion (runs once on viewport enter, honors reduced-motion).
 */
export function Reveal({
  children,
  className = "",
  delayMs = 0,
  y = 22,
  as = "div",
}: RevealProps) {
  const Tag = MOTION_TAGS[as];
  return (
    <Tag
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: "some", margin: "0px 0px -48px 0px" }}
      transition={{
        duration: 0.56,
        delay: delayMs / 1000,
        ease: SHOWROOM_EASE,
      }}
      className={className}
    >
      {children}
    </Tag>
  );
}

const staggerContainerVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.065,
      delayChildren: 0.04,
    },
  },
};

const staggerItemVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.48, ease: SHOWROOM_EASE },
  },
};

export function StaggerGrid({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={staggerContainerVariants}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: "some", margin: "0px 0px -40px 0px" }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div variants={staggerItemVariants} className={className}>
      {children}
    </motion.div>
  );
}

export function BlurText({
  text,
  className = "",
  as = "h1",
  delay = 0.05,
}: {
  text: string;
  className?: string;
  as?: "h1" | "h2" | "p" | "span";
  delay?: number;
}) {
  const Tag =
    as === "h1"
      ? motion.h1
      : as === "h2"
        ? motion.h2
        : as === "p"
          ? motion.p
          : motion.span;

  return (
    <Tag
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.48, delay, ease: SHOWROOM_EASE }}
      className={className}
    >
      {text}
    </Tag>
  );
}

export const QUICK_VIEW_EVENT = "anhhuy:quick-view";

export function openQuickView(slug: string): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<string>(QUICK_VIEW_EVENT, { detail: slug })
    );
  }
}
