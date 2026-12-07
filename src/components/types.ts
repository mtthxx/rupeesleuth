import type {
  MonthlyForecastReport,
  SpendingHeatmapReport,
} from "@/lib/analytics/forecast";
import type {
  InsightAlert,
  RecurringSubscriptionsReport,
} from "@/lib/analytics/insights";
import type { AccountingMode } from "@/db/schema";

export interface TransactionDTO {
  id: string;
  importBatchId: string | null;
  sourceType: "csv_bank_statement" | "gpay_takeout" | "bank_sms" | "seed" | "manual";
  rawText: string;
  direction: "debit" | "credit";
  amountPaise: number;
  currency: string;
  transactionDate: string;
  transactionTimestamp: string | null;
  timeOfDayMinutes: number | null;
  dayOfWeek: number;
  upiRefId: string | null;
  merchantName: string | null;
  vpa: string | null;
  bankName: string | null;
  paymentMethod: string;
  accountLast4: string | null;
  category: string;
  subCategory: string | null;
  categorizationStage:
    | "regex_rule"
    | "vpa_mapping"
    | "llm_inferred"
    | "user_corrected"
    | "uncategorized";
  confidence: number;
  reasoningBadge: string | null;
  inferredByModel: string | null;
  isUserVerified: boolean;
  originalInferredCategory: string | null;
  accountingMode: AccountingMode;
  notes: string | null;
  vpaTransactionCount?: number;
  createdAt: number;
  updatedAt: number;
}

export interface VpaMappingDTO {
  id: string;
  vpa: string;
  displayName: string | null;
  category: string;
  subCategory: string | null;
  source: string;
  confidence: number;
  notes: string | null;
  correctionCount: number;
  transactionCount: number;
  totalDebitPaise: number;
  lastTransactionDate: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface AnalyticsDTO {
  overview: {
    totalTransactions: number;
    totalDebitPaise: number;
    totalCreditPaise: number;
    netCashflowPaise: number;
    inferredNeedingReview: number;
    lowConfidenceNeedingReview: number;
    excludedCount: number;
    splitCount: number;
    avgConfidence: number;
    vpaMappingCount: number;
    monthlyBudgetPaise: number;
    recurringMonthlyPaise: number;
    alertCount: number;
    dateRange: { from: string | null; to: string | null };
    activeLlmProvider: string;
  };
  availableMonths: string[];
  forecast: MonthlyForecastReport;
  heatmap: SpendingHeatmapReport;
  recurring: RecurringSubscriptionsReport;
  alerts: InsightAlert[];
  categoryBreakdown: Array<{
    category: string;
    totalPaise: number;
    count: number;
  }>;
  monthCategoryBreakdown: Array<{
    category: string;
    totalPaise: number;
    count: number;
  }>;
  stageBreakdown: Array<{
    stage: string;
    count: number;
    avgConfidence: number;
  }>;
  dailySpend: Array<{
    date: string;
    totalDebitPaise: number;
    count: number;
  }>;
  topInferredPatterns: Array<{
    vpa: string | null;
    merchantName: string | null;
    category: string;
    reasoningBadge: string | null;
    confidence: number;
    count: number;
    totalPaise: number;
    sampleTxId: string;
  }>;
  recentBatches: Array<{
    id: string;
    sourceType: string;
    sourceName: string;
    bankName: string | null;
    totalRecords: number;
    importedCount: number;
    duplicateCount: number;
    failedCount: number;
    createdAt: number;
  }>;
  recentCorrections: Array<{
    id: string;
    transactionId: string;
    vpa: string | null;
    previousCategory: string;
    newCategory: string;
    newDisplayName: string | null;
    backfilledCount: number;
    createdAt: number;
  }>;
}

export function formatTimeFromMinutes(mins: number | null): string | null {
  if (mins === null || mins === undefined) return null;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const meridiem = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${meridiem}`;
}

export function formatShortDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return dt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function sourceTypeLabel(sourceType: string): string {
  switch (sourceType) {
    case "csv_bank_statement":
      return "Bank CSV";
    case "gpay_takeout":
      return "GPay Takeout";
    case "bank_sms":
      return "Bank SMS";
    case "manual":
      return "Manual";
    default:
      return sourceType;
  }
}

export function stageLabel(stage: string): string {
  switch (stage) {
    case "regex_rule":
      return "Stage 1 · Rule";
    case "vpa_mapping":
      return "Stage 2 · Learned VPA";
    case "llm_inferred":
      return "Stage 3 · Detective AI";
    case "user_corrected":
      return "User Verified";
    default:
      return "Uncategorized";
  }
}

export function formatCompactINR(amountPaise: number): string {
  const rupees = amountPaise / 100;
  if (Math.abs(rupees) >= 100000) {
    return `₹${(rupees / 100000).toFixed(1)}L`;
  }
  if (Math.abs(rupees) >= 1000) {
    return `₹${(rupees / 1000).toFixed(rupees >= 10000 ? 0 : 1)}k`;
  }
  return `₹${Math.round(rupees)}`;
}
