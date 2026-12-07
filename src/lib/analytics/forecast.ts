import type { AccountingMode } from "@/db/schema";

export interface AnalyticsTxInput {
  id: string;
  amountPaise: number;
  direction: "debit" | "credit";
  transactionDate: string; // YYYY-MM-DD
  timeOfDayMinutes: number | null;
  dayOfWeek: number; // 0 (Sun)..6 (Sat)
  vpa: string | null;
  merchantName: string | null;
  category: string;
  subCategory: string | null;
  accountingMode?: AccountingMode | null;
}

export function getEffectiveAmountPaise(
  tx: Pick<AnalyticsTxInput, "amountPaise" | "accountingMode">
): number {
  if (tx.accountingMode === "excluded") return 0;
  if (tx.accountingMode === "split_50") return Math.round(tx.amountPaise / 2);
  return tx.amountPaise;
}

export interface VariableCategoryForecast {
  category: string;
  spentThisMonthPaise: number;
  lookbackDailyAvgPaise: number;
  projectedRemainingPaise: number;
  estimatedFullMonthPaise: number;
  shareOfVariablePct: number;
}

export interface DetectedFixedItem {
  entityKey: string;
  label: string;
  vpa: string | null;
  category: string;
  amountPaise: number;
  typicalDayOfMonth: number;
  status: "paid" | "upcoming";
  scheduledDay: number;
}

export interface TrajectoryPoint {
  day: number;
  dateLabel: string;
  actualCumulativePaise: number | null;
  forecastExpectedPaise: number | null;
  forecastBestCasePaise: number | null;
  forecastUpperBoundPaise: number | null;
  prevMonthCumulativePaise: number;
  budgetLinePaise: number;
  upcomingBills: string[];
}

export interface MonthlyForecastReport {
  targetMonth: string; // YYYY-MM
  targetMonthLabel: string;
  previousMonth: string; // YYYY-MM
  previousMonthLabel: string;
  asOfDate: string; // YYYY-MM-DD
  asOfDay: number;
  totalDaysInMonth: number;
  daysRemaining: number;
  monthlyBudgetPaise: number;

  // Actuals so far in targetMonth
  actualTotalSpentPaise: number;
  fixedPaidPaise: number;
  variableSpentPaise: number;
  prevMonthTotalPaise: number;
  prevMonthSameDayPaise: number;

  // Forecast projections
  fixedUpcomingPaise: number;
  projectedVariableRemainingPaise: number;
  expectedEndOfMonthPaise: number;
  bestCaseEndOfMonthPaise: number;
  upperBoundEndOfMonthPaise: number;
  confidenceScore: number; // 0..1

  // WMA rate telemetry
  weightedDailyVariablePaise: number;
  recent14DayAvgPaise: number;
  priorBaselineAvgPaise: number;
  last14WeightSharePct: number;
  lookbackDaysUsed: number;

  // Burn-rate gauge metrics
  actualBurnPctOfBudget: number;
  expectedBurnPctOfBudget: number;
  bestCaseBurnPctOfBudget: number;
  safeDailyAllowancePaise: number;
  burnRateStatus: "on_track" | "caution" | "over_budget";
  budgetCrossDay: number | null;

  // Fixed recurring breakdown
  fixedItems: DetectedFixedItem[];

  // Variable category projection breakdown (powers What-If Simulator)
  variableCategoryForecasts: VariableCategoryForecast[];

  // Split / Exclude adjustments applied in targetMonth
  excludedCount: number;
  excludedTotalPaise: number;
  splitCount: number;
  splitAdjustmentPaise: number;

  // Daily trajectory curve for Recharts
  trajectory: TrajectoryPoint[];
}

export interface HeatmapSlot {
  id: string;
  label: string;
  shortLabel: string;
  rangeLabel: string;
}

export interface HeatmapCell {
  dayOrder: number; // 0 (Mon) .. 6 (Sun)
  dayOfWeek: number; // 1 (Mon)..6 (Sat), 0 (Sun)
  dayLabel: string;
  slotId: string;
  slotLabel: string;
  totalPaise: number;
  count: number;
  avgPaise: number;
  topCategory: string | null;
  topMerchant: string | null;
  intensity: number; // 0..1
}

