"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownRight,
  ArrowUpRight,
  BookMarked,
  Check,
  Database,
  History,
  Pencil,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  CATEGORY_META,
  EXPENSE_CATEGORIES,
  formatINR,
  normalizeCategory,
} from "@/lib/categories";
import type { InsightAlert } from "@/lib/analytics/insights";
import { AnimatedINR, AnimatedNumber } from "./motion/AnimatedNumber";
import {
  MOTION_EASE,
  SpotlightCard,
  StaggerContainer,
  StaggerItem,
} from "./motion/MotionPrimitives";
import { MonthlyForecastCard } from "./analytics/MonthlyForecastCard";
import { CumulativeTrajectoryChart } from "./analytics/CumulativeTrajectoryChart";
import { CategoryBreakdownChart } from "./analytics/CategoryBreakdownChart";
import { SpendingHeatmap } from "./analytics/SpendingHeatmap";
import { AnomalyLeakAlerts } from "./analytics/AnomalyLeakAlerts";
import { sourceTypeLabel, stageLabel, type AnalyticsDTO } from "./types";

interface DashboardTabProps {
  analytics: AnalyticsDTO;
  selectedMonth: string;
  onSelectMonth: (month: string) => void;
  onUpdateBudget: (monthlyBudgetRupees: number) => Promise<void>;
  onFilterByCategory: (category: string) => void;
  onFilterByVpa: (vpa: string) => void;
  onFilterByHeatmapSlot: (dayOfWeek: number, slotId: string, label: string) => void;
  onFilterNeedsReview: (lowConfidenceOnly?: boolean) => void;
  onAlertAction: (alert: InsightAlert) => void;
  onOpenInsights: () => void;
  onQuickConfirmPattern: (
    sampleTxId: string,
    category: string,
    vpa: string | null
  ) => Promise<void>;
}

