import { describe, it, expect } from "vitest";
import { createDatabase } from "@/db";
import { transactions } from "@/db/schema";
import { seedDatabase } from "@/db/seed-runner";
import {
  buildSpendingHeatmap,
  computeMonthlyForecast,
  mapMinutesToHeatmapSlot,
  weightForAgeDays,
  type AnalyticsTxInput,
} from "@/lib/analytics/forecast";

describe("Trend-Based Monthly Forecast Engine", () => {
  it("gives significantly higher weight to the last 14 days in WMA projection", () => {
    expect(weightForAgeDays(0)).toBeGreaterThan(weightForAgeDays(10));
    expect(weightForAgeDays(10)).toBeGreaterThan(weightForAgeDays(20));

    // Synthetic history: Nov 10–25 = ₹100/day, Nov 26–Dec 9 (last 14 days) = ₹1,000/day
    const txs: AnalyticsTxInput[] = [];
    for (let day = 10; day <= 30; day++) {
      const date = `2026-11-${String(day).padStart(2, "0")}`;
      const amt = day >= 26 ? 100000 : 10000;
      txs.push({
        id: `nov-${day}`,
        amountPaise: amt,
        direction: "debit",
        transactionDate: date,
        timeOfDayMinutes: 780,
        dayOfWeek: 3,
        vpa: `merchant${day}@ybl`,
        merchantName: `Shop ${day}`,
        category: "Food & Dining",
        subCategory: null,
      });
    }
    for (let day = 1; day <= 9; day++) {
      txs.push({
        id: `dec-${day}`,
        amountPaise: 100000, // ₹1,000/day
        direction: "debit",
        transactionDate: `2026-12-0${day}`,
        timeOfDayMinutes: 780,
        dayOfWeek: 3,
        vpa: `decshop${day}@ybl`,
        merchantName: `Dec Shop ${day}`,
        category: "Food & Dining",
        subCategory: null,
      });
    }

    const report = computeMonthlyForecast(txs, {
      targetMonth: "2026-12",
      asOfDate: "2026-12-09",
      monthlyBudgetPaise: 3000000,
    });

    // Unweighted 30-day average would be ~₹520/day; 14-day WMA must strongly track ₹1,000/day
    expect(report.recent14DayAvgPaise).toBe(100000);
    expect(report.priorBaselineAvgPaise).toBe(10000);
    expect(report.last14WeightSharePct).toBeGreaterThanOrEqual(70);
    expect(report.weightedDailyVariablePaise).toBeGreaterThan(75000);

    // Confidence range ordering & trajectory continuity
    expect(report.bestCaseEndOfMonthPaise).toBeLessThanOrEqual(
      report.expectedEndOfMonthPaise
    );
    expect(report.expectedEndOfMonthPaise).toBeLessThanOrEqual(
      report.upperBoundEndOfMonthPaise
    );
    expect(report.trajectory).toHaveLength(31);
    const handoff = report.trajectory[report.asOfDay - 1];
    expect(handoff.actualCumulativePaise).toBe(handoff.forecastExpectedPaise);
    const lastDay = report.trajectory[30];
    expect(lastDay.forecastExpectedPaise).toBe(report.expectedEndOfMonthPaise);
    expect(lastDay.forecastBestCasePaise).toBe(report.bestCaseEndOfMonthPaise);
  });

  it("separates recurring fixed expenses (paid & upcoming) from variable daily spend on seeded UPI dataset", async () => {
    const { db, sqlite } = createDatabase(":memory:");
    try {
      await seedDatabase(db);
      const rows = db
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
        })
        .from(transactions)
        .all();

      const forecast = computeMonthlyForecast(rows, {
        targetMonth: "2026-12",
        monthlyBudgetPaise: 5500000,
      });

      expect(forecast.targetMonth).toBe("2026-12");
      expect(forecast.previousMonth).toBe("2026-11");
      expect(forecast.asOfDay).toBe(6);
      expect(forecast.daysRemaining).toBe(25);

      // Fixed paid in Dec: Rent (₹22k) + Maid (₹3.5k) + Spotify (₹119) = ₹25,619
      expect(forecast.fixedPaidPaise).toBe(2561900);

      // Upcoming fixed bills from Nov not yet paid in Dec: Zerodha SIP, BESCOM, Netflix, Airtel Fiber
      const upcomingVpas = forecast.fixedItems
        .filter((f) => f.status === "upcoming")
        .map((f) => f.vpa);
      expect(upcomingVpas).toContain("bescom@okicici");
      expect(upcomingVpas).toContain("netflix@hdfcbank");
      expect(upcomingVpas).toContain("airtel@ybl");
      expect(forecast.fixedUpcomingPaise).toBeGreaterThan(300000);

      // Daily ₹30 chai must NOT be treated as a fixed monthly bill
      const fixedVpas = forecast.fixedItems.map((f) => f.vpa);
      expect(fixedVpas).not.toContain("ramesh.k98@okaxis");

      // Expected EOM must include fixed paid + fixed upcoming + variable spent + projected variable
      expect(forecast.expectedEndOfMonthPaise).toBe(
        forecast.actualTotalSpentPaise +
          forecast.fixedUpcomingPaise +
          forecast.projectedVariableRemainingPaise
      );
      expect(forecast.bestCaseEndOfMonthPaise).toBeLessThan(
        forecast.expectedEndOfMonthPaise
      );
      expect(forecast.bestCaseEndOfMonthPaise).toBeGreaterThanOrEqual(
        forecast.actualTotalSpentPaise + forecast.fixedUpcomingPaise
      );
    } finally {
      sqlite.close();
    }
  });
});

