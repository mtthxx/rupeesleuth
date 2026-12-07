import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, like, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  correctionEvents,
  importBatches,
  transactions,
  vpaMappings,
} from "@/db/schema";
import {
  buildSpendingHeatmap,
  computeMonthlyForecast,
} from "@/lib/analytics/forecast";
import {
  detectAnomalyAndLeakAlerts,
  detectRecurringSubscriptions,
} from "@/lib/analytics/insights";
import { getMonthlyBudgetPaise } from "@/lib/services/settings-service";

const EFFECTIVE_PAISE_SQL = sql<number>`case when ${transactions.accountingMode} = 'excluded' then 0 when ${transactions.accountingMode} = 'split_50' then cast(round(${transactions.amountPaise} / 2.0) as integer) else ${transactions.amountPaise} end`;

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(req.url);
    const requestedMonth = searchParams.get("month")?.trim() || undefined;

    const overview = db
      .select({
        totalTransactions: sql<number>`count(*)`,
        totalDebitPaise: sql<number>`coalesce(sum(case when ${transactions.direction} = 'debit' then (${EFFECTIVE_PAISE_SQL}) else 0 end), 0)`,
        totalCreditPaise: sql<number>`coalesce(sum(case when ${transactions.direction} = 'credit' then ${transactions.amountPaise} else 0 end), 0)`,
        inferredNeedingReview: sql<number>`coalesce(sum(case when ${transactions.categorizationStage} = 'llm_inferred' and ${transactions.isUserVerified} = 0 then 1 else 0 end), 0)`,
        lowConfidenceNeedingReview: sql<number>`coalesce(sum(case when ${transactions.categorizationStage} = 'llm_inferred' and ${transactions.isUserVerified} = 0 and ${transactions.confidence} < 0.80 then 1 else 0 end), 0)`,
        excludedCount: sql<number>`coalesce(sum(case when ${transactions.accountingMode} = 'excluded' then 1 else 0 end), 0)`,
        splitCount: sql<number>`coalesce(sum(case when ${transactions.accountingMode} = 'split_50' then 1 else 0 end), 0)`,
        avgConfidence: sql<number>`coalesce(avg(${transactions.confidence}), 0)`,
        minDate: sql<string | null>`min(${transactions.transactionDate})`,
        maxDate: sql<string | null>`max(${transactions.transactionDate})`,
      })
      .from(transactions)
      .get();

    const allTxForAnalytics = db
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

    const monthSet = new Set<string>();
    for (const tx of allTxForAnalytics) {
      if (tx.direction === "debit") {
        monthSet.add(tx.transactionDate.slice(0, 7));
      }
    }
    const availableMonths = [...monthSet].sort().reverse();

    const monthlyBudgetPaise = getMonthlyBudgetPaise(db);
    const forecast = computeMonthlyForecast(allTxForAnalytics, {
      targetMonth: requestedMonth,
      monthlyBudgetPaise,
    });
    const heatmap = buildSpendingHeatmap(allTxForAnalytics);
    const recurring = detectRecurringSubscriptions(allTxForAnalytics, {
      targetMonth: forecast.targetMonth,
      asOfDate: forecast.asOfDate,
      monthlyBudgetPaise,
    });
    const alerts = detectAnomalyAndLeakAlerts(
      allTxForAnalytics,
      forecast,
      recurring
    );

    const categoryBreakdown = db
      .select({
        category: transactions.category,
        totalPaise: sql<number>`coalesce(sum(${EFFECTIVE_PAISE_SQL}), 0)`,
        count: sql<number>`sum(case when ${transactions.accountingMode} != 'excluded' then 1 else 0 end)`,
      })
      .from(transactions)
      .where(eq(transactions.direction, "debit"))
      .groupBy(transactions.category)
      .having(sql`sum(${EFFECTIVE_PAISE_SQL}) > 0`)
      .orderBy(desc(sql`sum(${EFFECTIVE_PAISE_SQL})`))
      .all();

    const monthCategoryBreakdown = db
      .select({
        category: transactions.category,
        totalPaise: sql<number>`coalesce(sum(${EFFECTIVE_PAISE_SQL}), 0)`,
        count: sql<number>`sum(case when ${transactions.accountingMode} != 'excluded' then 1 else 0 end)`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.direction, "debit"),
          like(transactions.transactionDate, `${forecast.targetMonth}%`)
        )
      )
      .groupBy(transactions.category)
      .having(sql`sum(${EFFECTIVE_PAISE_SQL}) > 0`)
      .orderBy(desc(sql`sum(${EFFECTIVE_PAISE_SQL})`))
      .all();

    const stageBreakdown = db
      .select({
        stage: transactions.categorizationStage,
        count: sql<number>`count(*)`,
        avgConfidence: sql<number>`coalesce(avg(${transactions.confidence}), 0)`,
      })
      .from(transactions)
      .groupBy(transactions.categorizationStage)
      .all();

    const dailySpend = db
      .select({
        date: transactions.transactionDate,
        totalDebitPaise: sql<number>`coalesce(sum(case when ${transactions.direction} = 'debit' then (${EFFECTIVE_PAISE_SQL}) else 0 end), 0)`,
        count: sql<number>`count(*)`,
      })
      .from(transactions)
      .where(eq(transactions.direction, "debit"))
      .groupBy(transactions.transactionDate)
      .orderBy(transactions.transactionDate)
      .all();

    const topInferredPatterns = db
      .select({
        vpa: transactions.vpa,
        merchantName: sql<string | null>`max(${transactions.merchantName})`,
        category: sql<string>`max(${transactions.category})`,
        reasoningBadge: sql<string | null>`max(${transactions.reasoningBadge})`,
        confidence: sql<number>`avg(${transactions.confidence})`,
        count: sql<number>`count(*)`,
        totalPaise: sql<number>`sum(${EFFECTIVE_PAISE_SQL})`,
        sampleTxId: sql<string>`max(${transactions.id})`,
      })
      .from(transactions)
      .where(
        sql`${transactions.categorizationStage} = 'llm_inferred' and ${transactions.isUserVerified} = 0 and ${transactions.vpa} is not null`
      )
      .groupBy(transactions.vpa)
      .orderBy(sql`avg(${transactions.confidence}) asc`, desc(sql`count(*)`))
      .limit(8)
      .all();

    const mappingCountRow = db
      .select({ count: sql<number>`count(*)` })
      .from(vpaMappings)
      .get();

    const recentBatches = db
      .select()
      .from(importBatches)
      .orderBy(desc(importBatches.createdAt))
      .limit(6)
      .all();

    const recentCorrections = db
      .select()
      .from(correctionEvents)
      .orderBy(desc(correctionEvents.createdAt))
      .limit(8)
      .all();

    const activeLlmProvider = process.env.GEMINI_API_KEY
      ? `Gemini (${process.env.GEMINI_MODEL || "gemini-2.5-flash"})`
      : process.env.OPENAI_API_KEY
        ? `OpenAI (${process.env.OPENAI_MODEL || "gpt-4o-mini"})`
        : "Built-in Behavioral Detective Engine";

    return NextResponse.json({
      overview: {
        totalTransactions: overview?.totalTransactions ?? 0,
        totalDebitPaise: overview?.totalDebitPaise ?? 0,
        totalCreditPaise: overview?.totalCreditPaise ?? 0,
        netCashflowPaise:
          (overview?.totalCreditPaise ?? 0) - (overview?.totalDebitPaise ?? 0),
        inferredNeedingReview: overview?.inferredNeedingReview ?? 0,
        lowConfidenceNeedingReview: overview?.lowConfidenceNeedingReview ?? 0,
        excludedCount: overview?.excludedCount ?? 0,
        splitCount: overview?.splitCount ?? 0,
        avgConfidence: Math.round((overview?.avgConfidence ?? 0) * 100) / 100,
        vpaMappingCount: mappingCountRow?.count ?? 0,
        monthlyBudgetPaise,
        recurringMonthlyPaise: recurring.combinedMonthlyPaise,
        alertCount: alerts.length,
        dateRange: {
          from: overview?.minDate ?? null,
          to: overview?.maxDate ?? null,
        },
        activeLlmProvider,
      },
      availableMonths,
      forecast,
      heatmap,
      recurring,
      alerts,
      categoryBreakdown,
      monthCategoryBreakdown,
      stageBreakdown,
      dailySpend,
      topInferredPatterns,
      recentBatches,
      recentCorrections,
    });
  } catch (err) {
    console.error("[GET /api/analytics]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to load analytics" },
      { status: 500 }
    );
  }
}
