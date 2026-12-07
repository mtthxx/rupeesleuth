import type {
  ImportSourceType,
  PaymentMethod,
  TransactionDirection,
} from "@/db/schema";

export interface ParsedTransaction {
  sourceType: ImportSourceType;
  rawText: string;
  amountPaise: number;
  direction: TransactionDirection;
  currency: "INR";
  transactionDate: string; // YYYY-MM-DD (IST)
  transactionTimestamp: string | null; // ISO-8601 +05:30 if time known
  timeOfDayMinutes: number | null; // 0..1439 IST
  dayOfWeek: number; // 0 (Sun) .. 6 (Sat)
  upiRefId: string | null;
  merchantName: string | null;
  vpa: string | null;
  bankName: string | null;
  paymentMethod: PaymentMethod;
  accountLast4: string | null;
  dedupeHash: string;
  parseConfidence: number;
  parseNotes: string[];
}

export interface SkippedRecord {
  line?: number;
  raw: string;
  reason: string;
}

export interface ParseErrorRecord {
  line?: number;
  raw: string;
  error: string;
}

export interface ParseResult {
  sourceType: ImportSourceType;
  detectedFormat: string;
  bankName: string | null;
  transactions: ParsedTransaction[];
  skippedRows: SkippedRecord[];
  errors: ParseErrorRecord[];
}
