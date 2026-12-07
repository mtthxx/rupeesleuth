import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { NextRequest } from "next/server";
import { POST as seedPost } from "@/app/api/seed/route";
import { GET as analyticsGet } from "@/app/api/analytics/route";
import { GET as transactionsGet } from "@/app/api/transactions/route";
import { PATCH as transactionPatch } from "@/app/api/transactions/[id]/route";
import { PATCH as settingsPatch } from "@/app/api/settings/route";

describe("End-to-End API Flow Verification (Forecast, Split/Exclude, Budget & Review Backfill)", () => {
  const tmpDbPath = path.join(
    os.tmpdir(),
    `expense-tracker-e2e-${Date.now()}-${Math.random().toString(36).slice(2)}.db`
  );
  const prevDbUrl = process.env.DATABASE_URL;

  beforeAll(() => {
    process.env.DATABASE_URL = tmpDbPath;
    const g = globalThis as unknown as {
      __expenseTrackerDb?: unknown;
      __expenseTrackerSqlite?: { close: () => void };
    };
    g.__expenseTrackerSqlite?.close();
    g.__expenseTrackerDb = undefined;
    g.__expenseTrackerSqlite = undefined;
  });

  afterAll(() => {
    const g = globalThis as unknown as {
      __expenseTrackerDb?: unknown;
      __expenseTrackerSqlite?: { close: () => void };
    };
    g.__expenseTrackerSqlite?.close();
    g.__expenseTrackerDb = undefined;
    g.__expenseTrackerSqlite = undefined;
    process.env.DATABASE_URL = prevDbUrl;

    for (const suffix of ["", "-wal", "-shm"]) {
      const f = `${tmpDbPath}${suffix}`;
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
  });

  it("executes full seed -> analytics -> Split/Exclude -> budget update -> 1-click review backfill flow", async () => {
    // 1. Seed realistic Indian UPI transactions via API
    const seedRes = await seedPost();
    expect(seedRes.status).toBe(201);
    const seedBody = await seedRes.json();
    expect(seedBody.totalImported).toBeGreaterThanOrEqual(65);

    // 2. Fetch baseline analytics (forecast, recurring subscriptions, anomaly alerts, heatmap)
    const baseAnalyticsRes = await analyticsGet(
      new NextRequest("http://localhost:3000/api/analytics")
    );
    expect(baseAnalyticsRes.status).toBe(200);
    const baseAnalytics = await baseAnalyticsRes.json();

    expect(baseAnalytics.recurring.items.length).toBeGreaterThanOrEqual(8);
    expect(baseAnalytics.alerts.length).toBeGreaterThanOrEqual(3);
    expect(baseAnalytics.forecast.excludedCount).toBe(0);
    expect(baseAnalytics.forecast.splitCount).toBe(0);

    const baselineActual = baseAnalytics.forecast.actualTotalSpentPaise;
    const baselineEom = baseAnalytics.forecast.expectedEndOfMonthPaise;
    const baselineLowConfCount = baseAnalytics.overview.lowConfidenceNeedingReview;
    expect(baselineLowConfCount).toBeGreaterThanOrEqual(4);

    // 3. Find Arjun Kapoor ₹1,250 transfer & Swiggy ₹920 bill via Ledger API
    const txRes = await transactionsGet(
      new NextRequest("http://localhost:3000/api/transactions?limit=200")
    );
    const txData = await txRes.json();
    const arjunTx = txData.transactions.find(
      (t: { vpa: string | null }) => t.vpa === "arjun.kapoor@okaxis"
    );
    const swiggy920Tx = txData.transactions.find(
      (t: { vpa: string | null; amountPaise: number }) =>
        t.vpa === "swiggyupi@axisbank" && t.amountPaise === 92000
    );
    const mohanTx = txData.transactions.find(
      (t: { vpa: string | null }) => t.vpa === "mohan.lal55@okicici"
    );
    expect(arjunTx).toBeDefined();
    expect(swiggy920Tx).toBeDefined();
    expect(mohanTx).toBeDefined();

    // 4. Mark Arjun Kapoor transfer as Excluded (0%) via PATCH /api/transactions/[id]
    const excludeRes = await transactionPatch(
      new NextRequest(`http://localhost:3000/api/transactions/${arjunTx.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountingMode: "excluded" }),
      }),
      { params: Promise.resolve({ id: arjunTx.id }) }
    );
    expect(excludeRes.status).toBe(200);
    const excludeBody = await excludeRes.json();
    expect(excludeBody.transaction.accountingMode).toBe("excluded");

    // 5. Mark Swiggy ₹920 bill as Split Bill (50%) via PATCH /api/transactions/[id]
    const splitRes = await transactionPatch(
      new NextRequest(`http://localhost:3000/api/transactions/${swiggy920Tx.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountingMode: "split_50" }),
      }),
      { params: Promise.resolve({ id: swiggy920Tx.id }) }
    );
    expect(splitRes.status).toBe(200);
    const splitBody = await splitRes.json();
    expect(splitBody.transaction.accountingMode).toBe("split_50");

    // 6. Verify /api/analytics immediately reflects both adjustments in actuals & EOM forecast
    const adjAnalyticsRes = await analyticsGet(
      new NextRequest("http://localhost:3000/api/analytics")
    );
    const adjAnalytics = await adjAnalyticsRes.json();
    expect(adjAnalytics.overview.excludedCount).toBe(1);
    expect(adjAnalytics.overview.splitCount).toBe(1);
    expect(adjAnalytics.forecast.excludedTotalPaise).toBe(125000);
    expect(adjAnalytics.forecast.splitAdjustmentPaise).toBe(46000);
    expect(baselineActual - adjAnalytics.forecast.actualTotalSpentPaise).toBe(171000);
    expect(adjAnalytics.forecast.expectedEndOfMonthPaise).toBeLessThan(
      baselineEom - 171000
    );

    // 7. Verify accountingMode filter on /api/transactions
    const splitListRes = await transactionsGet(
      new NextRequest("http://localhost:3000/api/transactions?accountingMode=split_50")
    );
    const splitList = await splitListRes.json();
    expect(splitList.transactions).toHaveLength(1);
    expect(splitList.transactions[0].id).toBe(swiggy920Tx.id);

    // 8. Update monthly budget target via PATCH /api/settings -> verify burn rate updates
    const budgetRes = await settingsPatch(
      new NextRequest("http://localhost:3000/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ monthlyBudgetRupees: 85000 }),
      })
    );
    expect(budgetRes.status).toBe(200);

    const budgetAnalyticsRes = await analyticsGet(
      new NextRequest("http://localhost:3000/api/analytics")
    );
    const budgetAnalytics = await budgetAnalyticsRes.json();
    expect(budgetAnalytics.forecast.monthlyBudgetPaise).toBe(8500000);
    expect(budgetAnalytics.forecast.burnRateStatus).toBe("on_track");

    // 9. 1-Click Confirm/Relabel low-confidence Mohan Lal row -> verify backfill of 2 siblings
    const confirmRes = await transactionPatch(
      new NextRequest(`http://localhost:3000/api/transactions/${mohanTx.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category: "Groceries & Essentials" }),
      }),
      { params: Promise.resolve({ id: mohanTx.id }) }
    );
    expect(confirmRes.status).toBe(200);
    const confirmBody = await confirmRes.json();
    expect(confirmBody.backfilledCount).toBe(2);
    expect(confirmBody.vpaMapping.vpa).toBe("mohan.lal55@okicici");

    const afterConfirmAnalytics = await (
      await analyticsGet(new NextRequest("http://localhost:3000/api/analytics"))
    ).json();
    expect(afterConfirmAnalytics.overview.lowConfidenceNeedingReview).toBe(
      baselineLowConfCount - 3
    );
  });
});