describe("Day-of-Week & Time-of-Day Spending Heatmap", () => {
  it("maps IST minutes into time slots and aggregates peak & frequent habits", () => {
    expect(mapMinutesToHeatmapSlot(6 * 60 + 45).id).toBe("early_morning");
    expect(mapMinutesToHeatmapSlot(9 * 60 + 5).id).toBe("morning");
    expect(mapMinutesToHeatmapSlot(13 * 60 + 15).id).toBe("lunch");
    expect(mapMinutesToHeatmapSlot(15 * 60 + 40).id).toBe("afternoon");
    expect(mapMinutesToHeatmapSlot(18 * 60 + 20).id).toBe("evening");
    expect(mapMinutesToHeatmapSlot(21 * 60 + 30).id).toBe("night");
    expect(mapMinutesToHeatmapSlot(1 * 60 + 10).id).toBe("night");

    const sample: AnalyticsTxInput[] = [
      {
        id: "1",
        amountPaise: 3000,
        direction: "debit",
        transactionDate: "2026-12-01",
        timeOfDayMinutes: 545, // Tue 9:05 AM
        dayOfWeek: 2,
        vpa: "ramesh.k98@okaxis",
        merchantName: "Ramesh Kumar",
        category: "Morning Tea/Snacks",
        subCategory: null,
      },
      {
        id: "2",
        amountPaise: 3000,
        direction: "debit",
        transactionDate: "2026-12-08",
        timeOfDayMinutes: 550, // Tue 9:10 AM
        dayOfWeek: 2,
        vpa: "ramesh.k98@okaxis",
        merchantName: "Ramesh Kumar",
        category: "Morning Tea/Snacks",
        subCategory: null,
      },
      {
        id: "3",
        amountPaise: 125000,
        direction: "debit",
        transactionDate: "2026-12-04",
        timeOfDayMinutes: 22 * 60 + 15, // Fri 10:15 PM
        dayOfWeek: 5,
        vpa: "zomato@hdfcbank",
        merchantName: "Zomato",
        category: "Food & Dining",
        subCategory: null,
      },
      {
        id: "4",
        amountPaise: 2200000,
        direction: "debit",
        transactionDate: "2026-12-01",
        timeOfDayMinutes: null, // Untimed CSV row
        dayOfWeek: 2,
        vpa: "rajesh@okhdfcbank",
        merchantName: "Rajesh Verma",
        category: "Rent & Housing",
        subCategory: null,
      },
    ];

    const heatmap = buildSpendingHeatmap(sample);
    expect(heatmap.cells).toHaveLength(42); // 7 days x 6 slots
    expect(heatmap.timedTransactionCount).toBe(3);
    expect(heatmap.untimedTransactionCount).toBe(1);
    expect(heatmap.peakSpendCell?.dayLabel).toBe("Fri");
    expect(heatmap.peakSpendCell?.slotId).toBe("night");
    expect(heatmap.peakSpendCell?.totalPaise).toBe(125000);
    expect(heatmap.mostFrequentCell?.dayLabel).toBe("Tue");
    expect(heatmap.mostFrequentCell?.slotId).toBe("morning");
    expect(heatmap.mostFrequentCell?.count).toBe(2);
  });
});
