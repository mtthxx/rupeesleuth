import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { transactions } from "@/db/schema";
import {
  correctTransactionCategory,
  updateTransactionAccountingMode,
} from "@/lib/services/correction-service";

const patchSchema = z
  .object({
    category: z.string().min(1).optional(),
    subCategory: z.string().nullable().optional(),
    displayName: z.string().nullable().optional(),
    notes: z.string().nullable().optional(),
    accountingMode: z.enum(["personal", "split_50", "excluded"]).optional(),
  })
  .refine(
    (data) => data.category !== undefined || data.accountingMode !== undefined,
    { message: "Either category or accountingMode must be provided" }
  );

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    const db = getDb();

    // Pure Split / Exclude toggle update
    if (!parsed.data.category && parsed.data.accountingMode) {
      const updated = updateTransactionAccountingMode(
        db,
        id,
        parsed.data.accountingMode
      );
      return NextResponse.json({
        transaction: updated,
        vpaMapping: null,
        backfilledCount: 0,
        backfilledIds: [],
      });
    }

    const result = correctTransactionCategory(db, {
      transactionId: id,
      category: parsed.data.category!,
      subCategory: parsed.data.subCategory,
      displayName: parsed.data.displayName,
      notes: parsed.data.notes,
      accountingMode: parsed.data.accountingMode,
    });

    return NextResponse.json(result);
  } catch (err) {
    const message = (err as Error).message || "Failed to update transaction";
    const status = message.includes("not found") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const res = db.delete(transactions).where(eq(transactions.id, id)).run();
    if (res.changes === 0) {
      return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to delete transaction" },
      { status: 500 }
    );
  }
}
