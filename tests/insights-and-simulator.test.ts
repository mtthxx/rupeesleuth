import { describe, it, expect } from "vitest";
import { createDatabase } from "@/db";
import { transactions } from "@/db/schema";
import { seedDatabase } from "@/db/seed-runner";
import {
  computeMonthlyForecast,
  getEffectiveAmountPaise,
  type AnalyticsTxInput,
} from "@/lib/analytics/forecast";
import {
  detectAnomalyAndLeakAlerts,
  detectRecurringSubscriptions,
  simulateWhatIfForecast,
} from "@/lib/analytics/insights";

async function loadSeededTxInputs(): Promise<AnalyticsTxInput[]> {
  const { db, sqlite } = createDatabase(":memory:");
  try {
    await seedDatabase(db);
    return db
      .select({
        id: transactions.id,
        amountPaise: transactions.amountPaise,
        direction: transactions.direction,
        transactionDate: transactions.transactionDate,
        timeOfDayMinutes: transactions.timeOfDayMinutes,
        dayOfWeek: transactions.dayOfWeek,
        vpa: transactions.vpa,
        merchantName: transactions.merchantName,
        category: transactions.category,
        subCategory: transactions.subCategory,
        accountingMode: transactions.accountingMode,
      })
      .from(transactions)
      .all();
  } finally {
    sqlite.close();
  }
}

describe("Recurring & Subscription Detector (28–31 Day Cycle)", () => {
  it("detects 28–31 day monthly subscriptions & bills and excludes daily/weekly habits", async () => {
    const txs = await loadSeededTxInputs();
    const report = detectRecurringSubscriptions(txs, {
      targetMonth: "2026-12",
      asOfDate: "2026-12-06",
      monthlyBudgetPaise: 5500000,
    });

    const detectedVpas = report.items.map((i) => i.vpa);

    // Every 28–31 day recurring bill/subscription from Oct/Nov/Dec must be detected
    expect(detectedVpas).toContain("rajesh.verma62@okhdfcbank"); // Rent (30d)
    expect(detectedVpas).toContain("sunita.devi74@ybl"); // Maid (30d)
    expect(detectedVpas).toContain("zerodha@hdfcbank"); // SIP (31d)
    expect(detectedVpas).toContain("bescom@okicici"); // Electricity (31d)
    expect(detectedVpas).toContain("airtel@ybl"); // Broadband (31d)
    expect(detectedVpas).toContain("netflix@hdfcbank"); // Netflix (31d)
    expect(detectedVpas).toContain("youtube@axisbank"); // YouTube Premium (31d)
    expect(detectedVpas).toContain("spotify@axisbank"); // Spotify (30d)

    // Daily tea, daily milk, weekly sabzi, and erratic quick commerce must NOT be detected
    expect(detectedVpas).not.toContain("ramesh.k98@okaxis");
    expect(detectedVpas).not.toContain("mahesh.p@ybl");
    expect(detectedVpas).not.toContain("mohan.lal55@okicici");
    expect(detectedVpas).not.toContain("blinkit@icici");

    // Verify all detected cadences fall strictly within 28-31 days
    expect(report.items.every((i) => i.cadenceDays >= 28 && i.cadenceDays <= 31)).toBe(
      true
    );

    // Combined monthly & annualized math checks
    const expectedCombined = report.items.reduce(
      (s, i) => s + i.monthlyAmountPaise,
      0
    );
    expect(report.combinedMonthlyPaise).toBe(expectedCombined);
    expect(report.combinedAnnualizedPaise).toBe(expectedCombined * 12);
    expect(
      report.subscriptionsOnlyMonthlyPaise + report.fixedBillsMonthlyPaise
    ).toBe(report.combinedMonthlyPaise);
  });

  it("ignores non-monthly intervals (e.g., 7-day weekly or 14-day biweekly) and erratic amounts", () => {
    const synthetic: AnalyticsTxInput[] = [
      // 7-day weekly (must be rejected)
      {
        id: "w1",
        amountPaise: 50000,
        direction: "debit",
        transactionDate: "2026-11-01",
        timeOfDayMinutes: 600,
        dayOfWeek: 0,
        vpa: "weekly.club@ybl",
        merchantName: "Weekly Club",
        category: "Entertainment & Subscriptions",
        subCategory: null,
      },
      {
        id: "w2",
        amountPaise: 50000,
        direction: "debit",
        transactionDate: "2026-11-08",
        timeOfDayMinutes: 600,
        dayOfWeek: 0,
        vpa: "weekly.club@ybl",
        merchantName: "Weekly Club",
        category: "Entertainment & Subscriptions",
        subCategory: null,
      },
      // 30-day cycle but erratic amounts (₹300 vs ₹1,200 -> rejected)
      {
        id: "e1",
        amountPaise: 30000,
        direction: "debit",
        transactionDate: "2026-10-10",
        timeOfDayMinutes: 600,
        dayOfWeek: 6,
        vpa: "erratic.shop@okaxis",
        merchantName: "Erratic Shop",
        category: "Shopping & Retail",
        subCategory: null,
      },
      {
        id: "e2",
        amountPaise: 120000,
        direction: "debit",
        transactionDate: "2026-11-09",
        timeOfDayMinutes: 600,
        dayOfWeek: 1,
        vpa: "erratic.shop@okaxis",
        merchantName: "Erratic Shop",
        category: "Shopping & Retail",
        subCategory: null,
      },
      // Valid 29-day cycle consistent ₹499 subscription (must be detected)
      {
        id: "s1",
        amountPaise: 49900,
        direction: "debit",
        transactionDate: "2026-11-05",
        timeOfDayMinutes: 600,
        dayOfWeek: 4,
        vpa: "gym.pass@okicici",
        merchantName: "FitPass Monthly",
        category: "Health & Wellness",
        subCategory: "Gym",
      },
      {
        id: "s2",
        amountPaise: 49900,
        direction: "debit",
        transactionDate: "2026-12-04",
        timeOfDayMinutes: 600,
        dayOfWeek: 5,
        vpa: "gym.pass@okicici",
        merchantName: "FitPass Monthly",
        category: "Health & Wellness",
        subCategory: "Gym",
      },
    ];

    const report = detectRecurringSubscriptions(synthetic, {
      targetMonth: "2026-12",
      asOfDate: "2026-12-06",
      monthlyBudgetPaise: 5000000,
    });

    expect(report.items).toHaveLength(1);
    expect(report.items[0].vpa).toBe("gym.pass@okicici");
    expect(report.items[0].cadenceDays).toBe(29);
    expect(report.combinedMonthlyPaise).toBe(49900);
  });
});

