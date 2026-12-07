"use client";

import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Flame,
  Pencil,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import type { MonthlyForecastReport } from "@/lib/analytics/forecast";
import { formatINR } from "@/lib/categories";
import { AnimatedINR, AnimatedNumber } from "../motion/AnimatedNumber";
import {
  MOTION_EASE,
  PILL_SPRING,
  SpotlightCard,
} from "../motion/MotionPrimitives";
import { useTheme } from "../ThemeProvider";
import { formatCompactINR } from "../types";

interface MonthlyForecastCardProps {
  forecast: MonthlyForecastReport;
  availableMonths: string[];
  selectedMonth: string;
  onSelectMonth: (month: string) => void;
  onUpdateBudget: (monthlyBudgetRupees: number) => Promise<void>;
}

function BurnRateGauge({
  actualPct,
  expectedPct,
  bestCasePct,
  status,
  safeDailyAllowancePaise,
  daysRemaining,
}: {
  actualPct: number;
  expectedPct: number;
  bestCasePct: number;
  status: MonthlyForecastReport["burnRateStatus"];
  safeDailyAllowancePaise: number;
  daysRemaining: number;
}) {
  const prefersReducedMotion = useReducedMotion();
  const { theme } = useTheme();
  const isDark = theme === "dark";

  // Semi-circle gauge scaled 0%..130% of budget (100% budget mark sits at ~77% of the arc)
  const maxScale = 130;
  const cx = 120;
  const cy = 112;
  const radius = 84;

  const clampPct = (p: number) => Math.max(0, Math.min(maxScale, p));
  const expectedFrac = clampPct(expectedPct) / maxScale;
  const actualFrac = clampPct(actualPct) / maxScale;
  const budgetAngle = Math.PI - (100 / maxScale) * Math.PI;
  const bx1 = cx + (radius - 13) * Math.cos(budgetAngle);
  const by1 = cy - (radius - 13) * Math.sin(budgetAngle);
  const bx2 = cx + (radius + 11) * Math.cos(budgetAngle);
  const by2 = cy - (radius + 11) * Math.sin(budgetAngle);

  const needleAngle = Math.PI - expectedFrac * Math.PI;
  const nx = cx + (radius - 4) * Math.cos(needleAngle);
  const ny = cy - (radius - 4) * Math.sin(needleAngle);

  const trackColor = isDark ? "#27272A" : "#E4E4E7";
  const actualColor = isDark ? "#FAFAFA" : "#09090B";
  const accentColor = isDark ? "#60A5FA" : "#2563EB";
  const tickColor = "#71717A";

  const statusDotClass =
    status === "on_track"
      ? "bg-[#059669] dark:bg-[#34D399]"
      : status === "caution"
        ? "bg-[#D97706] dark:bg-[#FBBF24]"
        : "bg-[#DC2626] dark:bg-[#F87171]";

  const statusTextClass =
    status === "on_track"
      ? "text-[#059669] dark:text-[#34D399]"
      : status === "caution"
        ? "text-[#D97706] dark:text-[#FBBF24]"
        : "text-[#DC2626] dark:text-[#F87171]";

  const arcPath = `M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`;

  return (
    <div className="flex flex-col items-center justify-between rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-5 dark:border-[#27272A] dark:bg-[#18181B]">
      <div className="flex w-full items-center justify-between">
        <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
          <Flame className="h-3.5 w-3.5" />
          Burn-Rate Gauge
        </span>
        <span className="font-mono text-[11px] text-[#71717A]">
          100% = Budget
        </span>
      </div>

      <div className="relative mt-2 w-full max-w-[240px]">
        <svg viewBox="0 0 240 132" className="w-full overflow-visible">
          {/* Track */}
          <path
            d={arcPath}
            fill="none"
            stroke={trackColor}
            strokeWidth="16"
            strokeLinecap="round"
          />

          {/* Projected EOM arc (single slate-blue accent at low opacity) */}
          <motion.path
            d={arcPath}
            fill="none"
            stroke={accentColor}
            strokeOpacity="0.32"
            strokeWidth="16"
            strokeLinecap="round"
            initial={prefersReducedMotion ? false : { pathLength: 0 }}
            animate={{ pathLength: expectedFrac }}
            transition={{ duration: 0.3, ease: MOTION_EASE }}
          />

          {/* Actual spend arc (high-contrast monochrome) */}
          <motion.path
            d={arcPath}
            fill="none"
            stroke={actualColor}
            strokeWidth="16"
            strokeLinecap="round"
            initial={prefersReducedMotion ? false : { pathLength: 0 }}
            animate={{ pathLength: actualFrac }}
            transition={{ duration: 0.28, ease: MOTION_EASE }}
          />

          {/* 100% Budget Tick */}
          <line
            x1={bx1}
            y1={by1}
            x2={bx2}
            y2={by2}
            stroke={tickColor}
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {/* Expected EOM Marker Dot */}
          <motion.circle
            r="6"
            fill={accentColor}
            stroke={isDark ? "#18181B" : "#FAFAFA"}
            strokeWidth="2.5"
            initial={false}
            animate={{ cx: nx, cy: ny }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
          />
        </svg>

        {/* Center Readout overlaid as HTML for spring AnimatedNumber */}
        <div className="pointer-events-none absolute inset-x-0 bottom-[16px] flex flex-col items-center text-center">
          <AnimatedNumber
            value={expectedPct}
            format={(n) => `${Math.round(n)}%`}
            className="text-2xl font-semibold leading-none text-[#09090B] tabular-nums dark:text-[#FAFAFA]"
          />
          <span className="mt-1.5 inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-[#71717A]">
            <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass}`} />
            projected of budget
          </span>
        </div>
      </div>

      <div className="mt-2 grid w-full grid-cols-2 gap-2 text-center text-[11px]">
        <div className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-2 dark:border-[#27272A] dark:bg-[#111113]">
          <div className="text-[10px] font-medium uppercase tracking-wider text-[#71717A]">
            Spent So Far
          </div>
          <div className="mt-0.5 font-semibold text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
            <AnimatedNumber
              value={actualPct}
              format={(n) => `${(Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, "")}%`}
            />
          </div>
        </div>
        <div className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-2 dark:border-[#27272A] dark:bg-[#111113]">
          <div className="text-[10px] font-medium uppercase tracking-wider text-[#71717A]">
            Best-Case
          </div>
          <div className={`mt-0.5 font-semibold tabular-nums ${statusTextClass}`}>
            <AnimatedNumber
              value={bestCasePct}
              format={(n) => `${(Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, "")}%`}
            />
          </div>
        </div>
      </div>

      <div className="mt-2.5 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-center text-[11px] dark:border-[#27272A] dark:bg-[#111113]">
        {daysRemaining > 0 ? (
          safeDailyAllowancePaise > 0 ? (
            <span className="text-[#52525B] dark:text-[#A1A1AA]">
              Safe variable allowance:{" "}
              <strong className="font-semibold text-[#059669] tabular-nums dark:text-[#34D399]">
                <AnimatedINR paise={safeDailyAllowancePaise} />
                /day
              </strong>{" "}
              for {daysRemaining}d left
            </span>
          ) : (
            <span className="font-medium text-[#DC2626] dark:text-[#F87171]">
              Fixed bills + spend already exceed target budget
            </span>
          )
        ) : (
          <span className="text-[#71717A]">Month completed · final burn rate</span>
        )}
      </div>
    </div>
  );
}

export function MonthlyForecastCard({
  forecast,
  availableMonths,
  selectedMonth,
  onSelectMonth,
  onUpdateBudget,
}: MonthlyForecastCardProps) {
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(
    String(Math.round(forecast.monthlyBudgetPaise / 100))
  );
  const [savingBudget, setSavingBudget] = useState(false);
  const [showFixedList, setShowFixedList] = useState(false);

  const deltaVsPrevPct =
    forecast.prevMonthTotalPaise > 0
      ? Math.round(
          ((forecast.expectedEndOfMonthPaise - forecast.prevMonthTotalPaise) /
            forecast.prevMonthTotalPaise) *
            1000
        ) / 10
      : null;

  const statusMeta =
    forecast.burnRateStatus === "on_track"
      ? {
          label: "On Track",
          dotCls: "bg-[#059669] dark:bg-[#34D399]",
          textCls: "text-[#059669] dark:text-[#34D399]",
        }
      : forecast.burnRateStatus === "caution"
        ? {
            label: "Near Budget Ceiling",
            dotCls: "bg-[#D97706] dark:bg-[#FBBF24]",
            textCls: "text-[#D97706] dark:text-[#FBBF24]",
          }
        : {
            label: "Trending Over Budget",
            dotCls: "bg-[#DC2626] dark:bg-[#F87171]",
            textCls: "text-[#DC2626] dark:text-[#F87171]",
          };

  const paidFixed = forecast.fixedItems.filter((i) => i.status === "paid");
  const upcomingFixed = forecast.fixedItems.filter((i) => i.status === "upcoming");

  // Confidence range visual positioning
  const rangeMin =
    Math.min(forecast.bestCaseEndOfMonthPaise, forecast.monthlyBudgetPaise) * 0.92;
  const rangeMax =
    Math.max(forecast.upperBoundEndOfMonthPaise, forecast.monthlyBudgetPaise) *
    1.04;
  const span = Math.max(rangeMax - rangeMin, 1);
  const posPct = (val: number) =>
    Math.max(0, Math.min(100, ((val - rangeMin) / span) * 100));

  async function saveBudget(e: React.FormEvent) {
    e.preventDefault();
    const num = Number(budgetDraft);
    if (!Number.isFinite(num) || num < 1000) return;
    setSavingBudget(true);
    try {
      await onUpdateBudget(num);
      setEditingBudget(false);
    } finally {
      setSavingBudget(false);
    }
  }

  return (
    <SpotlightCard as="section" className="p-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E7] pb-4 dark:border-[#27272A]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
              Trend-Based Monthly Forecast
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2.5 py-0.5 text-[11px] font-medium dark:border-[#27272A] dark:bg-[#18181B] ${statusMeta.textCls}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotCls}`} />
              {statusMeta.label}
            </span>
            <span className="rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
              {Math.round(forecast.confidenceScore * 100)}% model confidence
            </span>
            {(forecast.excludedCount > 0 || forecast.splitCount > 0) && (
              <span
                data-testid="forecast-split-exclude-badge"
                className="rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]"
              >
                Forecast adjusted:
                {forecast.excludedCount > 0
                  ? ` ${forecast.excludedCount} excluded (-${formatINR(forecast.excludedTotalPaise)})`
                  : ""}
                {forecast.excludedCount > 0 && forecast.splitCount > 0 ? " ·" : ""}
                {forecast.splitCount > 0
                  ? ` ${forecast.splitCount} split 50% (-${formatINR(forecast.splitAdjustmentPaise)})`
                  : ""}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-xs text-[#71717A]">
            Separates detected recurring fixed bills from variable daily spend, then projects{" "}
            {forecast.daysRemaining} remaining days using a{" "}
            <strong className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
              14-day weighted moving average
            </strong>{" "}
            ({forecast.last14WeightSharePct}% weight on last 14 days).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Segmented Month Pill Bar with shared-element layoutId */}
          {availableMonths.length > 0 && (
            <div
              role="group"
              aria-label="Select forecast month"
              className="inline-flex rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] p-0.5 text-xs dark:border-[#27272A] dark:bg-[#09090B]"
            >
              {availableMonths.slice(0, 4).map((m) => {
                const active = selectedMonth === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onSelectMonth(m)}
                    className={`relative rounded-md px-2.5 py-1 font-medium tabular-nums transition-colors ${
                      active
                        ? "text-[#09090B] dark:text-[#FAFAFA]"
                        : "text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="forecast-month-pill"
                        transition={PILL_SPRING}
                        className="absolute inset-0 rounded-md border border-[#E4E4E7] bg-white dark:border-[#27272A] dark:bg-[#18181B]"
                      />
                    )}
                    <span className="relative z-10">{m}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Editable Target Budget */}
          {editingBudget ? (
            <form onSubmit={saveBudget} className="flex items-center gap-1.5">
              <div className="relative">
                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-[#71717A]">
                  ₹
                </span>
                <input
                  type="number"
                  min={1000}
                  step={500}
                  value={budgetDraft}
                  onChange={(e) => setBudgetDraft(e.target.value)}
                  className="w-28 rounded-lg border border-[#D4D4D8] bg-white py-1 pl-6 pr-2 text-xs font-semibold text-[#09090B] tabular-nums focus:border-[#3F3F46] focus:outline-none dark:border-[#3F3F46] dark:bg-[#09090B] dark:text-[#FAFAFA]"
                />
              </div>
              <button
                type="submit"
                disabled={savingBudget}
                className="rounded-lg bg-[#2563EB] p-1.5 text-white hover:bg-[#1D4ED8] dark:bg-[#60A5FA] dark:text-[#09090B] dark:hover:bg-[#93C5FD]"
                title="Save budget"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setEditingBudget(false)}
                className="rounded-lg border border-[#E4E4E7] p-1.5 text-[#71717A] hover:bg-[#F4F4F5] dark:border-[#27272A] dark:hover:bg-[#18181B]"
                title="Cancel"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setBudgetDraft(String(Math.round(forecast.monthlyBudgetPaise / 100)));
                setEditingBudget(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#52525B] transition-colors hover:border-[#D4D4D8] hover:text-[#09090B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:border-[#3F3F46] dark:hover:text-[#FAFAFA]"
            >
              <span>Target Budget:</span>
              <strong className="font-semibold text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                <AnimatedINR paise={forecast.monthlyBudgetPaise} />
              </strong>
              <Pencil className="h-3 w-3 opacity-70" />
            </button>
          )}
        </div>
      </div>

      {/* Main Forecast Grid */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 8 cols: Headline + Confidence Spectrum + Decomposition */}
        <div className="flex flex-col justify-between space-y-5 lg:col-span-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 dark:border-[#27272A] dark:bg-[#18181B]">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                Expected {forecast.targetMonthLabel} Total
              </div>
              <div
                data-testid="forecast-expected-total"
                className="mt-2 text-3xl font-semibold tracking-tight text-[#09090B] tabular-nums dark:text-[#FAFAFA]"
              >
                <AnimatedINR paise={forecast.expectedEndOfMonthPaise} />
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                {deltaVsPrevPct !== null ? (
                  <span
                    className={`inline-flex items-center gap-1 font-medium tabular-nums ${
                      deltaVsPrevPct <= 0
                        ? "text-[#059669] dark:text-[#34D399]"
                        : "text-[#DC2626] dark:text-[#F87171]"
                    }`}
                  >
                    {deltaVsPrevPct <= 0 ? (
                      <TrendingDown className="h-3.5 w-3.5" />
                    ) : (
                      <TrendingUp className="h-3.5 w-3.5" />
                    )}
                    {deltaVsPrevPct > 0 ? "+" : ""}
                    {deltaVsPrevPct}% vs {forecast.previousMonthLabel}
                  </span>
                ) : (
                  <span className="text-[#71717A]">As of {forecast.asOfDate}</span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 dark:border-[#27272A] dark:bg-[#18181B]">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                Best-Case EOM Total
              </div>
              <div className="mt-2 text-2xl font-semibold tracking-tight text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                <AnimatedINR paise={forecast.bestCaseEndOfMonthPaise} />
              </div>
              <div className="mt-1.5 text-xs text-[#71717A] tabular-nums">
                Saves{" "}
                <strong className="font-medium text-[#059669] dark:text-[#34D399]">
                  <AnimatedINR
                    paise={Math.max(
                      0,
                      forecast.expectedEndOfMonthPaise -
                        forecast.bestCaseEndOfMonthPaise
                    )}
                  />
                </strong>{" "}
                if discretionary dips
              </div>
            </div>

            <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 dark:border-[#27272A] dark:bg-[#18181B]">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                14-Day Weighted Daily Rate
              </div>
              <div className="mt-2 text-2xl font-semibold tracking-tight text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                <AnimatedINR paise={forecast.weightedDailyVariablePaise} />
                <span className="text-sm font-normal text-[#71717A]">/day</span>
              </div>
              <div className="mt-1.5 text-xs text-[#71717A] tabular-nums">
                Last 14d: {formatINR(forecast.recent14DayAvgPaise)}/d · Prior:{" "}
                {formatINR(forecast.priorBaselineAvgPaise)}/d
              </div>
            </div>
          </div>

          {/* Confidence Range Spectrum Bar (Strictly Monochrome + Slate-Blue Expected Marker) */}
          <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 dark:border-[#27272A] dark:bg-[#18181B]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                Projected End-of-Month Confidence Range
              </span>
              <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
                Best {formatCompactINR(forecast.bestCaseEndOfMonthPaise)} · Expected{" "}
                {formatCompactINR(forecast.expectedEndOfMonthPaise)} · Upper{" "}
                {formatCompactINR(forecast.upperBoundEndOfMonthPaise)}
              </span>
            </div>

            <div className="relative mt-4 h-2.5 w-full rounded-full bg-[#E4E4E7] dark:bg-[#27272A]">
              {/* Confidence interval segment */}
              <motion.div
                className="absolute top-0 h-2.5 rounded-full bg-[#A1A1AA] dark:bg-[#3F3F46]"
                initial={false}
                animate={{
                  left: `${posPct(forecast.bestCaseEndOfMonthPaise)}%`,
                  width: `${Math.max(
                    3,
                    posPct(forecast.upperBoundEndOfMonthPaise) -
                      posPct(forecast.bestCaseEndOfMonthPaise)
                  )}%`,
                }}
                transition={{ duration: 0.28, ease: MOTION_EASE }}
              />
              {/* Expected EOM marker (primary slate-blue forecast accent) */}
              <motion.div
                className="absolute top-1/2 h-4 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#2563EB] dark:bg-[#60A5FA]"
                initial={false}
                animate={{ left: `${posPct(forecast.expectedEndOfMonthPaise)}%` }}
                transition={{ duration: 0.28, ease: MOTION_EASE }}
                title={`Expected: ${formatINR(forecast.expectedEndOfMonthPaise)}`}
              />
              {/* Target Budget marker */}
              <motion.div
                className="absolute -top-1.5 h-5 w-0.5 -translate-x-1/2 bg-[#71717A]"
                initial={false}
                animate={{ left: `${posPct(forecast.monthlyBudgetPaise)}%` }}
                transition={{ duration: 0.28, ease: MOTION_EASE }}
                title={`Budget: ${formatINR(forecast.monthlyBudgetPaise)}`}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#71717A] tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#A1A1AA] dark:bg-[#71717A]" />
                Best-case ({formatINR(forecast.bestCaseEndOfMonthPaise)})
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#09090B] dark:text-[#FAFAFA]">
                <span className="h-2.5 w-1 rounded-full bg-[#2563EB] dark:bg-[#60A5FA]" />
                Expected ({formatINR(forecast.expectedEndOfMonthPaise)})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-0.5 bg-[#71717A]" />
                Budget ({formatINR(forecast.monthlyBudgetPaise)})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#52525B]" />
                Upper ({formatINR(forecast.upperBoundEndOfMonthPaise)})
              </span>
            </div>
          </div>

          {/* Fixed vs Variable Separation Row */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-[#E4E4E7] bg-white px-4 py-3 dark:border-[#27272A] dark:bg-[#18181B]">
              <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                <span>Fixed Paid</span>
                <ShieldCheck className="h-3.5 w-3.5" />
              </div>
              <div className="mt-1.5 text-base font-semibold text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                <AnimatedINR paise={forecast.fixedPaidPaise} />
              </div>
              <div className="mt-0.5 text-[11px] text-[#71717A]">
                {paidFixed.length} bill{paidFixed.length === 1 ? "" : "s"} settled
              </div>
            </div>

            <div className="rounded-lg border border-[#E4E4E7] bg-white px-4 py-3 dark:border-[#27272A] dark:bg-[#18181B]">
              <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                <span>Upcoming Bills</span>
                <CalendarClock className="h-3.5 w-3.5" />
              </div>
              <div className="mt-1.5 text-base font-semibold text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                <AnimatedINR paise={forecast.fixedUpcomingPaise} />
              </div>
              <div className="mt-0.5 text-[11px] text-[#71717A]">
                {upcomingFixed.length} recurring due later
              </div>
            </div>

            <div className="rounded-lg border border-[#E4E4E7] bg-white px-4 py-3 dark:border-[#27272A] dark:bg-[#18181B]">
              <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                <span>Variable Est.</span>
                <TrendingUp className="h-3.5 w-3.5" />
              </div>
              <div className="mt-1.5 text-base font-semibold text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                <AnimatedINR
                  paise={
                    forecast.variableSpentPaise +
                    forecast.projectedVariableRemainingPaise
                  }
                />
              </div>
              <div className="mt-0.5 text-[11px] text-[#71717A] tabular-nums">
                {formatINR(forecast.variableSpentPaise)} spent +{" "}
                {formatINR(forecast.projectedVariableRemainingPaise)} proj.
              </div>
            </div>
          </div>

          {/* Expandable Fixed Bills Drawer */}
          {forecast.fixedItems.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowFixedList((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#71717A] transition-colors hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
              >
                {showFixedList ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
                {showFixedList ? "Hide" : "Inspect"} {forecast.fixedItems.length} detected recurring fixed bills
              </button>

              <AnimatePresence initial={false}>
                {showFixedList && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2, ease: MOTION_EASE }}
                    className="overflow-hidden"
                  >
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {forecast.fixedItems.map((item) => (
                        <div
                          key={item.entityKey}
                          className="flex items-center justify-between rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B]"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium text-[#09090B] dark:text-[#FAFAFA]">
                              {item.label}
                            </div>
                            <div className="text-[11px] text-[#71717A]">
                              {item.category} · Day {item.scheduledDay}
                            </div>
                          </div>
                          <div className="ml-2 text-right">
                            <div className="font-semibold text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                              {formatINR(item.amountPaise)}
                            </div>
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-white px-2 py-0.5 text-[10px] font-medium text-[#52525B] dark:border-[#27272A] dark:bg-[#111113] dark:text-[#A1A1AA]">
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  item.status === "paid"
                                    ? "bg-[#059669] dark:bg-[#34D399]"
                                    : "bg-[#D97706] dark:bg-[#FBBF24]"
                                }`}
                              />
                              {item.status === "paid" ? "Paid" : "Upcoming"}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Right 4 cols: Visual Burn-Rate Gauge */}
        <div className="lg:col-span-4">
          <BurnRateGauge
            actualPct={forecast.actualBurnPctOfBudget}
            expectedPct={forecast.expectedBurnPctOfBudget}
            bestCasePct={forecast.bestCaseBurnPctOfBudget}
            status={forecast.burnRateStatus}
            safeDailyAllowancePaise={forecast.safeDailyAllowancePaise}
            daysRemaining={forecast.daysRemaining}
          />
        </div>
      </div>
    </SpotlightCard>
  );
}
