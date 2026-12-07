"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Repeat, SlidersHorizontal } from "lucide-react";
import type {
  DetectedSubscription,
  RecurringSubscriptionsReport,
} from "@/lib/analytics/insights";
import { CATEGORY_META, formatINR, normalizeCategory } from "@/lib/categories";
import { AnimatedINR } from "../motion/AnimatedNumber";
import { PILL_SPRING, SpotlightCard } from "../motion/MotionPrimitives";
import { formatShortDate } from "../types";

interface SubscriptionsBillsWidgetProps {
  recurring: RecurringSubscriptionsReport;
  onSimulateDisable?: (entityKey: string) => void;
  onFilterByVpa?: (vpa: string) => void;
}

export function SubscriptionsBillsWidget({
  recurring,
  onSimulateDisable,
  onFilterByVpa,
}: SubscriptionsBillsWidgetProps) {
  const [filterKind, setFilterKind] = useState<"all" | "subscription" | "bill">(
    "all"
  );

  const visibleItems: DetectedSubscription[] = recurring.items.filter((item) =>
    filterKind === "all" ? true : item.kind === filterKind
  );

  return (
    <SpotlightCard
      as="section"
      data-testid="subscriptions-bills-widget"
      className="p-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4E4E7] pb-4 dark:border-[#27272A]">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] text-[#09090B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FAFAFA]">
            <Repeat className="h-4 w-4" />
          </span>
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              Recurring Detection
            </div>
            <h2 className="text-base font-semibold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
              Subscriptions &amp; Bills
            </h2>
            <p className="text-xs text-[#71717A]">
              Auto-detected repeating merchants &amp; amounts on a 28–31 day monthly cycle
            </p>
          </div>
        </div>

        {/* Filter pills with shared-element layoutId */}
        <div className="inline-flex rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] p-0.5 text-xs dark:border-[#27272A] dark:bg-[#09090B]">
          {[
            { id: "all" as const, label: `All (${recurring.items.length})` },
            {
              id: "subscription" as const,
              label: `Subscriptions (${
                recurring.items.filter((i) => i.kind === "subscription").length
              })`,
            },
            {
              id: "bill" as const,
              label: `Bills & Rent (${
                recurring.items.filter((i) => i.kind === "bill").length
              })`,
            },
          ].map((tab) => {
            const active = filterKind === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterKind(tab.id)}
                className={`relative rounded-md px-2.5 py-1 font-medium transition-colors ${
                  active
                    ? "text-[#09090B] dark:text-[#FAFAFA]"
                    : "text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="subs-filter-pill"
                    transition={PILL_SPRING}
                    className="absolute inset-0 rounded-md border border-[#E4E4E7] bg-white dark:border-[#27272A] dark:bg-[#18181B]"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Combined Monthly Impact Strip */}
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] p-4 dark:border-[#27272A] dark:bg-[#18181B]">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Combined Monthly Impact
          </div>
          <div
            data-testid="subscriptions-combined-monthly"
            className="mt-1.5 text-xl font-semibold text-[#09090B] tabular-nums dark:text-[#FAFAFA]"
          >
            <AnimatedINR paise={recurring.combinedMonthlyPaise} />
            <span className="text-xs font-normal text-[#71717A]">/mo</span>
          </div>
          <div className="mt-1 text-[11px] text-[#71717A] tabular-nums">
            {recurring.budgetSharePct}% of monthly budget
          </div>
        </div>

        <div className="rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] p-4 dark:border-[#27272A] dark:bg-[#18181B]">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Annualized Run-Rate
          </div>
          <div className="mt-1.5 text-xl font-semibold text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
            <AnimatedINR paise={recurring.combinedAnnualizedPaise} />
            <span className="text-xs font-normal text-[#71717A]">/yr</span>
          </div>
          <div className="mt-1 text-[11px] text-[#71717A]">
            Across {recurring.items.length} detected cycles
          </div>
        </div>

        <div className="rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] p-4 dark:border-[#27272A] dark:bg-[#18181B]">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Subscriptions Only
          </div>
          <div className="mt-1.5 text-xl font-semibold text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
            <AnimatedINR paise={recurring.subscriptionsOnlyMonthlyPaise} />
            <span className="text-xs font-normal text-[#71717A]">/mo</span>
          </div>
          <div className="mt-1 text-[11px] text-[#71717A]">
            OTT, telecom &amp; digital services
          </div>
        </div>

        <div className="rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] p-4 dark:border-[#27272A] dark:bg-[#18181B]">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            This Month Status
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold tabular-nums text-[#059669] dark:text-[#34D399]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#059669] dark:bg-[#34D399]" />
            {formatINR(recurring.paidThisMonthPaise)} paid
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] font-medium tabular-nums text-[#D97706] dark:text-[#FBBF24]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#D97706] dark:bg-[#FBBF24]" />
            {formatINR(recurring.upcomingThisMonthPaise)} upcoming
          </div>
        </div>
      </div>

      {/* Detected Items List */}
      {visibleItems.length === 0 ? (
        <p className="py-10 text-center text-sm text-[#71717A]">
          No repeating 28–31 day bills or subscriptions found in this filter.
        </p>
      ) : (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E4E4E7] text-[11px] uppercase tracking-wider text-[#71717A] dark:border-[#27272A]">
              <tr>
                <th className="py-2.5 pr-4 font-medium">Merchant / VPA</th>
                <th className="px-3 py-2.5 font-medium">Type &amp; Category</th>
                <th className="px-3 py-2.5 font-medium">Cycle</th>
                <th className="px-3 py-2.5 font-medium">Status / Next Due</th>
                <th className="px-3 py-2.5 text-right font-medium">Monthly Impact</th>
                <th className="py-2.5 pl-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
              {visibleItems.map((item) => {
                const meta = CATEGORY_META[normalizeCategory(item.category)];
                return (
                  <tr
                    key={item.entityKey}
                    className="transition-colors hover:bg-[#F4F4F5] dark:hover:bg-[#18181B]"
                  >
                    <td className="py-3 pr-4">
                      <div className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
                        {item.merchantName}
                      </div>
                      {item.vpa && (
                        <button
                          type="button"
                          onClick={() => onFilterByVpa && onFilterByVpa(item.vpa!)}
                          className="font-mono text-[11px] text-[#71717A] hover:text-[#09090B] hover:underline dark:hover:text-[#FAFAFA]"
                        >
                          {item.vpa}
                        </button>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
                          {item.kind === "subscription" ? "Subscription" : "Fixed Bill"}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
                        >
                          {item.category}
                        </span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 font-mono text-[#71717A] tabular-nums">
                      {item.cadenceDays}d cycle · {item.occurrenceCount}×
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      {item.statusInTargetMonth === "paid" ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2 py-0.5 text-[11px] font-medium text-[#059669] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#34D399]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#059669] dark:bg-[#34D399]" />
                          Paid ({formatShortDate(item.lastPaidDate)})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2 py-0.5 text-[11px] font-medium text-[#D97706] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FBBF24]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#D97706] dark:bg-[#FBBF24]" />
                          Due {formatShortDate(item.nextDueDate)}
                          {item.daysUntilDue >= 0 ? ` (${item.daysUntilDue}d)` : ""}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                      <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                        {formatINR(item.monthlyAmountPaise)}/mo
                      </div>
                      <div className="text-[10px] text-[#71717A]">
                        {formatINR(item.annualizedPaise)}/yr
                      </div>
                    </td>
                    <td className="whitespace-nowrap py-3 pl-3 text-right">
                      {onSimulateDisable && (
                        <button
                          type="button"
                          onClick={() => onSimulateDisable(item.entityKey)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1 text-[11px] font-medium text-[#52525B] transition-colors hover:border-[#D4D4D8] hover:bg-[#F4F4F5] hover:text-[#09090B] dark:border-[#27272A] dark:bg-[#111113] dark:text-[#A1A1AA] dark:hover:border-[#3F3F46] dark:hover:bg-[#18181B] dark:hover:text-[#FAFAFA]"
                        >
                          <SlidersHorizontal className="h-3 w-3" />
                          What-If Cut
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </SpotlightCard>
  );
}
