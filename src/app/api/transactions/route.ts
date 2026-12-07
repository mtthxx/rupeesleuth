import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gte, lte, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { transactions, type Transaction } from "@/db/schema";
import { normalizeCategory } from "@/lib/categories";
import {
  computeDedupeHash,
  computeDayOfWeekForDate,
  parseIndianDateTime,
} from "@/lib/parsers/entity-extractor";
import { categorizeTransactionsBatch } from "@/lib/detective/engine";

const createManualSchema = z.object({
  amountRupees: z.number().positive(),
  direction: z.enum(["debit", "credit"]).optional().default("debit"),
  transactionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().optional(),
  merchantName: z.string().min(1),
  vpa: z.string().optional().nullable(),
  upiRefId: z.string().optional().nullable(),
  bankName: z.string().optional().nullable(),
  category: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(req.url);

    const search = searchParams.get("search")?.trim();
    const category = searchParams.get("category")?.trim();
    const stage = searchParams.get("stage")?.trim();
    const sourceType = searchParams.get("sourceType")?.trim();
    const direction = searchParams.get("direction")?.trim();
    const vpa = searchParams.get("vpa")?.trim().toLowerCase();
    const dateFrom = searchParams.get("dateFrom")?.trim();
    const dateTo = searchParams.get("dateTo")?.trim();
    const unverifiedOnly = searchParams.get("unverifiedOnly") === "true";
    const lowConfidenceOnly = searchParams.get("lowConfidenceOnly") === "true";
    const accountingMode = searchParams.get("accountingMode")?.trim();
    const dayOfWeekParam = searchParams.get("dayOfWeek");
    const timeSlot = searchParams.get("timeSlot")?.trim();
    const limit = Math.min(Math.max(Number(searchParams.get("limit") || 100), 1), 500);
    const offset = Math.max(Number(searchParams.get("offset") || 0), 0);

    const conditions: SQL[] = [];

    if (search) {
      const pattern = `%${search.toLowerCase()}%`;
      conditions.push(
        or(
          sql`lower(coalesce(${transactions.merchantName}, '')) like ${pattern}`,
          sql`lower(coalesce(${transactions.vpa}, '')) like ${pattern}`,
          sql`lower(coalesce(${transactions.upiRefId}, '')) like ${pattern}`,
          sql`lower(coalesce(${transactions.category}, '')) like ${pattern}`,
          sql`lower(coalesce(${transactions.reasoningBadge}, '')) like ${pattern}`,
          sql`lower(coalesce(${transactions.rawText}, '')) like ${pattern}`
        )!
      );
    }

    if (category && category !== "all") {
      conditions.push(eq(transactions.category, category));
    }
    if (stage && stage !== "all") {
      conditions.push(
        eq(
          transactions.categorizationStage,
          stage as Transaction["categorizationStage"]
        )
      );
    }
    if (sourceType && sourceType !== "all") {
      conditions.push(
        eq(transactions.sourceType, sourceType as Transaction["sourceType"])
      );
    }
    if (direction && (direction === "debit" || direction === "credit")) {
      conditions.push(eq(transactions.direction, direction));
    }
    if (vpa) {
      conditions.push(sql`lower(${transactions.vpa}) = ${vpa}`);
    }
    if (dateFrom) {
      conditions.push(gte(transactions.transactionDate, dateFrom));
    }
    if (dateTo) {
      conditions.push(lte(transactions.transactionDate, dateTo));
    }
    if (unverifiedOnly) {
      conditions.push(eq(transactions.isUserVerified, false));
      conditions.push(eq(transactions.categorizationStage, "llm_inferred"));
    }
    if (lowConfidenceOnly) {
      conditions.push(eq(transactions.isUserVerified, false));
      conditions.push(eq(transactions.categorizationStage, "llm_inferred"));
      conditions.push(sql`${transactions.confidence} < 0.80`);
    }
    if (
      accountingMode &&
      (accountingMode === "personal" ||
        accountingMode === "split_50" ||
        accountingMode === "excluded")
    ) {
      conditions.push(eq(transactions.accountingMode, accountingMode));
    }
    if (dayOfWeekParam !== null && dayOfWeekParam !== "" && !Number.isNaN(Number(dayOfWeekParam))) {
      conditions.push(eq(transactions.dayOfWeek, Number(dayOfWeekParam)));
    }
    if (timeSlot) {
      if (timeSlot === "early_morning") {
        conditions.push(sql`${transactions.timeOfDayMinutes} >= 300 and ${transactions.timeOfDayMinutes} < 480`);
      } else if (timeSlot === "morning") {
        conditions.push(sql`${transactions.timeOfDayMinutes} >= 480 and ${transactions.timeOfDayMinutes} < 660`);
      } else if (timeSlot === "lunch") {
        conditions.push(sql`${transactions.timeOfDayMinutes} >= 660 and ${transactions.timeOfDayMinutes} < 900`);
      } else if (timeSlot === "afternoon") {
        conditions.push(sql`${transactions.timeOfDayMinutes} >= 900 and ${transactions.timeOfDayMinutes} < 1020`);
      } else if (timeSlot === "evening") {
        conditions.push(sql`${transactions.timeOfDayMinutes} >= 1020 and ${transactions.timeOfDayMinutes} < 1200`);
      } else if (timeSlot === "night") {
        conditions.push(
          sql`(${transactions.timeOfDayMinutes} >= 1200 or (${transactions.timeOfDayMinutes} is not null and ${transactions.timeOfDayMinutes} < 300))`
        );
      }
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const rows = db
      .select()
      .from(transactions)
      .where(whereClause)
      .orderBy(desc(transactions.transactionDate), desc(transactions.timeOfDayMinutes), desc(transactions.createdAt))
      .limit(limit)
      .offset(offset)
      .all();

    const totals = db
      .select({
        totalCount: sql<number>`count(*)`,
        totalDebitPaise: sql<number>`coalesce(sum(case when ${transactions.direction} = 'debit' then ${transactions.amountPaise} else 0 end), 0)`,
        totalCreditPaise: sql<number>`coalesce(sum(case when ${transactions.direction} = 'credit' then ${transactions.amountPaise} else 0 end), 0)`,
      })
      .from(transactions)
      .where(whereClause)
      .get();

    // Attach VPA sibling counts so UI can show "Correcting this will backfill N other transactions from this VPA"
    const vpaCounts = db
      .select({
        vpa: sql<string>`lower(${transactions.vpa})`,
        count: sql<number>`count(*)`,
      })
      .from(transactions)
      .where(sql`${transactions.vpa} is not null`)
      .groupBy(sql`lower(${transactions.vpa})`)
      .all();

    const countByVpa = new Map<string, number>();
    for (const item of vpaCounts) {
      countByVpa.set(item.vpa, item.count);
    }

    const enrichedRows = rows.map((r) => ({
      ...r,
      vpaTransactionCount: r.vpa ? countByVpa.get(r.vpa.toLowerCase()) ?? 1 : 1,
    }));

    return NextResponse.json({
      transactions: enrichedRows,
      total: totals?.totalCount ?? 0,
      totalDebitPaise: totals?.totalDebitPaise ?? 0,
      totalCreditPaise: totals?.totalCreditPaise ?? 0,
      limit,
      offset,
    });
  } catch (err) {
    console.error("[GET /api/transactions]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to fetch transactions" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createManualSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payload" },
        { status: 400 }
      );
    }

    const db = getDb();
    const d = parsed.data;
    const amountPaise = Math.round(d.amountRupees * 100);
    const normVpa = d.vpa?.trim().toLowerCase() || null;
    const dt = parseIndianDateTime(d.transactionDate, d.time);
    const dayOfWeek = dt?.dayOfWeek ?? computeDayOfWeekForDate(d.transactionDate);
    const now = Date.now();

    let category = d.category ? normalizeCategory(d.category) : "Uncategorized";
    let subCategory: string | null = null;
    let stage: Transaction["categorizationStage"] = d.category
      ? "user_corrected"
      : "uncategorized";
    let confidence = d.category ? 1.0 : 0.0;
    let reasoningBadge: string | null = d.category ? "Entered manually" : null;
    let inferredByModel: string | null = null;

    if (!d.category) {
      const [detective] = await categorizeTransactionsBatch(db, [
        {
          vpa: normVpa,
          merchantName: d.merchantName,
          rawText: `${d.merchantName} ${normVpa ?? ""} ${d.notes ?? ""}`,
          amountPaise,
          direction: d.direction,
          transactionDate: d.transactionDate,
          transactionTimestamp: dt?.transactionTimestamp ?? null,
          timeOfDayMinutes: dt?.timeOfDayMinutes ?? null,
          dayOfWeek,
          paymentMethod: normVpa ? "UPI" : "OTHER",
        },
      ]);
      category = detective.category;
      subCategory = detective.subCategory;
      stage = detective.stage;
      confidence = detective.confidence;
      reasoningBadge = detective.reasoningBadge;
      inferredByModel = detective.inferredByModel;
    }

    const row: Transaction = {
      id: crypto.randomUUID(),
      importBatchId: null,
      sourceType: "manual",
      rawText: JSON.stringify(d),
      dedupeHash: computeDedupeHash({
        upiRefId: d.upiRefId || null,
        transactionDate: d.transactionDate,
        direction: d.direction,
        amountPaise,
        vpa: normVpa,
        merchantName: d.merchantName,
        rawText: `${d.merchantName}:${now}`,
      }),
      direction: d.direction,
      amountPaise,
      currency: "INR",
      transactionDate: d.transactionDate,
      transactionTimestamp: dt?.transactionTimestamp ?? null,
      timeOfDayMinutes: dt?.timeOfDayMinutes ?? null,
      dayOfWeek,
      upiRefId: d.upiRefId || null,
      merchantName: d.merchantName,
      vpa: normVpa,
      bankName: d.bankName || null,
      paymentMethod: normVpa ? "UPI" : "OTHER",
      accountLast4: null,
      category,
      subCategory,
      categorizationStage: stage,
      confidence,
      reasoningBadge,
      inferredByModel,
      isUserVerified: Boolean(d.category),
      originalInferredCategory: stage === "llm_inferred" ? category : null,
      accountingMode: "personal",
      notes: d.notes || null,
      createdAt: now,
      updatedAt: now,
    };

    db.insert(transactions).values(row).run();

    return NextResponse.json({ transaction: row }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/transactions]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to create transaction" },
      { status: 500 }
    );
  }
}
