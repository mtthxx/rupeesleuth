"use client";

import React, { useMemo } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  RotateCcw,
  SlidersHorizontal,
  TrendingDown,
} from "lucide-react";
import type { MonthlyForecastReport } from "@/lib/analytics/forecast";
import {
  simulateWhatIfForecast,
  type DetectedSubscription,
} from "@/lib/analytics/insights";
import { formatINR } from "@/lib/categories";
import { AnimatedINR, AnimatedNumber } from "../motion/AnimatedNumber";
import {
  MOTION_EASE,
  PILL_SPRING,
  SpotlightCard,
} from "../motion/MotionPrimitives";

interface WhatIfSimulatorProps {
  forecast: MonthlyForecastReport;
  subscriptions: DetectedSubscription[];
  disabledSubscriptionKeys: string[];
  categoryReductionsPct: Record<string, number>;
  onToggleSubscription: (entityKey: string) => void;
  onChangeCategoryReduction: (category: string, reductionPct: number) => void;
  onApplyPreset: (preset: "subscriptions" | "dining_snacks" | "reset") => void;
}

export function WhatIfSimulator({
  forecast,
  subscriptions,
  disabledSubscriptionKeys,
  categoryReductionsPct,
  onToggleSubscription,
  onChangeCategoryReduction,
  onApplyPreset,
}: WhatIfSimulatorProps) {
  const sim = useMemo(
    () =>
      simulateWhatIfForecast({
        forecast,
        subscriptions,
        disabledSubscriptionKeys,
        categoryReductionsPct,
      }),
    [forecast, subscriptions, disabledSubscriptionKeys, categoryReductionsPct]
  );

  const disabledSet = new Set(disabledSubscriptionKeys);
  const hasChanges =
    disabledSubscriptionKeys.length > 0 ||
    Object.values(categoryReductionsPct).some((v) => v > 0);

  const statusMeta =
    sim.simulatedStatus === "on_track"
      ? {
          label: "Under Budget",
          dotCls: "bg-[#059669] dark:bg-[#34D399]",
          textCls: "text-[#059669] dark:text-[#34D399]",
        }
      : sim.simulatedStatus === "caution"
        ? {
            label: "Near Budget Ceiling",
            dotCls: "bg-[#D97706] dark:bg-[#FBBF24]",
            textCls: "text-[#D97706] dark:text-[#FBBF24]",
          }
        : {
            label: "Still Over Budget",
            dotCls: "bg-[#DC2626] dark:bg-[#F87171]",
            textCls: "text-[#DC2626] dark:text-[#F87171]",
          };

  return (
    <SpotlightCard
      as="section"
      id="what-if-simulator"
      data-testid="what-if-simulator"
      className="p-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4E4E7] pb-4 dark:border-[#27272A]">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] text-[#09090B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FAFAFA]">
            <SlidersHorizontal className="h-4 w-4" />
          </span>
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              Scenario Modeling
            </div>
            <h2 className="text-base font-semibold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
              Interactive &lsquo;What-If&rsquo; Simulator
            </h2>
            <p className="text-xs text-[#71717A]">
              Trim variable category budgets or toggle off recurring subscriptions to preview your updated monthly forecast in real time.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onApplyPreset("subscriptions")}
            className="rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-2.5 py-1.5 text-xs font-medium text-[#52525B] transition-colors hover:border-[#D4D4D8] hover:text-[#09090B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:border-[#3F3F46] dark:hover:text-[#FAFAFA]"
          >
            Pause OTT Subscriptions
          </button>
          <button
            type="button"
            onClick={() => onApplyPreset("dining_snacks")}
            className="rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-2.5 py-1.5 text-xs font-medium text-[#52525B] transition-colors hover:border-[#D4D4D8] hover:text-[#09090B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:border-[#3F3F46] dark:hover:text-[#FAFAFA]"
          >
            Trim Food &amp; Snacks 30%
          </button>
          {hasChanges && (
            <button
              type="button"
              onClick={() => onApplyPreset("reset")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#DC2626] transition-colors hover:bg-[#F4F4F5] dark:border-[#27272A] dark:bg-[#111113] dark:text-[#F87171] dark:hover:bg-[#18181B]"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Live Projected Outcome Banner */}
      <div className="mt-5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-5 dark:border-[#27272A] dark:bg-[#18181B]">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              Projected Monthly Total
            </div>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-2 tabular-nums">
              {hasChanges && (
                <span className="text-sm text-[#71717A] line-through">
                  {formatINR(sim.baselineMonthlyRunRatePaise)}
                </span>
              )}
              {hasChanges && <ArrowRight className="h-3.5 w-3.5 text-[#71717A]" />}
              <span
                data-testid="what-if-projected-total"
                className="text-2xl font-semibold tracking-tight text-[#09090B] dark:text-[#FAFAFA]"
              >
                <AnimatedINR paise={sim.simulatedMonthlyRunRatePaise} />
              </span>
            </div>
            <div className="mt-1.5 text-[11px] text-[#71717A] tabular-nums">
              Remaining {forecast.targetMonthLabel} EOM:{" "}
              <strong className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
                <AnimatedINR paise={sim.simulatedEndOfMonthPaise} />
              </strong>
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              Simulated Savings
            </div>
            <div
              data-testid="what-if-monthly-savings"
              className="mt-1.5 flex items-center gap-1.5 text-2xl font-semibold text-[#059669] tabular-nums dark:text-[#34D399]"
            >
              <TrendingDown className="h-5 w-5" />
              <AnimatedINR paise={sim.monthlyRunRateSavingsPaise} />
              <span className="text-xs font-normal text-[#71717A]">/mo</span>
            </div>
            <div className="mt-1.5 text-[11px] text-[#71717A] tabular-nums">
              Annualized impact:{" "}
              <strong className="font-medium text-[#059669] dark:text-[#34D399]">
                <AnimatedINR paise={sim.annualizedSavingsPaise} />/yr
              </strong>
            </div>
          </div>

          <div className="flex flex-col justify-center">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#52525B] dark:text-[#A1A1AA]">
                vs. {formatINR(forecast.monthlyBudgetPaise)} Budget
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-white px-2 py-0.5 text-[10px] font-medium tabular-nums dark:border-[#27272A] dark:bg-[#111113] ${statusMeta.textCls}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotCls}`} />
                <AnimatedNumber
                  value={sim.simulatedRunRateBurnPctOfBudget}
                  format={(n) => `${(Math.round(n * 10) / 10).toFixed(1)}%`}
                />{" "}
                · {statusMeta.label}
              </span>
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#E4E4E7] dark:bg-[#27272A]">
              <motion.div
                className="h-full rounded-full bg-[#09090B] dark:bg-[#FAFAFA]"
                initial={false}
                animate={{
                  width: `${Math.min(100, Math.max(2, sim.simulatedRunRateBurnPctOfBudget))}%`,
                }}
                transition={{ duration: 0.24, ease: MOTION_EASE }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-[#71717A] tabular-nums">
              <span>
                Subs saved: <AnimatedINR paise={sim.subscriptionMonthlySavingsPaise} />/mo
              </span>
              <span>
                Sliders saved: <AnimatedINR paise={sim.categoryMonthlySavingsPaise} />/mo
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Controls: Sliders + Subscription Toggles */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Category Reduction Sliders */}
        <div className="space-y-3 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              Variable Category Budget Sliders
            </h3>
            <span className="text-[11px] text-[#71717A]">Drag 0% – 80% reduction</span>
          </div>

          <div className="space-y-3">
            {sim.categories.slice(0, 7).map((cat) => (
              <div
                key={cat.category}
                className="rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] p-3.5 dark:border-[#27272A] dark:bg-[#18181B]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#71717A]" />
                    <span className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
                      {cat.category}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 tabular-nums">
                    {cat.reductionPct > 0 ? (
                      <>
                        <span className="text-[#71717A] line-through">
                          {formatINR(cat.baselineFullMonthPaise)}
                        </span>
                        <span className="font-semibold text-[#059669] dark:text-[#34D399]">
                          <AnimatedINR paise={cat.simulatedFullMonthPaise} />
                        </span>
                        <span className="rounded-full border border-[#E4E4E7] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#059669] dark:border-[#27272A] dark:bg-[#111113] dark:text-[#34D399]">
                          -{cat.reductionPct}%
                        </span>
                      </>
                    ) : (
                      <span className="font-medium text-[#52525B] dark:text-[#A1A1AA]">
                        {formatINR(cat.baselineFullMonthPaise)}/mo est.
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={80}
                    step={5}
                    value={cat.reductionPct}
                    aria-label={`Reduce ${cat.category} budget percentage`}
                    onChange={(e) =>
                      onChangeCategoryReduction(cat.category, Number(e.target.value))
                    }
                    className="rs-slider flex-1 cursor-pointer"
                  />
                  <span className="w-24 shrink-0 whitespace-nowrap text-right font-mono text-[11px] font-medium text-[#52525B] tabular-nums dark:text-[#A1A1AA]">
                    {cat.monthlySavingsPaise > 0
                      ? `-${formatINR(cat.monthlySavingsPaise)}`
                      : "0% cut"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Recurring Subscription / Bill Toggles */}
        <div className="space-y-3 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              Toggle Detected Subscriptions &amp; Bills
            </h3>
            <span className="text-[11px] text-[#71717A] tabular-nums">
              {subscriptions.length - disabledSubscriptionKeys.length}/{subscriptions.length} active
            </span>
          </div>

          {subscriptions.length === 0 ? (
            <div className="rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] p-4 text-xs text-[#71717A] dark:border-[#27272A] dark:bg-[#18181B]">
              No 28–31 day recurring bills detected yet.
            </div>
          ) : (
            <div className="space-y-2">
              {subscriptions.map((sub) => {
                const isOff = disabledSet.has(sub.entityKey);
                return (
                  <button
                    key={sub.entityKey}
                    type="button"
                    role="switch"
                    aria-checked={!isOff}
                    onClick={() => onToggleSubscription(sub.entityKey)}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                      isOff
                        ? "border-[#D4D4D8] bg-[#F4F4F5] dark:border-[#3F3F46] dark:bg-[#18181B]"
                        : "border-[#E4E4E7] bg-white hover:border-[#D4D4D8] dark:border-[#27272A] dark:bg-[#111113] dark:hover:border-[#3F3F46]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`truncate text-xs font-medium ${
                            isOff
                              ? "text-[#71717A] line-through"
                              : "text-[#09090B] dark:text-[#FAFAFA]"
                          }`}
                        >
                          {sub.merchantName}
                        </span>
                        <span className="shrink-0 rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-1.5 py-0.5 text-[10px] font-medium text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
                          {sub.kind === "subscription" ? "Sub" : "Bill"}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#71717A]">
                        {isOff ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#059669] dark:text-[#34D399]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#059669] dark:bg-[#34D399]" />
                            Saves {formatINR(sub.monthlyAmountPaise)}/mo (
                            {formatINR(sub.annualizedPaise)}/yr)
                          </span>
                        ) : (
                          <span>
                            {sub.cadenceDays}d cycle ·{" "}
                            {sub.statusInTargetMonth === "paid"
                              ? "Paid this mo"
                              : "Upcoming this mo"}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <span
                        className={`text-xs font-semibold tabular-nums ${
                          isOff
                            ? "text-[#059669] dark:text-[#34D399]"
                            : "text-[#09090B] dark:text-[#FAFAFA]"
                        }`}
                      >
                        {formatINR(sub.monthlyAmountPaise)}
                      </span>
                      {/* Flat Monochrome Switch Pill */}
                      <span
                        className={`relative inline-flex h-5 w-9 items-center rounded-full border transition-colors ${
                          isOff
                            ? "border-[#D4D4D8] bg-[#E4E4E7] dark:border-[#3F3F46] dark:bg-[#27272A]"
                            : "border-[#09090B] bg-[#09090B] dark:border-[#FAFAFA] dark:bg-[#FAFAFA]"
                        }`}
                      >
                        <motion.span
                          animate={{ x: isOff ? 3 : 18 }}
                          transition={PILL_SPRING}
                          className={`inline-block h-3.5 w-3.5 rounded-full ${
                            isOff
                              ? "bg-white dark:bg-[#A1A1AA]"
                              : "bg-white dark:bg-[#09090B]"
                          }`}
                        />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </SpotlightCard>
  );
}