describe("Anomaly & Leak Alerts", () => {
  it("surfaces Chai/Snack micro-spend leak, Saturday ₹3,200 Shopping spike, and P2P skew alerts", async () => {
    const txs = await loadSeededTxInputs();
    const forecast = computeMonthlyForecast(txs, {
      targetMonth: "2026-12",
      monthlyBudgetPaise: 5500000,
    });
    const recurring = detectRecurringSubscriptions(txs, {
      targetMonth: forecast.targetMonth,
      asOfDate: forecast.asOfDate,
      monthlyBudgetPaise: 5500000,
    });

    const alerts = detectAnomalyAndLeakAlerts(txs, forecast, recurring);
    const types = alerts.map((a) => a.type);

    expect(types).toContain("micro_spend_leak");
    expect(types).toContain("spending_spike");
    expect(types).toContain("split_suggestion");
    expect(types).toContain("recurring_load");

    const spike = alerts.find((a) => a.type === "spending_spike");
    expect(spike?.headline).toContain("₹3,200");
    expect(spike?.headline).toContain("Shopping & Retail");
    expect(spike?.headline).toContain("Saturday");

    const leak = alerts.find((a) => a.type === "micro_spend_leak");
    expect(leak?.headline).toContain("Chai/Snack");
  });
});

describe("Split (50%) & Exclude (0%) Accounting Forecast Impact", () => {
  it("excludes non-personal transfers and halves 50% split bills without skewing monthly forecast", async () => {
    const baseTxs = await loadSeededTxInputs();

    expect(getEffectiveAmountPaise({ amountPaise: 125000, accountingMode: "personal" })).toBe(125000);
    expect(getEffectiveAmountPaise({ amountPaise: 125000, accountingMode: "split_50" })).toBe(62500);
    expect(getEffectiveAmountPaise({ amountPaise: 125000, accountingMode: "excluded" })).toBe(0);

    const baseline = computeMonthlyForecast(baseTxs, {
      targetMonth: "2026-12",
      monthlyBudgetPaise: 5500000,
    });

    // Mark Arjun Kapoor ₹1,250 transfer as Excluded and Swiggy ₹920 dinner as Split (50%)
    const adjustedTxs = baseTxs.map((tx) => {
      if (tx.vpa === "arjun.kapoor@okaxis") {
        return { ...tx, accountingMode: "excluded" as const };
      }
      if (tx.vpa === "swiggyupi@axisbank" && tx.amountPaise === 92000) {
        return { ...tx, accountingMode: "split_50" as const };
      }
      return tx;
    });

    const adjusted = computeMonthlyForecast(adjustedTxs, {
      targetMonth: "2026-12",
      monthlyBudgetPaise: 5500000,
    });

    expect(adjusted.excludedCount).toBe(1);
    expect(adjusted.excludedTotalPaise).toBe(125000);
    expect(adjusted.splitCount).toBe(1);
    expect(adjusted.splitAdjustmentPaise).toBe(46000);

    // Exact actual spend reduction: ₹1,250 + ₹460 = ₹1,710 (171,000 paise)
    expect(baseline.actualTotalSpentPaise - adjusted.actualTotalSpentPaise).toBe(
      171000
    );

    // Both the 14-day WMA daily rate AND projected end-of-month total must strictly drop
    expect(adjusted.weightedDailyVariablePaise).toBeLessThan(
      baseline.weightedDailyVariablePaise
    );
    expect(adjusted.expectedEndOfMonthPaise).toBeLessThan(
      baseline.expectedEndOfMonthPaise - 171000
    );
  });
});

