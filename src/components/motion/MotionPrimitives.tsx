"use client";

import React from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";

export const MOTION_EASE = [0.22, 1, 0.36, 1] as const;

export const PILL_SPRING = {
  type: "spring" as const,
  stiffness: 480,
  damping: 36,
  mass: 0.7,
};

export const staggerContainerVariants: Variants = {
  hidden: { opacity: 1 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
      delayChildren: 0.015,
    },
  },
};

export const staggerItemVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.24,
      ease: MOTION_EASE,
    },
  },
};

export function StaggerContainer({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  return (
    <motion.div
      variants={staggerContainerVariants}
      initial={prefersReducedMotion ? false : "hidden"}
      animate="visible"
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

interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  id?: string;
  "data-testid"?: string;
  as?: "div" | "section";
  onClick?: () => void;
}

/**
 * Flat, institutional matte card surface with 1px hairline border
 * and subtle hover border transition (#27272A -> #3F3F46 in dark mode).
 */
export function SpotlightCard({
  children,
  className = "",
  id,
  "data-testid": testId,
  as = "div",
  onClick,
}: SpotlightCardProps) {
  const baseClasses =
    "rounded-xl border border-[#E4E4E7] bg-white transition-colors duration-150 hover:border-[#D4D4D8] dark:border-[#27272A] dark:bg-[#111113] dark:hover:border-[#3F3F46]";

  if (as === "section") {
    return (
      <section
        id={id}
        data-testid={testId}
        onClick={onClick}
        className={`${baseClasses} ${className}`}
      >
        {children}
      </section>
    );
  }

  return (
    <div
      id={id}
      data-testid={testId}
      onClick={onClick}
      className={`${baseClasses} ${className}`}
    >
      {children}
    </div>
  );
}

export const SurfaceCard = SpotlightCard;