export interface SpendingHeatmapReport {
  slots: HeatmapSlot[];
  days: Array<{ dayOrder: number; dayOfWeek: number; label: string }>;
  cells: HeatmapCell[];
  maxCellPaise: number;
  timedTransactionCount: number;
  untimedTransactionCount: number;
  peakSpendCell: HeatmapCell | null;
  mostFrequentCell: HeatmapCell | null;
}

export const HEATMAP_SLOTS: HeatmapSlot[] = [
  { id: "early_morning", label: "Early Morning", shortLabel: "5–8 AM", rangeLabel: "5:00 AM – 8:00 AM" },
  { id: "morning", label: "Morning", shortLabel: "8–11 AM", rangeLabel: "8:00 AM – 11:00 AM" },
  { id: "lunch", label: "Midday / Lunch", shortLabel: "11–3 PM", rangeLabel: "11:00 AM – 3:00 PM" },
  { id: "afternoon", label: "Afternoon", shortLabel: "3–5 PM", rangeLabel: "3:00 PM – 5:00 PM" },
  { id: "evening", label: "Evening", shortLabel: "5–8 PM", rangeLabel: "5:00 PM – 8:00 PM" },
  { id: "night", label: "Night / Late", shortLabel: "8 PM+", rangeLabel: "8:00 PM – 5:00 AM" },
];

const HEATMAP_DAYS = [
  { dayOrder: 0, dayOfWeek: 1, label: "Mon" },
  { dayOrder: 1, dayOfWeek: 2, label: "Tue" },
  { dayOrder: 2, dayOfWeek: 3, label: "Wed" },
  { dayOrder: 3, dayOfWeek: 4, label: "Thu" },
  { dayOrder: 4, dayOfWeek: 5, label: "Fri" },
  { dayOrder: 5, dayOfWeek: 6, label: "Sat" },
  { dayOrder: 6, dayOfWeek: 0, label: "Sun" },
];