describe("Interactive What-If Simulator Math", () => {
  it("projects exact savings when toggling off subscriptions and reducing category sliders", async () => {
    const txs = await loadSeededTxInputs();
    const forecast = computeMonthlyForecast(txs, {
      targetMonth: "2026-12",
      monthlyBudgetPaise: 5500000,
    });
    const recurring = detectRecurringSubscriptions(txs, {
      targetMonth: forecast.targetMonth,
      asOfDate: forecast.asOfDate,
      monthlyBudgetPaise: 5500000,
    });

    // Baseline simulation with no changes must equal baseline forecast
    const unchanged = simulateWhatIfForecast({
      forecast,
      subscriptions: recurring.items,
      disabledSubscriptionKeys: [],
      categoryReductionsPct: {},
    });
    expect(unchanged.simulatedEndOfMonthPaise).toBe(forecast.expectedEndOfMonthPaise);
    expect(unchanged.monthlyRunRateSavingsPaise).toBe(0);

    // Toggle off Netflix (upcoming, ₹649), YouTube Premium (upcoming, ₹149), and Spotify (paid, ₹119)
    // AND cut Food & Dining by 40% and Morning Tea/Snacks by 50%
    const simulated = simulateWhatIfForecast({
      forecast,
      subscriptions: recurring.items,
      disabledSubscriptionKeys: [
        "netflix@hdfcbank",
        "youtube@axisbank",
        "spotify@axisbank",
      ],
      categoryReductionsPct: {
        "Food & Dining": 40,
        "Morning Tea/Snacks": 50,
      },
    });

    // Monthly subscription savings = ₹649 + ₹149 + ₹119 = ₹917 (91,700 paise)
    expect(simulated.subscriptionMonthlySavingsPaise).toBe(91700);
    // Current-month EOM subscription savings = upcoming only (₹649 + ₹149 = ₹798 = 79,800 paise)
    expect(simulated.subscriptionEomSavingsPaise).toBe(79800);

    // Category slider savings must be strictly positive and match summed category reductions
    const foodRow = simulated.categories.find((c) => c.category === "Food & Dining");
    const teaRow = simulated.categories.find((c) => c.category === "Morning Tea/Snacks");
    expect(foodRow?.reductionPct).toBe(40);
    expect(teaRow?.reductionPct).toBe(50);
    expect(simulated.categoryMonthlySavingsPaise).toBe(
      (foodRow?.monthlySavingsPaise ?? 0) + (teaRow?.monthlySavingsPaise ?? 0)
    );

    // Totals & annualization
    expect(simulated.monthlyRunRateSavingsPaise).toBe(
      simulated.subscriptionMonthlySavingsPaise + simulated.categoryMonthlySavingsPaise
    );
    expect(simulated.annualizedSavingsPaise).toBe(
      simulated.monthlyRunRateSavingsPaise * 12
    );
    expect(simulated.simulatedMonthlyRunRatePaise).toBe(
      simulated.baselineMonthlyRunRatePaise - simulated.monthlyRunRateSavingsPaise
    );
    expect(simulated.simulatedEndOfMonthPaise).toBeGreaterThanOrEqual(
      forecast.actualTotalSpentPaise
    );
    expect(simulated.simulatedRunRateBurnPctOfBudget).toBeLessThan(
      forecast.expectedBurnPctOfBudget
    );
  });
});
