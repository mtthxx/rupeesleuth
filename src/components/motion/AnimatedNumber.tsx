"use client";

import React, { useEffect } from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import { formatINR } from "@/lib/categories";
import { formatCompactINR } from "../types";

interface AnimatedNumberProps {
  value: number;
  format?: (val: number) => string;
  className?: string;
  "data-testid"?: string;
}

/**
 * Spring-driven numeric counter that smoothly animates value transitions
 * at 60fps via Framer Motion MotionValues with zero React re-renders per frame.
 * Automatically snaps immediately when prefers-reduced-motion is enabled.
 */
export function AnimatedNumber({
  value,
  format = (n) => String(Math.round(n)),
  className = "",
  "data-testid": testId,
}: AnimatedNumberProps) {
  const prefersReducedMotion = useReducedMotion();
  const motionValue = useMotionValue(value);
  const springValue = useSpring(motionValue, {
    stiffness: 280,
    damping: 30,
    mass: 0.55,
    restDelta: 0.5,
  });

  const display = useTransform(springValue, (latest) => format(latest));

  useEffect(() => {
    if (prefersReducedMotion) {
      motionValue.jump(value);
      springValue.jump(value);
    } else {
      motionValue.set(value);
    }
  }, [value, prefersReducedMotion, motionValue, springValue]);

  if (prefersReducedMotion) {
    return (
      <span data-testid={testId} className={`tabular-nums ${className}`}>
        {format(value)}
      </span>
    );
  }

  return (
    <motion.span data-testid={testId} className={`tabular-nums ${className}`}>
      {display}
    </motion.span>
  );
}

export function AnimatedINR({
  paise,
  className = "",
  "data-testid": testId,
}: {
  paise: number;
  className?: string;
  "data-testid"?: string;
}) {
  return (
    <AnimatedNumber
      value={paise}
      format={(n) => formatINR(Math.round(n))}
      className={className}
      data-testid={testId}
    />
  );
}

export function AnimatedCompactINR({
  paise,
  className = "",
}: {
  paise: number;
  className?: string;
}) {
  return (
    <AnimatedNumber
      value={paise}
      format={(n) => formatCompactINR(Math.round(n))}
      className={className}
    />
  );
}
