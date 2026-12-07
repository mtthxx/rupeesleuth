import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import {
  getMonthlyBudgetPaise,
  setMonthlyBudgetPaise,
} from "@/lib/services/settings-service";

const updateSettingsSchema = z.object({
  monthlyBudgetRupees: z.number().min(1000).max(10000000),
});

export async function GET() {
  const db = getDb();
  const monthlyBudgetPaise = getMonthlyBudgetPaise(db);
  return NextResponse.json({
    monthlyBudgetPaise,
    monthlyBudgetRupees: Math.round(monthlyBudgetPaise / 100),
  });
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = updateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid budget value" },
        { status: 400 }
      );
    }

    const db = getDb();
    const budgetPaise = setMonthlyBudgetPaise(
      db,
      Math.round(parsed.data.monthlyBudgetRupees * 100)
    );

    return NextResponse.json({
      monthlyBudgetPaise: budgetPaise,
      monthlyBudgetRupees: Math.round(budgetPaise / 100),
    });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to update settings" },
      { status: 500 }
    );
  }
}
