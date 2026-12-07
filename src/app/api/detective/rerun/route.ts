import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { transactions } from "@/db/schema";
import { categorizeTransactionsBatch } from "@/lib/detective/engine";

export async function POST() {
  try {
    const db = getDb();
    const unverified = db
      .select()
      .from(transactions)
      .where(eq(transactions.isUserVerified, false))
      .all();

    if (unverified.length === 0) {
      return NextResponse.json({ updatedCount: 0 });
    }

    const results = await categorizeTransactionsBatch(
      db,
      unverified.map((t) => ({
        vpa: t.vpa,
        merchantName: t.merchantName,
        rawText: t.rawText,
        amountPaise: t.amountPaise,
        direction: t.direction,
        transactionDate: t.transactionDate,
        transactionTimestamp: t.transactionTimestamp,
        timeOfDayMinutes: t.timeOfDayMinutes,
        dayOfWeek: t.dayOfWeek,
        paymentMethod: t.paymentMethod,
      }))
    );

    const now = Date.now();
    let updatedCount = 0;

    db.transaction((txDb) => {
      for (let i = 0; i < unverified.length; i++) {
        const tx = unverified[i];
        const next = results[i];
        txDb
          .update(transactions)
          .set({
            category: next.category,
            subCategory: next.subCategory,
            merchantName: next.matchedDisplayName || tx.merchantName,
            categorizationStage: next.stage,
            confidence: next.confidence,
            reasoningBadge: next.reasoningBadge,
            inferredByModel: next.inferredByModel,
            originalInferredCategory:
              next.stage === "llm_inferred" ? next.category : tx.originalInferredCategory,
            updatedAt: now,
          })
          .where(eq(transactions.id, tx.id))
          .run();
        updatedCount++;
      }
    });

    return NextResponse.json({ updatedCount });
  } catch (err) {
    console.error("[POST /api/detective/rerun]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to rerun Expense Detective" },
      { status: 500 }
    );
  }
}
