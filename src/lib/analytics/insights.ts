import { formatINR } from "@/lib/categories";
import {
  getEffectiveAmountPaise,
  type AnalyticsTxInput,
  type MonthlyForecastReport,
} from "./forecast";

export interface DetectedSubscription {
  entityKey: string;
  merchantName: string;
  vpa: string | null;
  category: string;
  subCategory: string | null;
  kind: "subscription" | "bill";
  monthlyAmountPaise: number;
  annualizedPaise: number;
  cadenceDays: number;
  occurrenceCount: number;
  lastPaidDate: string;
  nextDueDate: string;
  daysUntilDue: number;
  statusInTargetMonth: "paid" | "upcoming";
  confidence: number;
  isDiscretionary: boolean;
}

export interface RecurringSubscriptionsReport {
  items: DetectedSubscription[];
  combinedMonthlyPaise: number;
  combinedAnnualizedPaise: number;
  subscriptionsOnlyMonthlyPaise: number;
  fixedBillsMonthlyPaise: number;
  paidThisMonthPaise: number;
  upcomingThisMonthPaise: number;
  budgetSharePct: number;
}

export type InsightSeverity = "critical" | "warning" | "info" | "tip";

export type InsightType =
  | "micro_spend_leak"
  | "spending_spike"
  | "category_surge"
  | "split_suggestion"
  | "recurring_load";

export interface InsightAlert {
  id: string;
  type: InsightType;
  severity: InsightSeverity;
  title: string;
  headline: string;
  detail: string;
  metricBadge: string;
  category?: string;
  vpa?: string | null;
  actionLabel: string;
  actionTarget: "ledger_category" | "ledger_vpa" | "ledger_splits" | "simulator";
}

export interface WhatIfSimulationInput {
  forecast: MonthlyForecastReport;
  subscriptions: DetectedSubscription[];
  disabledSubscriptionKeys: string[];
  categoryReductionsPct: Record<string, number>; // category -> 0..80 (% cut)
}

export interface WhatIfCategoryResult {
  category: string;
  reductionPct: number;
  baselineFullMonthPaise: number;
  simulatedFullMonthPaise: number;
  baselineRemainingPaise: number;
  simulatedRemainingPaise: number;
  monthlySavingsPaise: number;
  remainingSavingsPaise: number;
}

export interface WhatIfSimulationResult {
  baselineEndOfMonthPaise: number;
  simulatedEndOfMonthPaise: number;
  eomSavingsPaise: number;

  baselineMonthlyRunRatePaise: number;
  simulatedMonthlyRunRatePaise: number;
  monthlyRunRateSavingsPaise: number;
  annualizedSavingsPaise: number;

  subscriptionEomSavingsPaise: number;
  subscriptionMonthlySavingsPaise: number;
  categoryRemainingSavingsPaise: number;
  categoryMonthlySavingsPaise: number;