const FIXED_ELIGIBLE_CATEGORIES = new Set([
  "Rent & Housing",
  "Bills & Utilities",
  "Entertainment & Subscriptions",
  "Investments & Savings",
]);

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function getPreviousMonth(yyyyMm: string): string {
  const [y, m] = yyyyMm.split("-").map(Number);
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${pad2(m - 1)}`;
}

function formatMonthLabel(yyyyMm: string): string {
  const [y, m] = yyyyMm.split("-").map(Number);
  return `${MONTH_SHORT[(m - 1) % 12]} ${y}`;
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

const DISCRETIONARY_VARIABLE_CATEGORIES = new Set([
  "Food & Dining",
  "Morning Tea/Snacks",
  "Groceries & Essentials",
  "Shopping & Retail",
  "Travel & Hospitality",
  "Commute & Transport",
]);

function isFixedRecurringEntity(txs: AnalyticsTxInput[]): boolean {
  if (txs.length === 0) return false;

  const byMonth = new Map<string, AnalyticsTxInput[]>();
  for (const tx of txs) {
    const ym = tx.transactionDate.slice(0, 7);
    const list = byMonth.get(ym) ?? [];
    list.push(tx);
    byMonth.set(ym, list);
  }

  const distinctMonths = byMonth.size;
  const maxPerMonth = Math.max(...[...byMonth.values()].map((l) => l.length));
  const avgPerMonth = txs.length / distinctMonths;

  // Daily/weekly habits (e.g. daily chai, frequent auto) are variable, not fixed monthly bills
  if (avgPerMonth > 1.8 || maxPerMonth > 2) return false;

  const amounts = txs.map((t) => t.amountPaise);
  const medAmt = median(amounts);
  const spreadRatio =
    (Math.max(...amounts) - Math.min(...amounts)) / Math.max(medAmt, 1);

  const daysOfMonth = txs.map((t) => parseInt(t.transactionDate.slice(8, 10), 10));
  const daySpread = Math.max(...daysOfMonth) - Math.min(...daysOfMonth);

  const primaryCat = txs[0].category;
  const subCat = (txs[0].subCategory ?? "").toLowerCase();
  const isLaundryOrOneOff = /laundry|iron|personal care|movie|ticket/.test(subCat);

  // Rule A: Seen across >= 2 distinct months with tight amount & billing-date consistency
  if (distinctMonths >= 2 && medAmt >= 9900) {
    if (DISCRETIONARY_VARIABLE_CATEGORIES.has(primaryCat)) {
      // Only treat discretionary categories as fixed if exact same subscription amount on ~same day of month
      if (spreadRatio <= 0.02 && daySpread <= 4) {
        return true;
      }
      return false;
    }
    if (spreadRatio <= 0.15 && daySpread <= 6) {
      return true;
    }
  }

  // Rule B: Monthly fixed-bill category (Rent, Utilities, OTT Subscription, SIP) appearing once/month
  if (
    FIXED_ELIGIBLE_CATEGORIES.has(primaryCat) &&
    !isLaundryOrOneOff &&
    maxPerMonth === 1 &&
    medAmt >= 9900
  ) {
    return true;
  }

  return false;
}

/**
 * Recency weights giving markedly higher weight to the last 14 days:
 *   age 0..6 days  -> weight 3.0
 *   age 7..13 days -> weight 2.0
 *   age 14+ days   -> weight 0.75
 */
export function weightForAgeDays(ageDays: number): number {
  if (ageDays < 7) return 3.0;
  if (ageDays < 14) return 2.0;
  return 0.75;
}

export function computeMonthlyForecast(
  allTransactions: AnalyticsTxInput[],
  options: {
    targetMonth?: string;
    asOfDate?: string;
    monthlyBudgetPaise: number;
  }
): MonthlyForecastReport {
  const rawDebits = allTransactions
    .filter((t) => t.direction === "debit")
    .sort((a, b) => a.transactionDate.localeCompare(b.transactionDate));

  // Normalize amounts using accountingMode (personal = 100%, split_50 = 50%, excluded = 0%)
  const debits = rawDebits
    .map((t) => ({
      ...t,
      amountPaise: getEffectiveAmountPaise(t),
    }))
    .filter((t) => t.amountPaise > 0);

  const latestDate =
    rawDebits.length > 0
      ? rawDebits[rawDebits.length - 1].transactionDate
      : new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);

  const targetMonth = options.targetMonth || latestDate.slice(0, 7);
  const previousMonth = getPreviousMonth(targetMonth);
  const [year, month] = targetMonth.split("-").map(Number);
  const [prevYear, prevMonthNum] = previousMonth.split("-").map(Number);
  const totalDaysInMonth = daysInMonth(year, month);
  const totalDaysInPrevMonth = daysInMonth(prevYear, prevMonthNum);

  const targetMonthDebits = debits.filter((t) =>
    t.transactionDate.startsWith(targetMonth)
  );
  const prevMonthDebits = debits.filter((t) =>
    t.transactionDate.startsWith(previousMonth)
  );

  // Determine active asOfDate inside targetMonth
  let asOfDate: string;
  if (options.asOfDate && options.asOfDate.startsWith(targetMonth)) {
    asOfDate = options.asOfDate;
  } else if (targetMonthDebits.length > 0) {
    const latestInTarget = targetMonthDebits[targetMonthDebits.length - 1].transactionDate;
    // If inspecting an older completed month before the latest transaction month, treat it as completed
    asOfDate =
      targetMonth < latestDate.slice(0, 7)
        ? `${targetMonth}-${pad2(totalDaysInMonth)}`
        : latestInTarget;
  } else {
    asOfDate = `${targetMonth}-01`;
  }

  const asOfDay = parseInt(asOfDate.slice(8, 10), 10);
  const daysRemaining = Math.max(0, totalDaysInMonth - asOfDay);

  // Track split / exclude savings in targetMonth up to asOfDate
  let excludedCount = 0;
  let excludedTotalPaise = 0;
  let splitCount = 0;
  let splitAdjustmentPaise = 0;
  for (const tx of rawDebits) {
    if (!tx.transactionDate.startsWith(targetMonth) || tx.transactionDate > asOfDate) {
      continue;
    }
    if (tx.accountingMode === "excluded") {
      excludedCount++;
      excludedTotalPaise += tx.amountPaise;
    } else if (tx.accountingMode === "split_50") {
      splitCount++;
      splitAdjustmentPaise += tx.amountPaise - Math.round(tx.amountPaise / 2);
    }
  }

  // 1. Group by entity & separate recurring fixed commitments vs. variable spending
  const entityMap = new Map<string, AnalyticsTxInput[]>();
  for (const tx of debits) {
    const key = entityKeyFor(tx);
    const list = entityMap.get(key) ?? [];
    list.push(tx);
    entityMap.set(key, list);
  }

  const fixedEntityKeys = new Set<string>();
  const fixedItems: DetectedFixedItem[] = [];

  for (const [key, txs] of entityMap.entries()) {
    if (!isFixedRecurringEntity(txs)) continue;
    fixedEntityKeys.add(key);

    const paidThisMonth = txs.filter(
      (t) => t.transactionDate.startsWith(targetMonth) && t.transactionDate <= asOfDate
    );
    const inPrevMonths = txs.filter((t) => t.transactionDate < `${targetMonth}-01`);

    const days = txs.map((t) => parseInt(t.transactionDate.slice(8, 10), 10));
    const typicalDay = Math.min(Math.round(median(days)), totalDaysInMonth);
    const latestTx = txs[txs.length - 1];

    if (paidThisMonth.length > 0) {
      const paidSum = paidThisMonth.reduce((s, t) => s + t.amountPaise, 0);
      const paidDay = parseInt(paidThisMonth[0].transactionDate.slice(8, 10), 10);
      fixedItems.push({
        entityKey: key,
        label: latestTx.merchantName || latestTx.vpa || latestTx.category,
        vpa: latestTx.vpa,
        category: latestTx.category,
        amountPaise: paidSum,
        typicalDayOfMonth: typicalDay,
        status: "paid",
        scheduledDay: paidDay,
      });
    } else if (inPrevMonths.length > 0 && daysRemaining > 0) {
      // Recurring fixed bill from previous month(s) not yet paid in targetMonth
      const expectedAmt = Math.round(median(inPrevMonths.map((t) => t.amountPaise)));
      const scheduledDay =
        typicalDay > asOfDay
          ? typicalDay
          : Math.min(asOfDay + 2, totalDaysInMonth);
      fixedItems.push({
        entityKey: key,
        label: latestTx.merchantName || latestTx.vpa || latestTx.category,
        vpa: latestTx.vpa,
        category: latestTx.category,
        amountPaise: expectedAmt,
        typicalDayOfMonth: typicalDay,
        status: "upcoming",
        scheduledDay,
      });
    }
  }

  fixedItems.sort((a, b) => a.scheduledDay - b.scheduledDay);

  // Totals so far in targetMonth
  let fixedPaidPaise = 0;
  let variableSpentPaise = 0;
  for (const tx of targetMonthDebits) {
    if (tx.transactionDate > asOfDate) continue;
    if (fixedEntityKeys.has(entityKeyFor(tx))) {
      fixedPaidPaise += tx.amountPaise;
    } else {
      variableSpentPaise += tx.amountPaise;
    }
  }
  const actualTotalSpentPaise = fixedPaidPaise + variableSpentPaise;

  const fixedUpcomingPaise = fixedItems
    .filter((f) => f.status === "upcoming")
    .reduce((s, f) => s + f.amountPaise, 0);

  // 2. Build continuous daily variable-spend lookback series ending at asOfDate (up to 35 days)
  const earliestDebitDate = debits.length > 0 ? debits[0].transactionDate : asOfDate;
  const variableByDate = new Map<string, number>();
  for (const tx of debits) {
    if (tx.transactionDate > asOfDate) continue;
    if (fixedEntityKeys.has(entityKeyFor(tx))) continue;
    variableByDate.set(
      tx.transactionDate,
      (variableByDate.get(tx.transactionDate) ?? 0) + tx.amountPaise
    );
  }

  const dailyWindow: Array<{ date: string; ageDays: number; amountPaise: number; weight: number }> = [];
  for (let age = 0; age < 35; age++) {
    const dStr = shiftIsoDate(asOfDate, -age);
    if (age > 0 && dStr < earliestDebitDate) break;
    dailyWindow.push({
      date: dStr,
      ageDays: age,
      amountPaise: variableByDate.get(dStr) ?? 0,
      weight: weightForAgeDays(age),
    });
  }

  let totalWeight = 0;
  let weightedSum = 0;
  let last14Weight = 0;
  let last14Sum = 0;
  let last14Count = 0;
  let priorSum = 0;
  let priorCount = 0;

  for (const d of dailyWindow) {
    totalWeight += d.weight;
    weightedSum += d.amountPaise * d.weight;
    if (d.ageDays < 14) {
      last14Weight += d.weight;
      last14Sum += d.amountPaise;
      last14Count++;
    } else {
      priorSum += d.amountPaise;
      priorCount++;
    }
  }

  const weightedDailyVariablePaise =
    totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;
  const recent14DayAvgPaise =
    last14Count > 0 ? Math.round(last14Sum / last14Count) : 0;
  const priorBaselineAvgPaise =
    priorCount > 0 ? Math.round(priorSum / priorCount) : recent14DayAvgPaise;
  const last14WeightSharePct =
    totalWeight > 0 ? Math.round((last14Weight / totalWeight) * 100) : 100;

  // Weighted variance of daily variable spend for confidence range
  const weightedVariance =
    totalWeight > 0
      ? dailyWindow.reduce(
          (acc, d) =>
            acc + d.weight * (d.amountPaise - weightedDailyVariablePaise) ** 2,
          0
        ) / totalWeight
      : 0;
  const weightedStdDevPaise = Math.sqrt(weightedVariance);

  const projectedVariableRemainingPaise = Math.round(
    weightedDailyVariablePaise * daysRemaining
  );
  const expectedEndOfMonthPaise =
    actualTotalSpentPaise + fixedUpcomingPaise + projectedVariableRemainingPaise;

  // Per-category variable projections (for What-If Simulator sliders)
  const lookbackStartDate =
    dailyWindow.length > 0 ? dailyWindow[dailyWindow.length - 1].date : asOfDate;
  const catWeightedSum = new Map<string, number>();
  const catSpentThisMonth = new Map<string, number>();
  const weightByDate = new Map(dailyWindow.map((d) => [d.date, d.weight]));

  for (const tx of debits) {
    if (tx.transactionDate > asOfDate) continue;
    if (fixedEntityKeys.has(entityKeyFor(tx))) continue;
    if (tx.transactionDate.startsWith(targetMonth)) {
      catSpentThisMonth.set(
        tx.category,
        (catSpentThisMonth.get(tx.category) ?? 0) + tx.amountPaise
      );
    }
    if (tx.transactionDate >= lookbackStartDate) {
      const w = weightByDate.get(tx.transactionDate) ?? 1;
      catWeightedSum.set(
        tx.category,
        (catWeightedSum.get(tx.category) ?? 0) + tx.amountPaise * w
      );
    }
  }

  const allVarCategories = new Set([
    ...catWeightedSum.keys(),
    ...catSpentThisMonth.keys(),
  ]);
  const variableCategoryForecasts: VariableCategoryForecast[] = [];
  for (const cat of allVarCategories) {
    const wSum = catWeightedSum.get(cat) ?? 0;
    const dailyAvg = totalWeight > 0 ? Math.round(wSum / totalWeight) : 0;
    const spentThisMonth = catSpentThisMonth.get(cat) ?? 0;
    const projRemaining = Math.round(dailyAvg * daysRemaining);
    const estFullMonth = spentThisMonth + projRemaining;
    variableCategoryForecasts.push({
      category: cat,
      spentThisMonthPaise: spentThisMonth,
      lookbackDailyAvgPaise: dailyAvg,
      projectedRemainingPaise: projRemaining,
      estimatedFullMonthPaise: estFullMonth,
      shareOfVariablePct: 0,
    });
  }
  const totalVarFullMonth = variableCategoryForecasts.reduce(
    (s, c) => s + c.estimatedFullMonthPaise,
    0
  );
  for (const item of variableCategoryForecasts) {
    item.shareOfVariablePct =
      totalVarFullMonth > 0
        ? Math.round((item.estimatedFullMonthPaise / totalVarFullMonth) * 1000) / 10
        : 0;
  }
  variableCategoryForecasts.sort(
    (a, b) => b.estimatedFullMonthPaise - a.estimatedFullMonthPaise
  );

  // Calibrated confidence range around remaining variable spend
  const rawSpread = Math.round(
    weightedStdDevPaise * Math.sqrt(Math.max(daysRemaining, 1)) * 0.65
  );
  const minSpread = Math.round(projectedVariableRemainingPaise * 0.14);
  const maxSpread = Math.round(projectedVariableRemainingPaise * 0.42);
  const spreadPaise =
    daysRemaining === 0
      ? 0
      : Math.min(Math.max(rawSpread, minSpread), Math.max(maxSpread, minSpread));

  const bestCaseEndOfMonthPaise =
    daysRemaining === 0
      ? expectedEndOfMonthPaise
      : Math.max(
          actualTotalSpentPaise + fixedUpcomingPaise,
          expectedEndOfMonthPaise - spreadPaise
        );
  const upperBoundEndOfMonthPaise =
    daysRemaining === 0
      ? expectedEndOfMonthPaise
      : expectedEndOfMonthPaise + Math.round(spreadPaise * 1.15);

  const historyCoverage = Math.min(1, dailyWindow.length / 28);
  const monthProgress = asOfDay / totalDaysInMonth;
  const confidenceScore =
    daysRemaining === 0
      ? 1.0
      : Math.round((0.62 + 0.2 * historyCoverage + 0.14 * monthProgress) * 100) / 100;

  // 3. Build cumulative daily trajectory comparing targetMonth actual+forecast vs previousMonth & budget
  const actualByDay = new Map<number, number>();
  for (const tx of targetMonthDebits) {
    if (tx.transactionDate > asOfDate) continue;
    const d = parseInt(tx.transactionDate.slice(8, 10), 10);
    actualByDay.set(d, (actualByDay.get(d) ?? 0) + tx.amountPaise);
  }

  const prevByDay = new Map<number, number>();
  for (const tx of prevMonthDebits) {
    const d = parseInt(tx.transactionDate.slice(8, 10), 10);
    prevByDay.set(d, (prevByDay.get(d) ?? 0) + tx.amountPaise);
  }

  const upcomingByDay = new Map<number, DetectedFixedItem[]>();
  for (const item of fixedItems) {
    if (item.status !== "upcoming") continue;
    const list = upcomingByDay.get(item.scheduledDay) ?? [];
    list.push(item);
    upcomingByDay.set(item.scheduledDay, list);
  }

  const bestDailySlope =
    daysRemaining > 0
      ? Math.max(
          0,
          (bestCaseEndOfMonthPaise - actualTotalSpentPaise - fixedUpcomingPaise) /
            daysRemaining
        )
      : 0;
  const upperDailySlope =
    daysRemaining > 0
      ? Math.max(
          weightedDailyVariablePaise,
          (upperBoundEndOfMonthPaise - actualTotalSpentPaise - fixedUpcomingPaise) /
            daysRemaining
        )
      : 0;

  const trajectory: TrajectoryPoint[] = [];
  let runningActual = 0;
  let runningPrev = 0;
  let runningForecast = 0;
  let runningBest = 0;
  let runningUpper = 0;
  let prevMonthSameDayPaise = 0;
  let budgetCrossDay: number | null = null;

  for (let day = 1; day <= totalDaysInMonth; day++) {
    if (day <= totalDaysInPrevMonth) {
      runningPrev += prevByDay.get(day) ?? 0;
    }
    if (day === Math.min(asOfDay, totalDaysInPrevMonth)) {
      prevMonthSameDayPaise = runningPrev;
    }

    const upcomingToday = upcomingByDay.get(day) ?? [];
    const upcomingTodaySum = upcomingToday.reduce((s, b) => s + b.amountPaise, 0);

    if (day <= asOfDay) {
      runningActual += actualByDay.get(day) ?? 0;
      if (day === asOfDay) {
        runningForecast = runningActual;
        runningBest = runningActual;
        runningUpper = runningActual;
      }
      if (budgetCrossDay === null && runningActual > options.monthlyBudgetPaise) {
        budgetCrossDay = day;
      }

      trajectory.push({
        day,
        dateLabel: `${MONTH_SHORT[(month - 1) % 12]} ${day}`,
        actualCumulativePaise: runningActual,
        forecastExpectedPaise: day === asOfDay ? runningActual : null,
        forecastBestCasePaise: day === asOfDay ? runningActual : null,
        forecastUpperBoundPaise: day === asOfDay ? runningActual : null,
        prevMonthCumulativePaise: runningPrev,
        budgetLinePaise: options.monthlyBudgetPaise,
        upcomingBills: [],
      });
    } else {
      runningForecast += weightedDailyVariablePaise + upcomingTodaySum;
      runningBest += bestDailySlope + upcomingTodaySum;
      runningUpper += upperDailySlope + upcomingTodaySum;

      // Ensure final day aligns cleanly with rounded summary totals
      const expPoint =
        day === totalDaysInMonth
          ? expectedEndOfMonthPaise
          : Math.round(runningForecast);
      const bestPoint =
        day === totalDaysInMonth
          ? bestCaseEndOfMonthPaise
          : Math.round(runningBest);
      const upperPoint =
        day === totalDaysInMonth
          ? upperBoundEndOfMonthPaise
          : Math.round(runningUpper);

      if (budgetCrossDay === null && expPoint > options.monthlyBudgetPaise) {
        budgetCrossDay = day;
      }

      trajectory.push({
        day,
        dateLabel: `${MONTH_SHORT[(month - 1) % 12]} ${day}`,
        actualCumulativePaise: null,
        forecastExpectedPaise: expPoint,
        forecastBestCasePaise: bestPoint,
        forecastUpperBoundPaise: upperPoint,
        prevMonthCumulativePaise: runningPrev,
        budgetLinePaise: options.monthlyBudgetPaise,
        upcomingBills: upcomingToday.map((b) => b.label),
      });
    }
  }

  const budget = Math.max(options.monthlyBudgetPaise, 1);
  const actualBurnPctOfBudget = Math.round((actualTotalSpentPaise / budget) * 1000) / 10;
  const expectedBurnPctOfBudget = Math.round((expectedEndOfMonthPaise / budget) * 1000) / 10;
  const bestCaseBurnPctOfBudget = Math.round((bestCaseEndOfMonthPaise / budget) * 1000) / 10;

  const remainingBudgetForVariable = Math.max(
    0,
    options.monthlyBudgetPaise - actualTotalSpentPaise - fixedUpcomingPaise
  );
  const safeDailyAllowancePaise =
    daysRemaining > 0 ? Math.round(remainingBudgetForVariable / daysRemaining) : 0;

  const burnRateStatus: MonthlyForecastReport["burnRateStatus"] =
    expectedBurnPctOfBudget <= 90
      ? "on_track"
      : expectedBurnPctOfBudget <= 102
        ? "caution"
        : "over_budget";

  return {
    targetMonth,
    targetMonthLabel: formatMonthLabel(targetMonth),
    previousMonth,
    previousMonthLabel: formatMonthLabel(previousMonth),
    asOfDate,
    asOfDay,
    totalDaysInMonth,
    daysRemaining,
    monthlyBudgetPaise: options.monthlyBudgetPaise,

    actualTotalSpentPaise,
    fixedPaidPaise,
    variableSpentPaise,
    prevMonthTotalPaise: runningPrev,
    prevMonthSameDayPaise,

    fixedUpcomingPaise,
    projectedVariableRemainingPaise,
    expectedEndOfMonthPaise,
    bestCaseEndOfMonthPaise,
    upperBoundEndOfMonthPaise,
    confidenceScore,

    weightedDailyVariablePaise,
    recent14DayAvgPaise,
    priorBaselineAvgPaise,
    last14WeightSharePct,
    lookbackDaysUsed: dailyWindow.length,

    actualBurnPctOfBudget,
    expectedBurnPctOfBudget,
    bestCaseBurnPctOfBudget,
    safeDailyAllowancePaise,
    burnRateStatus,
    budgetCrossDay,

    fixedItems,
    variableCategoryForecasts,
    excludedCount,
    excludedTotalPaise,
    splitCount,
    splitAdjustmentPaise,
    trajectory,
  };
}

export function mapMinutesToHeatmapSlot(minutes: number): HeatmapSlot {
  const m = ((minutes % 1440) + 1440) % 1440;
  if (m >= 300 && m < 480) return HEATMAP_SLOTS[0]; // 5-8 AM
  if (m >= 480 && m < 660) return HEATMAP_SLOTS[1]; // 8-11 AM
  if (m >= 660 && m < 900) return HEATMAP_SLOTS[2]; // 11 AM-3 PM
  if (m >= 900 && m < 1020) return HEATMAP_SLOTS[3]; // 3-5 PM
  if (m >= 1020 && m < 1200) return HEATMAP_SLOTS[4]; // 5-8 PM
  return HEATMAP_SLOTS[5]; // 8 PM-5 AM
}

export function buildSpendingHeatmap(
  allTransactions: AnalyticsTxInput[]
): SpendingHeatmapReport {
  const debits = allTransactions
    .filter((t) => t.direction === "debit")
    .map((t) => ({ ...t, amountPaise: getEffectiveAmountPaise(t) }))
    .filter((t) => t.amountPaise > 0);
  let timedTransactionCount = 0;
  let untimedTransactionCount = 0;

  interface BucketAgg {
    totalPaise: number;
    count: number;
    categoryTotals: Map<string, number>;
    merchantTotals: Map<string, number>;
  }

  const buckets = new Map<string, BucketAgg>();

  for (const tx of debits) {
    if (tx.timeOfDayMinutes === null || tx.timeOfDayMinutes === undefined) {
      untimedTransactionCount++;
      continue;
    }
    timedTransactionCount++;
    const slot = mapMinutesToHeatmapSlot(tx.timeOfDayMinutes);
    const key = `${tx.dayOfWeek}:${slot.id}`;
    let agg = buckets.get(key);
    if (!agg) {
      agg = {
        totalPaise: 0,
        count: 0,
        categoryTotals: new Map(),
        merchantTotals: new Map(),
      };
      buckets.set(key, agg);
    }
    agg.totalPaise += tx.amountPaise;
    agg.count += 1;
    agg.categoryTotals.set(
      tx.category,
      (agg.categoryTotals.get(tx.category) ?? 0) + tx.amountPaise
    );
    const merchantLabel = tx.merchantName || tx.vpa || "Unknown";
    agg.merchantTotals.set(
      merchantLabel,
      (agg.merchantTotals.get(merchantLabel) ?? 0) + tx.amountPaise
    );
  }

  let maxCellPaise = 0;
  for (const agg of buckets.values()) {
    if (agg.totalPaise > maxCellPaise) maxCellPaise = agg.totalPaise;
  }

  const cells: HeatmapCell[] = [];
  let peakSpendCell: HeatmapCell | null = null;
  let mostFrequentCell: HeatmapCell | null = null;

  for (const dayInfo of HEATMAP_DAYS) {
    for (const slot of HEATMAP_SLOTS) {
      const agg = buckets.get(`${dayInfo.dayOfWeek}:${slot.id}`);
      const totalPaise = agg?.totalPaise ?? 0;
      const count = agg?.count ?? 0;

      let topCategory: string | null = null;
      let topMerchant: string | null = null;
      if (agg) {
        let bestCatVal = -1;
        for (const [cat, val] of agg.categoryTotals.entries()) {
          if (val > bestCatVal) {
            bestCatVal = val;
            topCategory = cat;
          }
        }
        let bestMerchVal = -1;
        for (const [merch, val] of agg.merchantTotals.entries()) {
          if (val > bestMerchVal) {
            bestMerchVal = val;
            topMerchant = merch;
          }
        }
      }

      // Square-root perceptual scaling so smaller daily habits remain visible beside huge dinner nights
      const intensity =
        maxCellPaise > 0 && totalPaise > 0
          ? Math.min(1, Math.round(Math.sqrt(totalPaise / maxCellPaise) * 100) / 100)
          : 0;

      const cell: HeatmapCell = {
        dayOrder: dayInfo.dayOrder,
        dayOfWeek: dayInfo.dayOfWeek,
        dayLabel: dayInfo.label,
        slotId: slot.id,
        slotLabel: slot.label,
        totalPaise,
        count,
        avgPaise: count > 0 ? Math.round(totalPaise / count) : 0,
        topCategory,
        topMerchant,
        intensity,
      };

      cells.push(cell);
      if (totalPaise > 0 && (!peakSpendCell || totalPaise > peakSpendCell.totalPaise)) {
        peakSpendCell = cell;
      }
      if (
        count > 0 &&
        (!mostFrequentCell ||
          count > mostFrequentCell.count ||
          (count === mostFrequentCell.count && totalPaise > mostFrequentCell.totalPaise))
      ) {
        mostFrequentCell = cell;
      }
    }
  }

  return {
    slots: HEATMAP_SLOTS,
    days: HEATMAP_DAYS,
    cells,
    maxCellPaise,
    timedTransactionCount,
    untimedTransactionCount,
    peakSpendCell,
    mostFrequentCell,
  };
}
