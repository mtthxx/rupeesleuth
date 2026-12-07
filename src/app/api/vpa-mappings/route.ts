import { NextRequest, NextResponse } from "next/server";
import { desc, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { transactions, vpaMappings } from "@/db/schema";
import { upsertVpaMappingAndBackfill } from "@/lib/services/correction-service";

const upsertSchema = z.object({
  vpa: z.string().min(3),
  category: z.string().min(1),
  subCategory: z.string().nullable().optional(),
  displayName: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export async function GET() {
  try {
    const db = getDb();
    const mappings = db
      .select()
      .from(vpaMappings)
      .orderBy(desc(vpaMappings.updatedAt))
      .all();

    const stats = db
      .select({
        vpa: sql<string>`lower(${transactions.vpa})`,
        txCount: sql<number>`count(*)`,
        totalDebitPaise: sql<number>`coalesce(sum(case when ${transactions.direction} = 'debit' then ${transactions.amountPaise} else 0 end), 0)`,
        lastDate: sql<string>`max(${transactions.transactionDate})`,
      })
      .from(transactions)
      .where(sql`${transactions.vpa} is not null`)
      .groupBy(sql`lower(${transactions.vpa})`)
      .all();

    const statsByVpa = new Map(stats.map((s) => [s.vpa, s]));

    const enriched = mappings.map((m) => {
      const s = statsByVpa.get(m.vpa.toLowerCase());
      return {
        ...m,
        transactionCount: s?.txCount ?? 0,
        totalDebitPaise: s?.totalDebitPaise ?? 0,
        lastTransactionDate: s?.lastDate ?? null,
      };
    });

    return NextResponse.json({ mappings: enriched });
  } catch (err) {
    console.error("[GET /api/vpa-mappings]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to load VPA mappings" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = upsertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid VPA mapping payload" },
        { status: 400 }
      );
    }

    const db = getDb();
    const result = upsertVpaMappingAndBackfill(db, parsed.data);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to save VPA mapping" },
      { status: 400 }
    );
  }
}