  simulatedEomBurnPctOfBudget: number;
  simulatedRunRateBurnPctOfBudget: number;
  simulatedStatus: "on_track" | "caution" | "over_budget";
  categories: WhatIfCategoryResult[];
}

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const SUBSCRIPTION_CATEGORIES = new Set([
  "Entertainment & Subscriptions",
  "Education & Learning",
]);

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function daysBetween(dateA: string, dateB: string): number {
  const [y1, m1, d1] = dateA.split("-").map(Number);
  const [y2, m2, d2] = dateB.split("-").map(Number);
  return Math.round(
    (Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / (24 * 60 * 60 * 1000)
  );
}

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function entityKeyFor(tx: AnalyticsTxInput): string {
  if (tx.vpa && tx.vpa.trim()) return tx.vpa.trim().toLowerCase();
  if (tx.merchantName && tx.merchantName.trim()) {
    return `m:${tx.merchantName.trim().toLowerCase()}`;
  }
  return `id:${tx.id}`;
}

/**
 * Recurring & Subscription Detector:
 * Scans transaction history for repeating amounts/merchants on a 28–31 day cycle
 * and calculates their combined monthly and annualized impact.
 */
export function detectRecurringSubscriptions(
  allTransactions: AnalyticsTxInput[],
  options: {
    targetMonth: string;
    asOfDate: string;
    monthlyBudgetPaise: number;
  }
): RecurringSubscriptionsReport {
  const debits = allTransactions
    .filter((t) => t.direction === "debit")
    .map((t) => ({ ...t, amountPaise: getEffectiveAmountPaise(t) }))
    .filter((t) => t.amountPaise > 0)
    .sort((a, b) => a.transactionDate.localeCompare(b.transactionDate));

  const byEntity = new Map<string, AnalyticsTxInput[]>();
  for (const tx of debits) {
    const key = entityKeyFor(tx);
    const list = byEntity.get(key) ?? [];
    list.push(tx);
    byEntity.set(key, list);
  }

  const items: DetectedSubscription[] = [];

  for (const [key, txs] of byEntity.entries()) {
    if (txs.length < 2) continue;

    // Group unique dates in ascending order
    const byDate = new Map<string, number>();
    for (const tx of txs) {
      byDate.set(tx.transactionDate, (byDate.get(tx.transactionDate) ?? 0) + tx.amountPaise);
    }
    const dates = [...byDate.keys()].sort();
    if (dates.length < 2) continue;

    const gaps: number[] = [];
    for (let i = 1; i < dates.length; i++) {
      gaps.push(daysBetween(dates[i - 1], dates[i]));
    }

    const monthlyCycleGaps = gaps.filter((g) => g >= 28 && g <= 31);
    if (monthlyCycleGaps.length === 0) continue;

    const medGap = Math.round(median(gaps));
    if (medGap < 28 || medGap > 31) continue;

    // Ensure at least 60% of observed gaps fit the 28-31 day cycle
    if (monthlyCycleGaps.length / gaps.length < 0.6) continue;

    const amounts = dates.map((d) => byDate.get(d)!);
    const medAmt = median(amounts);
    const spreadRatio =
      (Math.max(...amounts) - Math.min(...amounts)) / Math.max(medAmt, 1);

    // Allow small utility bill variance (<= 15%, e.g. electricity ₹1,790 vs ₹1,840), reject erratic shopping
    if (spreadRatio > 0.15) continue;

    const latestTx = txs[txs.length - 1];
    const lastPaidDate = dates[dates.length - 1];
    const monthlyAmountPaise = byDate.get(lastPaidDate) ?? Math.round(medAmt);
    const nextDueDate = shiftIsoDate(lastPaidDate, medGap);
    const daysUntilDue = daysBetween(options.asOfDate, nextDueDate);
    const paidInTarget = dates.some(
      (d) => d.startsWith(options.targetMonth) && d <= options.asOfDate
    );

    const isSubscription =
      SUBSCRIPTION_CATEGORIES.has(latestTx.category) ||
      /netflix|spotify|youtube|prime|hotstar|apple|icloud|google\s*one|chatgpt|openai|airtel|jio|fiber|broadband|gym|cult/i.test(
        `${latestTx.merchantName ?? ""} ${latestTx.vpa ?? ""} ${latestTx.subCategory ?? ""}`
      );

    const isDiscretionary =
      isSubscription || latestTx.category === "Investments & Savings";

    const stabilityScore = Math.max(0, 1 - spreadRatio * 3);
    const countBoost = Math.min(0.1, (dates.length - 2) * 0.05);
    const confidence =
      Math.round(Math.min(0.99, 0.84 + stabilityScore * 0.08 + countBoost) * 100) /
      100;

    items.push({
      entityKey: key,
      merchantName: latestTx.merchantName || latestTx.vpa || latestTx.category,
      vpa: latestTx.vpa,
      category: latestTx.category,
      subCategory: latestTx.subCategory,
      kind: isSubscription ? "subscription" : "bill",
      monthlyAmountPaise,
      annualizedPaise: monthlyAmountPaise * 12,
      cadenceDays: medGap,
      occurrenceCount: dates.length,
      lastPaidDate,
      nextDueDate,
      daysUntilDue,
      statusInTargetMonth: paidInTarget ? "paid" : "upcoming",
      confidence,
      isDiscretionary,
    });
  }

  items.sort((a, b) => b.monthlyAmountPaise - a.monthlyAmountPaise);

  const combinedMonthlyPaise = items.reduce((s, i) => s + i.monthlyAmountPaise, 0);
  const subscriptionsOnlyMonthlyPaise = items
    .filter((i) => i.kind === "subscription")
    .reduce((s, i) => s + i.monthlyAmountPaise, 0);
  const fixedBillsMonthlyPaise = items
    .filter((i) => i.kind === "bill")
    .reduce((s, i) => s + i.monthlyAmountPaise, 0);
  const paidThisMonthPaise = items
    .filter((i) => i.statusInTargetMonth === "paid")
    .reduce((s, i) => s + i.monthlyAmountPaise, 0);
  const upcomingThisMonthPaise = items
    .filter((i) => i.statusInTargetMonth === "upcoming")
    .reduce((s, i) => s + i.monthlyAmountPaise, 0);

  return {
    items,
    combinedMonthlyPaise,
    combinedAnnualizedPaise: combinedMonthlyPaise * 12,
    subscriptionsOnlyMonthlyPaise,
    fixedBillsMonthlyPaise,
    paidThisMonthPaise,
    upcomingThisMonthPaise,
    budgetSharePct:
      options.monthlyBudgetPaise > 0
        ? Math.round((combinedMonthlyPaise / options.monthlyBudgetPaise) * 1000) / 10
        : 0,
  };
}

/**
 * Anomaly & Leak Alert Engine:
 * Surfaces actionable smart insight cards for micro-spend leaks, unusual spending spikes,
 * category pace surges, recurring load, and unexcluded P2P/split transfers.
 */
export function detectAnomalyAndLeakAlerts(
  allTransactions: AnalyticsTxInput[],
  forecast: MonthlyForecastReport,
  recurring: RecurringSubscriptionsReport
): InsightAlert[] {
  const alerts: InsightAlert[] = [];
  const asOfDate = forecast.asOfDate;

  const rawDebits = allTransactions
    .filter((t) => t.direction === "debit" && t.transactionDate <= asOfDate)
    .sort((a, b) => a.transactionDate.localeCompare(b.transactionDate));

  const effectiveDebits = rawDebits
    .map((t) => ({ ...t, amountPaise: getEffectiveAmountPaise(t) }))
    .filter((t) => t.amountPaise > 0);

  const fixedKeys = new Set([
    ...forecast.fixedItems.map((f) => f.entityKey),
    ...recurring.items.map((r) => r.entityKey),
  ]);

  // 1. Micro-Spend Leak Detection (Chai/Snacks & small UPI debits <= ₹180: last 7d vs prior 7d)
  const last7Start = shiftIsoDate(asOfDate, -6);
  const prev7Start = shiftIsoDate(asOfDate, -13);
  const prev7End = shiftIsoDate(asOfDate, -7);

  const chaiRecent = effectiveDebits.filter(
    (t) =>
      t.category === "Morning Tea/Snacks" &&
      t.transactionDate >= last7Start &&
      t.transactionDate <= asOfDate
  );
  const chaiPrev = effectiveDebits.filter(
    (t) =>
      t.category === "Morning Tea/Snacks" &&
      t.transactionDate >= prev7Start &&
      t.transactionDate <= prev7End
  );

  const chaiRecentSum = chaiRecent.reduce((s, t) => s + t.amountPaise, 0);
  const chaiPrevSum = chaiPrev.reduce((s, t) => s + t.amountPaise, 0);

  if (chaiRecentSum >= 12000 && chaiRecent.length >= 2) {
    const pctChange =
      chaiPrevSum > 0
        ? Math.round(((chaiRecentSum - chaiPrevSum) / chaiPrevSum) * 100)
        : null;
    const monthlyPace = Math.round((chaiRecentSum / 7) * 30);

    if (pctChange === null || pctChange >= 15 || chaiRecent.length >= 4) {
      const trendClause =
        pctChange !== null && pctChange > 0
          ? `, up ${pctChange}% vs prior week`
          : ` across ${chaiRecent.length} quick UPI taps`;
      alerts.push({
        id: "leak-chai-snacks",
        type: "micro_spend_leak",
        severity: pctChange !== null && pctChange >= 25 ? "warning" : "info",
        title: "Chai & Snack Micro-Spend Leak",
        headline: `Chai/Snack micro-spends totaled ${formatINR(chaiRecentSum)} this week${trendClause}`,
        detail: `At this pace, small cafe & tapri UPI spends will reach ~${formatINR(
          monthlyPace
        )}/mo. Try trimming 30% in the What-If Simulator.`,
        metricBadge:
          pctChange !== null && pctChange > 0
            ? `+${pctChange}% WoW`
            : `${formatINR(monthlyPace)}/mo pace`,
        category: "Morning Tea/Snacks",
        actionLabel: "Inspect Chai/Snacks",
        actionTarget: "ledger_category",
      });
    }
  } else {
    // Fallback general micro-spend leak across all categories (<= ₹150)
    const microRecent = effectiveDebits.filter(
      (t) =>
        !fixedKeys.has(entityKeyFor(t)) &&
        t.amountPaise <= 15000 &&
        t.transactionDate >= last7Start
    );
    const microPrev = effectiveDebits.filter(
      (t) =>
        !fixedKeys.has(entityKeyFor(t)) &&
        t.amountPaise <= 15000 &&
        t.transactionDate >= prev7Start &&
        t.transactionDate <= prev7End
    );
    const microRecentSum = microRecent.reduce((s, t) => s + t.amountPaise, 0);
    const microPrevSum = microPrev.reduce((s, t) => s + t.amountPaise, 0);
    if (microRecentSum >= 25000 && microRecent.length >= 5) {
      const pct =
        microPrevSum > 0
          ? Math.round(((microRecentSum - microPrevSum) / microPrevSum) * 100)
          : null;
      alerts.push({
        id: "leak-general-micro",
        type: "micro_spend_leak",
        severity: "warning",
        title: "Small-Ticket UPI Leak",
        headline: `${microRecent.length} small UPI spends (≤₹150) totaled ${formatINR(
          microRecentSum
        )} this week${pct && pct > 0 ? `, up ${pct}%` : ""}`,
        detail: `Frequent micro-transactions quietly add up to ~${formatINR(
          Math.round((microRecentSum / 7) * 30)
        )}/mo.`,
        metricBadge: pct && pct > 0 ? `+${pct}% WoW` : `${microRecent.length} taps`,
        actionLabel: "Simulate Cuts",
        actionTarget: "simulator",
      });
    }
  }

  // 2. Unusual Category / Single-Transaction Spike Detector (last 14 days, non-fixed)
  const recent14Start = shiftIsoDate(asOfDate, -13);
  const variableAll = effectiveDebits.filter((t) => !fixedKeys.has(entityKeyFor(t)));
  const overallVarMedian =
    variableAll.length > 0 ? median(variableAll.map((t) => t.amountPaise)) : 0;

  const recentVariable = variableAll.filter((t) => t.transactionDate >= recent14Start);
  let topSpike: {
    tx: AnalyticsTxInput;
    ratio: number;
    baselinePaise: number;
  } | null = null;

  for (const tx of recentVariable) {
    if (tx.amountPaise < 100000) continue; // Only flag spikes >= ₹1,000
    const sameCatPeers = variableAll.filter(
      (p) => p.category === tx.category && p.id !== tx.id
    );
    const catBaseline =
      sameCatPeers.length > 0
        ? median(sameCatPeers.map((p) => p.amountPaise))
        : overallVarMedian;

    const baseline = Math.max(catBaseline, overallVarMedian, 10000);
    const ratio = tx.amountPaise / baseline;

    // Flag if >= 1.3× category baseline (when >= ₹2,000) OR >= 2.2× baseline
    const qualifies =
      ratio >= 2.2 || (tx.amountPaise >= 200000 && ratio >= 1.25);
    if (qualifies && (!topSpike || tx.amountPaise > topSpike.tx.amountPaise)) {
      topSpike = { tx, ratio, baselinePaise: Math.round(baseline) };
    }
  }

  if (topSpike) {
    const { tx, ratio, baselinePaise } = topSpike;
    const dayName = DAY_NAMES[tx.dayOfWeek] ?? "recent day";
    const multText = `${Math.round(ratio * 10) / 10}×`;
    alerts.push({
      id: `spike-${tx.id}`,
      type: "spending_spike",
      severity: tx.amountPaise >= 250000 ? "critical" : "warning",
      title: "Unusual Spending Spike",
      headline: `Unusual ${formatINR(tx.amountPaise)} spike in ${tx.category} on ${dayName}`,
      detail: `${tx.merchantName || tx.vpa || "Merchant"} on ${
        tx.transactionDate
      } is ${multText} your typical ${formatINR(baselinePaise)} ticket.`,
      metricBadge: `${multText} spike`,
      category: tx.category,
      vpa: tx.vpa,
      actionLabel: `Review ${tx.category.split(" ")[0]}`,
      actionTarget: "ledger_category",
    });
  }

  // 3. Personal Transfer / Split Bill Forecast Skew Warning
  const skewCandidates = rawDebits.filter(
    (t) =>
      t.transactionDate.startsWith(forecast.targetMonth) &&
      (t.accountingMode ?? "personal") === "personal" &&
      !fixedKeys.has(entityKeyFor(t)) &&
      (t.category === "Personal Transfers" ||
        (t.category === "Food & Dining" && t.amountPaise >= 90000))
  );

  if (skewCandidates.length >= 2) {
    const skewSum = skewCandidates.reduce((s, t) => s + t.amountPaise, 0);
    alerts.push({
      id: "skew-personal-splits",
      type: "split_suggestion",
      severity: "tip",
      title: "Forecast Skew Check (P2P / Group Bills)",
      headline: `${skewCandidates.length} personal transfers or large group bills (${formatINR(
        skewSum
      )}) are included in your trend`,
      detail:
        "Mark non-personal transfers as Excluded or group dinners as Split (50%) in the Ledger so they don't inflate your 14-day burn rate.",
      metricBadge: `${formatINR(skewSum)} reviewable`,
      actionLabel: "Mark Split / Exclude",
      actionTarget: "ledger_splits",
    });
  }

  // 4. Recurring Subscriptions & Bills Load Alert
  if (recurring.items.length >= 3 && recurring.budgetSharePct >= 50) {
    alerts.push({
      id: "recurring-load",
      type: "recurring_load",
      severity: recurring.budgetSharePct >= 75 ? "warning" : "info",
      title: "Fixed Recurring Commitment Load",
      headline: `${recurring.items.length} detected 28–31 day bills & subscriptions total ${formatINR(
        recurring.combinedMonthlyPaise
      )}/mo`,
      detail: `Recurring obligations claim ${recurring.budgetSharePct}% of your ${formatINR(
        forecast.monthlyBudgetPaise
      )} target budget (${formatINR(recurring.subscriptionsOnlyMonthlyPaise)}/mo in subscriptions).`,
      metricBadge: `${recurring.budgetSharePct}% of budget`,
      actionLabel: "Open What-If Simulator",
      actionTarget: "simulator",
    });
  }

  // 5. Category Pace Surge vs Previous Month (variable categories)
  const prevMonth = forecast.previousMonth;
  const prevCatTotals = new Map<string, number>();
  for (const tx of variableAll) {
    if (tx.transactionDate.startsWith(prevMonth)) {
      prevCatTotals.set(
        tx.category,
        (prevCatTotals.get(tx.category) ?? 0) + tx.amountPaise
      );
    }
  }
  for (const vc of forecast.variableCategoryForecasts) {
    const prevTotal = prevCatTotals.get(vc.category) ?? 0;
    if (prevTotal < 40000) continue; // Skip tiny base
    if (vc.spentThisMonthPaise < 50000) continue;
    const surgePct = Math.round(
      ((vc.estimatedFullMonthPaise - prevTotal) / prevTotal) * 100
    );
    if (surgePct >= 30 && vc.estimatedFullMonthPaise - prevTotal >= 50000) {
      alerts.push({
        id: `surge-${vc.category}`,
        type: "category_surge",
        severity: surgePct >= 60 ? "warning" : "info",
        title: `${vc.category} Pace Surge`,
        headline: `${vc.category} is projected at ${formatINR(
          vc.estimatedFullMonthPaise
        )}, up ${surgePct}% vs ${forecast.previousMonthLabel}`,
        detail: `Already spent ${formatINR(vc.spentThisMonthPaise)} in ${
          forecast.targetMonthLabel
        } compared to ${formatINR(prevTotal)} across all of ${forecast.previousMonthLabel}.`,
        metricBadge: `+${surgePct}% pace`,
        category: vc.category,
        actionLabel: "Simulate Reduction",
        actionTarget: "simulator",
      });
      break;
    }
  }

  return alerts.slice(0, 5);
}

/**
 * Interactive 'What-If' Simulator Math Engine:
 * Computes updated projected EOM total AND steady-state monthly run-rate when the user
 * toggles off detected subscriptions/bills or reduces category variable budgets via sliders.
 */
export function simulateWhatIfForecast(
  input: WhatIfSimulationInput
): WhatIfSimulationResult {
  const { forecast, subscriptions, disabledSubscriptionKeys, categoryReductionsPct } =
    input;

  const disabledSet = new Set(disabledSubscriptionKeys);

  // 1. Subscription / Bill toggle savings
  let subscriptionEomSavingsPaise = 0;
  let subscriptionMonthlySavingsPaise = 0;

  for (const sub of subscriptions) {
    if (!disabledSet.has(sub.entityKey)) continue;
    subscriptionMonthlySavingsPaise += sub.monthlyAmountPaise;
    if (sub.statusInTargetMonth === "upcoming") {
      subscriptionEomSavingsPaise += sub.monthlyAmountPaise;
    }
  }

  // 2. Variable Category budget reduction slider savings
  let categoryRemainingSavingsPaise = 0;
  let categoryMonthlySavingsPaise = 0;

  const categories: WhatIfCategoryResult[] = forecast.variableCategoryForecasts.map(
    (vc) => {
      const rawPct = categoryReductionsPct[vc.category] ?? 0;
      const reductionPct = Math.max(0, Math.min(80, Math.round(rawPct)));
      const factor = 1 - reductionPct / 100;

      const simulatedRemainingPaise = Math.round(vc.projectedRemainingPaise * factor);
      const remainingSavingsPaise =
        vc.projectedRemainingPaise - simulatedRemainingPaise;

      // Full monthly steady-state impact if the reduction applies across the full month
      const simulatedFullMonthPaise = Math.round(vc.estimatedFullMonthPaise * factor);
      const monthlySavingsPaise =
        vc.estimatedFullMonthPaise - simulatedFullMonthPaise;

      categoryRemainingSavingsPaise += remainingSavingsPaise;
      categoryMonthlySavingsPaise += monthlySavingsPaise;

      return {
        category: vc.category,
        reductionPct,
        baselineFullMonthPaise: vc.estimatedFullMonthPaise,
        simulatedFullMonthPaise,
        baselineRemainingPaise: vc.projectedRemainingPaise,
        simulatedRemainingPaise,
        monthlySavingsPaise,
        remainingSavingsPaise,
      };
    }
  );

  const baselineEndOfMonthPaise = forecast.expectedEndOfMonthPaise;
  const eomSavingsPaise =
    subscriptionEomSavingsPaise + categoryRemainingSavingsPaise;
  const simulatedEndOfMonthPaise = Math.max(
    forecast.actualTotalSpentPaise,
    baselineEndOfMonthPaise - eomSavingsPaise
  );

  // Full monthly steady-state baseline = expected EOM (includes fixed paid + upcoming + full-month variable)
  const baselineMonthlyRunRatePaise = baselineEndOfMonthPaise;
  const monthlyRunRateSavingsPaise =
    subscriptionMonthlySavingsPaise + categoryMonthlySavingsPaise;
  const simulatedMonthlyRunRatePaise = Math.max(
    0,
    baselineMonthlyRunRatePaise - monthlyRunRateSavingsPaise
  );

  const budget = Math.max(forecast.monthlyBudgetPaise, 1);
  const simulatedEomBurnPctOfBudget =
    Math.round((simulatedEndOfMonthPaise / budget) * 1000) / 10;
  const simulatedRunRateBurnPctOfBudget =
    Math.round((simulatedMonthlyRunRatePaise / budget) * 1000) / 10;

  const simulatedStatus: WhatIfSimulationResult["simulatedStatus"] =
    simulatedRunRateBurnPctOfBudget <= 90
      ? "on_track"
      : simulatedRunRateBurnPctOfBudget <= 102
        ? "caution"
        : "over_budget";

  return {
    baselineEndOfMonthPaise,
    simulatedEndOfMonthPaise,
    eomSavingsPaise,

    baselineMonthlyRunRatePaise,
    simulatedMonthlyRunRatePaise,
    monthlyRunRateSavingsPaise,
    annualizedSavingsPaise: monthlyRunRateSavingsPaise * 12,

    subscriptionEomSavingsPaise,
    subscriptionMonthlySavingsPaise,
    categoryRemainingSavingsPaise,
    categoryMonthlySavingsPaise,

    simulatedEomBurnPctOfBudget,
    simulatedRunRateBurnPctOfBudget,
    simulatedStatus,
    categories,
  };
}