export function DashboardTab({
  analytics,
  selectedMonth,
  onSelectMonth,
  onUpdateBudget,
  onFilterByCategory,
  onFilterByVpa,
  onFilterByHeatmapSlot,
  onFilterNeedsReview,
  onAlertAction,
  onOpenInsights,
  onQuickConfirmPattern,
}: DashboardTabProps) {
  const [busyPatternId, setBusyPatternId] = useState<string | null>(null);

  const {
    overview,
    availableMonths,
    forecast,
    heatmap,
    categoryBreakdown,
    monthCategoryBreakdown,
    stageBreakdown,
    topInferredPatterns,
    recentBatches,
    recentCorrections,
  } = analytics;

  async function handlePatternAction(
    sampleTxId: string,
    category: string,
    vpa: string | null
  ) {
    setBusyPatternId(sampleTxId);
    try {
      await onQuickConfirmPattern(sampleTxId, category, vpa);
    } finally {
      setBusyPatternId(null);
    }
  }

  return (
    <StaggerContainer className="space-y-6">
      {/* Top KPI Strip */}
      <StaggerItem>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SpotlightCard className="p-6">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                Total Outflow
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#71717A]" />
            </div>
            <div className="mt-3 text-2xl font-semibold tracking-tight text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
              <AnimatedINR paise={overview.totalDebitPaise} />
            </div>
            <p className="mt-1.5 text-xs text-[#71717A] tabular-nums">
              {overview.totalTransactions} txns ·{" "}
              <AnimatedINR paise={forecast.actualTotalSpentPaise} /> in{" "}
              {forecast.targetMonthLabel}
            </p>
          </SpotlightCard>

          <SpotlightCard className="p-6">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                Total Inflow
              </span>
              <ArrowDownRight className="h-3.5 w-3.5 text-[#71717A]" />
            </div>
            <div className="mt-3 text-2xl font-semibold tracking-tight text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
              <AnimatedINR paise={overview.totalCreditPaise} />
            </div>
            <p className="mt-1.5 text-xs text-[#71717A] tabular-nums">
              Net flow:{" "}
              <span
                className={
                  overview.netCashflowPaise >= 0
                    ? "font-medium text-[#059669] dark:text-[#34D399]"
                    : "font-medium text-[#DC2626] dark:text-[#F87171]"
                }
              >
                {overview.netCashflowPaise >= 0 ? "+" : "-"}
                <AnimatedINR paise={Math.abs(overview.netCashflowPaise)} />
              </span>
            </p>
          </SpotlightCard>

          <SpotlightCard
            onClick={() => onFilterNeedsReview(overview.lowConfidenceNeedingReview > 0)}
            className="cursor-pointer p-6"
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                {overview.lowConfidenceNeedingReview > 0 && (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#D97706] dark:bg-[#FBBF24]" />
                )}
                Needs Review Queue
              </span>
              <span className="text-[11px] font-medium text-[#71717A]">Queue →</span>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-semibold tracking-tight text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                <AnimatedNumber value={overview.lowConfidenceNeedingReview} />
              </span>
              <span
                className={`text-xs font-medium tabular-nums ${
                  overview.lowConfidenceNeedingReview > 0
                    ? "text-[#D97706] dark:text-[#FBBF24]"
                    : "text-[#71717A]"
                }`}
              >
                low-conf · <AnimatedNumber value={overview.inferredNeedingReview} /> total AI
              </span>
            </div>
            <p className="mt-1.5 text-xs text-[#71717A]">
              Open 1-click review queue →
            </p>
          </SpotlightCard>

          <SpotlightCard className="p-6">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                Trained VPA Rules
              </span>
              <BookMarked className="h-3.5 w-3.5 text-[#71717A]" />
            </div>
            <div className="mt-3 text-2xl font-semibold tracking-tight text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
              <AnimatedNumber value={overview.vpaMappingCount} />
            </div>
            <p className="mt-1.5 truncate text-xs text-[#71717A]">
              {overview.activeLlmProvider}
            </p>
          </SpotlightCard>
        </div>
      </StaggerItem>

      {/* Smart Anomaly & Leak Alert Cards */}
      <StaggerItem>
        <div className="space-y-2.5">
          <AnomalyLeakAlerts
            alerts={analytics.alerts}
            compact
            onAlertAction={onAlertAction}
          />
          {analytics.alerts.length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onOpenInsights}
                className="text-xs font-medium text-[#71717A] transition-colors hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
              >
                Open full Insights, Subscriptions ({analytics.recurring.items.length}) &amp; What-If Simulator →
              </button>
            </div>
          )}
        </div>
      </StaggerItem>

      {/* 1. Trend-Based Monthly Forecast Card + Burn-Rate Gauge */}
      <StaggerItem>
        <MonthlyForecastCard
          forecast={forecast}
          availableMonths={availableMonths}
          selectedMonth={selectedMonth || forecast.targetMonth}
          onSelectMonth={onSelectMonth}
          onUpdateBudget={onUpdateBudget}
        />
      </StaggerItem>

      {/* 2. Cumulative Daily Spend Trajectory Chart (Actual + Forecast vs Last Month & Budget) */}
      <StaggerItem>
        <CumulativeTrajectoryChart forecast={forecast} />
      </StaggerItem>

      {/* 3. Category Breakdown Donut/Bar + Day-of-Week × Time-of-Day Heatmap */}
      <StaggerItem>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <CategoryBreakdownChart
            allTimeCategories={categoryBreakdown}
            monthCategories={monthCategoryBreakdown}
            targetMonthLabel={forecast.targetMonthLabel}
            onSelectCategory={onFilterByCategory}
          />
          <SpendingHeatmap
            heatmap={heatmap}
            onSelectSlot={onFilterByHeatmapSlot}
          />
        </div>
      </StaggerItem>

      {/* 4. Expense Detective Spotlight — Quick 1-Click Confirm or Relabel */}
      {topInferredPatterns.length > 0 && (
        <StaggerItem>
          <SpotlightCard as="section" className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] text-[#09090B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FAFAFA]">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                    Expense Detective
                  </div>
                  <h2 className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                    Unverified Personal UPI Patterns
                  </h2>
                  <p className="mt-0.5 text-xs text-[#71717A]">
                    Lowest-confidence AI guesses surfaced first. Confirm or relabel in 1 click to update{" "}
                    <code className="rounded border border-[#E4E4E7] bg-[#F4F4F5] px-1 py-0.5 font-mono text-[11px] text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
                      vpa_mappings
                    </code>{" "}
                    and backfill all prior transactions.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onFilterNeedsReview(false)}
                className="rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#52525B] transition-colors hover:border-[#D4D4D8] hover:bg-[#F4F4F5] hover:text-[#09090B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:border-[#3F3F46] dark:hover:text-[#FAFAFA]"
              >
                Open Full Review Queue
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
              <AnimatePresence initial={false} mode="popLayout">
                {topInferredPatterns.map((pat) => {
                  const meta = CATEGORY_META[normalizeCategory(pat.category)];
                  const confPct = Math.round(pat.confidence * 100);
                  const isLowConf = pat.confidence < 0.8;

                  return (
                    <motion.div
                      key={pat.vpa || pat.sampleTxId}
                      layout="position"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{
                        opacity: 0,
                        scale: 0.96,
                        transition: { duration: 0.18, ease: MOTION_EASE },
                      }}
                      transition={{ duration: 0.22, ease: MOTION_EASE }}
                      className="flex flex-col justify-between rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] p-4 transition-colors hover:border-[#D4D4D8] dark:border-[#27272A] dark:bg-[#18181B] dark:hover:border-[#3F3F46]"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-sm font-medium text-[#09090B] dark:text-[#FAFAFA]">
                                {pat.merchantName || pat.vpa}
                              </span>
                              {isLowConf && (
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-white px-2 py-0.5 text-[10px] font-medium text-[#D97706] dark:border-[#27272A] dark:bg-[#111113] dark:text-[#FBBF24]">
                                  <span className="h-1.5 w-1.5 rounded-full bg-[#D97706] dark:bg-[#FBBF24]" />
                                  Needs Review
                                </span>
                              )}
                              <span className="shrink-0 rounded-full border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] font-medium text-[#52525B] tabular-nums dark:border-[#27272A] dark:bg-[#111113] dark:text-[#A1A1AA]">
                                {pat.count}× · {formatINR(pat.totalPaise)}
                              </span>
                            </div>
                            {pat.vpa && (
                              <code className="mt-1 block truncate font-mono text-[11px] text-[#71717A]">
                                {pat.vpa}
                              </code>
                            )}
                          </div>
                          <span
                            className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
                          >
                            {pat.category}
                          </span>
                        </div>

                        {pat.reasoningBadge && (
                          <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs text-[#52525B] dark:border-[#27272A] dark:bg-[#111113] dark:text-[#A1A1AA]">
                            <span className="flex items-center gap-2">
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#D97706] dark:bg-[#FBBF24]" />
                              <span>{pat.reasoningBadge}</span>
                            </span>
                            <span className="shrink-0 font-mono text-[11px] font-medium tabular-nums text-[#71717A]">
                              {confPct}%
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4E7] pt-3 dark:border-[#27272A]">
                        {/* 1-Click Relabel Selector */}
                        <select
                          aria-label={`Relabel ${pat.merchantName || pat.vpa}`}
                          defaultValue=""
                          disabled={busyPatternId === pat.sampleTxId}
                          onChange={(e) => {
                            const nextCat = e.target.value;
                            if (nextCat) {
                              handlePatternAction(pat.sampleTxId, nextCat, pat.vpa);
                            }
                          }}
                          className="rounded-lg border border-[#E4E4E7] bg-white px-2 py-1 text-[11px] font-medium text-[#52525B] focus:border-[#3F3F46] focus:outline-none dark:border-[#27272A] dark:bg-[#111113] dark:text-[#A1A1AA]"
                        >
                          <option value="" disabled>
                            Relabel to...
                          </option>
                          {EXPENSE_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center gap-1.5">
                          {pat.vpa && (
                            <button
                              type="button"
                              onClick={() => onFilterByVpa(pat.vpa!)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1 text-xs font-medium text-[#52525B] transition-colors hover:border-[#D4D4D8] hover:text-[#09090B] dark:border-[#27272A] dark:bg-[#111113] dark:text-[#A1A1AA] dark:hover:border-[#3F3F46] dark:hover:text-[#FAFAFA]"
                            >
                              <Pencil className="h-3 w-3" />
                              Inspect
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyPatternId === pat.sampleTxId}
                            onClick={() =>
                              handlePatternAction(pat.sampleTxId, pat.category, pat.vpa)
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1 text-xs font-medium text-[#09090B] transition active:scale-[0.98] hover:border-[#D4D4D8] hover:bg-[#F4F4F5] disabled:opacity-60 dark:border-[#27272A] dark:bg-[#111113] dark:text-[#FAFAFA] dark:hover:border-[#3F3F46] dark:hover:bg-[#27272A]"
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-[#059669] dark:bg-[#34D399]" />
                            <Check className="h-3 w-3" />
                            {busyPatternId === pat.sampleTxId
                              ? "Saving..."
                              : `Confirm (${pat.count})`}
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </SpotlightCard>
        </StaggerItem>
      )}

      {/* 5. Engine Stages, Backfill Audit Trail & Recent Batches */}
      <StaggerItem>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <SpotlightCard className="p-6">
            <h2 className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Detective Pipeline Stages
            </h2>
            <div className="mt-4 space-y-2">
              {stageBreakdown.map((s) => (
                <div
                  key={s.stage}
                  className="flex items-center justify-between rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B]"
                >
                  <span className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
                    {stageLabel(s.stage)}
                  </span>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="text-[#71717A]">
                      {Math.round(s.avgConfidence * 100)}% avg
                    </span>
                    <span className="rounded-full border border-[#E4E4E7] bg-white px-2 py-0.5 font-medium text-[#09090B] dark:border-[#27272A] dark:bg-[#111113] dark:text-[#FAFAFA]">
                      {s.count}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </SpotlightCard>

          <SpotlightCard className="p-6">
            <h2 className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              <History className="h-3.5 w-3.5" />
              Recent VPA Backfills
            </h2>
            {recentCorrections.length === 0 ? (
              <p className="mt-4 text-xs leading-relaxed text-[#71717A]">
                No user corrections yet. Confirm or relabel any AI-inferred transaction to auto-train{" "}
                <code className="font-mono">vpa_mappings</code> and backfill history.
              </p>
            ) : (
              <div className="mt-4 space-y-2">
                {recentCorrections.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B]"
                  >
                    <div className="flex items-center justify-between font-medium text-[#09090B] dark:text-[#FAFAFA]">
                      <span className="flex items-center gap-2 truncate">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#059669] dark:bg-[#34D399]" />
                        <span className="truncate">{ev.vpa || "Manual Tx"}</span>
                      </span>
                      <span className="shrink-0 text-[11px] font-medium tabular-nums text-[#059669] dark:text-[#34D399]">
                        +{ev.backfilledCount} backfilled
                      </span>
                    </div>
                    <div className="mt-1 pl-3.5 text-[11px] text-[#71717A]">
                      {ev.previousCategory} →{" "}
                      <span className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
                        {ev.newCategory}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SpotlightCard>

          <SpotlightCard className="p-6">
            <h2 className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              <Database className="h-3.5 w-3.5" />
              Recent Ingestion Batches
            </h2>
            <div className="mt-4 space-y-2">
              {recentBatches.map((b) => (
                <div
                  key={b.id}
                  className="rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 text-xs dark:border-[#27272A] dark:bg-[#18181B]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-[#09090B] dark:text-[#FAFAFA]">
                      {b.sourceName}
                    </span>
                    <span className="shrink-0 rounded-md border border-[#E4E4E7] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#52525B] dark:border-[#27272A] dark:bg-[#111113] dark:text-[#A1A1AA]">
                      {sourceTypeLabel(b.sourceType)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-3 text-[11px] text-[#71717A] tabular-nums">
                    <span className="font-medium text-[#059669] dark:text-[#34D399]">
                      {b.importedCount} imported
                    </span>
                    <span>{b.duplicateCount} dupes</span>
                  </div>
                </div>
              ))}
            </div>
          </SpotlightCard>
        </div>
      </StaggerItem>
    </StaggerContainer>
  );
}
