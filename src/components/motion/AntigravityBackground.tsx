"use client";

import React, { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { useTheme } from "../ThemeProvider";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  opacity: number;
}

/**
 * Ultra-subtle monochrome particle canvas.
 * Purely neutral #3F3F46 (dark) / #A1A1AA (light) micro-dots at max 0.15 opacity
 * with zero connecting lines, zero colored dots, and zero blur/glow.
 */
export function AntigravityBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { theme } = useTheme();
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const particleColor = theme === "dark" ? "#3F3F46" : "#A1A1AA";
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const count = 32;
    const particles: Particle[] = Array.from({ length: count }, (_, i) => {
      // Deterministic pseudo-random distribution to keep visual texture balanced
      const seedA = ((i * 73 + 19) % 100) / 100;
      const seedB = ((i * 41 + 53) % 100) / 100;
      const seedC = ((i * 29 + 11) % 100) / 100;
      return {
        x: seedA * width,
        y: seedB * height,
        vx: (seedC - 0.5) * 0.08,
        vy: -0.08 - seedC * 0.12,
        radius: 1.0 + (i % 3) * 0.2,
        opacity: 0.06 + seedC * 0.09, // strictly <= 0.15
      };
    });

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = particleColor;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        ctx.globalAlpha = p.opacity;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    if (prefersReducedMotion) {
      drawFrame();
      window.addEventListener("resize", resize);
      return () => window.removeEventListener("resize", resize);
    }

    let animationFrameId = 0;
    const tick = () => {
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;

        if (p.y < -4) p.y = height + 4;
        if (p.x < -4) p.x = width + 4;
        if (p.x > width + 4) p.x = -4;
      }
      drawFrame();
      animationFrameId = window.requestAnimationFrame(tick);
    };

    animationFrameId = window.requestAnimationFrame(tick);
    window.addEventListener("resize", resize);

    return () => {
      window.cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", resize);
    };
  }, [theme, prefersReducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="antigravity-background"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
