import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { appSettings } from "@/db/schema";

export const DEFAULT_MONTHLY_BUDGET_PAISE = 5500000; // ₹55,000

export function getMonthlyBudgetPaise(db: AppDatabase): number {
  const row = db
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, "monthly_budget_paise"))
    .get();
  if (!row) return DEFAULT_MONTHLY_BUDGET_PAISE;
  const parsed = Number(row.value);
  return Number.isFinite(parsed) && parsed > 0
    ? Math.round(parsed)
    : DEFAULT_MONTHLY_BUDGET_PAISE;
}

export function setMonthlyBudgetPaise(
  db: AppDatabase,
  monthlyBudgetPaise: number
): number {
  const rounded = Math.round(monthlyBudgetPaise);
  const now = Date.now();
  db.insert(appSettings)
    .values({
      key: "monthly_budget_paise",
      value: String(rounded),
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        value: String(rounded),
        updatedAt: now,
      },
    })
    .run();
  return rounded;
}
