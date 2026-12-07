import type {
  CategorizationStage,
  PaymentMethod,
  TransactionDirection,
} from "@/db/schema";
import type { ExpenseCategory } from "@/lib/categories";

export interface DetectiveInput {
  vpa: string | null;
  merchantName: string | null;
  rawText: string;
  amountPaise: number;
  direction: TransactionDirection;
  transactionDate: string; // YYYY-MM-DD
  transactionTimestamp: string | null;
  timeOfDayMinutes: number | null;
  dayOfWeek: number; // 0 (Sun)..6 (Sat)
  paymentMethod: PaymentMethod;
}

export type TimeBucket =
  | "early_morning"
  | "morning"
  | "commute"
  | "lunch"
  | "afternoon"
  | "evening"
  | "dinner"
  | "late_night"
  | "unknown";

export type PaymentFrequency =
  | "daily"
  | "weekday_daily"
  | "several_per_week"
  | "weekly"
  | "biweekly"
  | "monthly"
  | "occasional"
  | "one_time";

export interface BehavioralPattern {
  vpa: string | null;
  merchantName: string | null;
  direction: TransactionDirection;
  amountRupees: number;
  avgAmountRupees: number;
  minAmountRupees: number;
  maxAmountRupees: number;
  isConsistentAmount: boolean;
  dayOfWeek: number;
  dayOfWeekName: string;
  dayOfMonth: number;
  timeOfDayMinutes: number | null;
  timeOfDayLabel: string | null;
  typicalTimeLabel: string | null;
  timeBucket: TimeBucket;
  frequency: PaymentFrequency;
  occurrenceCount: number;
  medianIntervalDays: number | null;
  weekendRatio: number;
  narrationHint: string | null;
}

export interface LlmClassificationOutput {
  category: ExpenseCategory;
  subCategory: string | null;
  confidence: number;
  reasoningBadge: string;
  model: string;
}

export type LlmClassifierFn = (
  pattern: BehavioralPattern
) => Promise<LlmClassificationOutput>;

export interface DetectiveResult {
  category: ExpenseCategory;
  subCategory: string | null;
  stage: CategorizationStage;
  confidence: number;
  reasoningBadge: string;
  inferredByModel: string | null;
  matchedDisplayName?: string | null;
}
