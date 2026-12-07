import { describe, it, expect, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createDatabase } from "@/db";
import { correctionEvents, transactions, vpaMappings } from "@/db/schema";
import { seedDatabase } from "@/db/seed-runner";
import { matchDeterministicRule } from "@/lib/detective/rules";
import type { BehavioralPattern, LlmClassifierFn } from "@/lib/detective/types";
import { ingestRawTransactions } from "@/lib/services/ingestion-service";
import {
  correctTransactionCategory,
  upsertVpaMappingAndBackfill,
} from "@/lib/services/correction-service";

describe("Expense Detective — Stage 1 Deterministic Rules", () => {
  it("matches known Indian merchant VPAs and distinguishes Instamart vs Swiggy and Prime vs Amazon", () => {
    const swiggy = matchDeterministicRule({
      vpa: "swiggyupi@axisbank",
      merchantName: "Swiggy",
      rawText: "UPI-SWIGGY",
      amountPaise: 32000,
      direction: "debit",
      transactionDate: "2026-11-20",
      transactionTimestamp: null,
      timeOfDayMinutes: null,
      dayOfWeek: 5,
      paymentMethod: "UPI",
    });
    expect(swiggy?.category).toBe("Food & Dining");
    expect(swiggy?.stage).toBe("regex_rule");

    const instamart = matchDeterministicRule({
      vpa: "swiggyinstamart@icici",
      merchantName: "Swiggy Instamart",
      rawText: "UPI-SWIGGY INSTAMART",
      amountPaise: 48000,
      direction: "debit",
      transactionDate: "2026-11-20",
      transactionTimestamp: null,
      timeOfDayMinutes: null,
      dayOfWeek: 5,
      paymentMethod: "UPI",
    });
    expect(instamart?.category).toBe("Groceries & Essentials");

    const prime = matchDeterministicRule({
      vpa: "amazonprime@apl",
      merchantName: "Amazon Prime",
      rawText: "UPI-AMAZON PRIME",
      amountPaise: 29900,
      direction: "debit",
      transactionDate: "2026-11-20",
      transactionTimestamp: null,
      timeOfDayMinutes: null,
      dayOfWeek: 5,
      paymentMethod: "UPI",
    });
    expect(prime?.category).toBe("Entertainment & Subscriptions");

    // Unknown personal VPA must NOT match Stage 1 so it proceeds to Stage 2/3
    const unknownPersonal = matchDeterministicRule({
      vpa: "ramesh.k98@okaxis",
      merchantName: "Ramesh Kumar",
      rawText: "Paid ₹30 to Ramesh Kumar",
      amountPaise: 3000,
      direction: "debit",
      transactionDate: "2026-11-25",
      transactionTimestamp: "2026-11-25T09:04:00+05:30",
      timeOfDayMinutes: 544,
      dayOfWeek: 3,
      paymentMethod: "UPI",
    });
    expect(unknownPersonal).toBeNull();
  });
});

describe("Expense Detective — Stage 2, Stage 3 LLM Behavioral Inference & Auto-Backfill", () => {
  it("infers Morning Tea/Snacks from daily ₹30 9 AM personal VPA pattern with confidence & reasoning badge", async () => {
    const { db, sqlite } = createDatabase(":memory:");
    try {
      const dailyTeaGpay = JSON.stringify([
        { title: "Paid ₹30.00 to Ramesh Kumar", time: "2026-11-24T09:04:00+05:30", vpa: "ramesh.k98@okaxis", upiRefId: "432800000001", status: "Completed" },
        { title: "Paid ₹30.00 to Ramesh Kumar", time: "2026-11-25T09:08:00+05:30", vpa: "ramesh.k98@okaxis", upiRefId: "432900000002", status: "Completed" },
        { title: "Paid ₹30.00 to Ramesh Kumar", time: "2026-11-26T09:02:00+05:30", vpa: "ramesh.k98@okaxis", upiRefId: "433000000003", status: "Completed" },
        { title: "Paid ₹30.00 to Ramesh Kumar", time: "2026-11-27T09:10:00+05:30", vpa: "ramesh.k98@okaxis", upiRefId: "433100000004", status: "Completed" },
        { title: "Paid ₹30.00 to Ramesh Kumar", time: "2026-11-28T09:05:00+05:30", vpa: "ramesh.k98@okaxis", upiRefId: "433200000005", status: "Completed" },
        { title: "Paid ₹30.00 to Ramesh Kumar", time: "2026-11-29T09:07:00+05:30", vpa: "ramesh.k98@okaxis", upiRefId: "433300000006", status: "Completed" },
      ]);

      const result = await ingestRawTransactions(db, {
        content: dailyTeaGpay,
        sourceType: "gpay_takeout",
      });

      expect(result.importedTransactions).toHaveLength(6);
      expect(result.stageBreakdown.llm_inferred).toBe(6);

      const first = result.importedTransactions[0];
      expect(first.category).toBe("Morning Tea/Snacks");
      expect(first.categorizationStage).toBe("llm_inferred");
      expect(first.confidence).toBeGreaterThanOrEqual(0.85);
      expect(first.reasoningBadge).toContain("Inferred: Morning Tea/Snacks");
      expect(first.reasoningBadge).toContain("₹30");
      expect(first.reasoningBadge).toContain("9 AM");
    } finally {
      sqlite.close();
    }
  });

  it("passes VPA, amount, day of week, time of day, and frequency to the Stage 3 LLM classifier", async () => {
    const { db, sqlite } = createDatabase(":memory:");
    try {
      const capturedPatterns: BehavioralPattern[] = [];
      const mockLlm = vi.fn<LlmClassifierFn>(async (pattern) => {
        capturedPatterns.push(pattern);
        return {
          category: "Morning Tea/Snacks",
          subCategory: "Chai Tapri",
          confidence: 0.91,
          reasoningBadge: "Inferred: Morning Tea/Snacks based on ₹30 daily 9 AM pattern",
          model: "mock-llm-v1",
        };
      });

      const smsBatch = `Rs.30.00 debited from a/c **4821 on 01-12-26 09:02:00 to VPA tapri99@okaxis (UPI Ref No 433511110001).
Rs.30.00 debited from a/c **4821 on 02-12-26 09:05:00 to VPA tapri99@okaxis (UPI Ref No 433611110002).
Rs.30.00 debited from a/c **4821 on 03-12-26 09:01:00 to VPA tapri99@okaxis (UPI Ref No 433711110003).
Rs.30.00 debited from a/c **4821 on 04-12-26 09:06:00 to VPA tapri99@okaxis (UPI Ref No 433811110004).`;

      const res = await ingestRawTransactions(db, {
        content: smsBatch,
        sourceType: "bank_sms",
        classifier: mockLlm,
      });

      expect(res.importedTransactions).toHaveLength(4);
      expect(capturedPatterns.length).toBeGreaterThanOrEqual(1);
      const p = capturedPatterns[0];
      expect(p.vpa).toBe("tapri99@okaxis");
      expect(p.amountRupees).toBe(30);
      expect(p.dayOfWeekName).toBe("Tuesday");
      expect(p.typicalTimeLabel).toBe("9 AM");
      expect(p.frequency).toBe("weekday_daily");
      expect(p.occurrenceCount).toBe(4);
      expect(res.importedTransactions[0].inferredByModel).toBe("mock-llm-v1");
    } finally {
      sqlite.close();
    }
  });

  it("updates vpa_mappings, backfills all previous transactions from that VPA, and skips LLM on future imports", async () => {
    const { db, sqlite } = createDatabase(":memory:");
    try {
      const initialSms = `Rs.45.00 debited from a/c **4821 on 26-11-26 17:35:00 to VPA q84920173@ybl (UPI Ref No 433040000001).
Rs.45.00 debited from a/c **4821 on 28-11-26 17:40:00 to VPA q84920173@ybl (UPI Ref No 433240000002).
Rs.50.00 debited from a/c **4821 on 02-12-26 17:28:00 to VPA q84920173@ybl (UPI Ref No 433640000003).`;

      const ingested = await ingestRawTransactions(db, {
        content: initialSms,
        sourceType: "bank_sms",
      });
      expect(ingested.importedTransactions).toHaveLength(3);
      expect(
        ingested.importedTransactions.every((t) => t.categorizationStage === "llm_inferred")
      ).toBe(true);

      // User corrects the 3rd transaction to "Food & Dining" and names it "Gupta Samosa Corner"
      const targetTx = ingested.importedTransactions[2];
      const correction = correctTransactionCategory(db, {
        transactionId: targetTx.id,
        category: "Food & Dining",
        displayName: "Gupta Samosa Corner",
        subCategory: "Evening Street Food",
      });

      expect(correction.transaction.category).toBe("Food & Dining");
      expect(correction.transaction.categorizationStage).toBe("user_corrected");
      expect(correction.transaction.isUserVerified).toBe(true);
      expect(correction.transaction.originalInferredCategory).toBe("Morning Tea/Snacks");
      expect(correction.vpaMapping?.vpa).toBe("q84920173@ybl");
      expect(correction.vpaMapping?.displayName).toBe("Gupta Samosa Corner");
      expect(correction.backfilledCount).toBe(2);

      // Verify all 3 historical rows in SQLite are now "Food & Dining" & "Gupta Samosa Corner"
      const allRows = db
        .select()
        .from(transactions)
        .where(eq(transactions.vpa, "q84920173@ybl"))
        .all();
      expect(allRows).toHaveLength(3);
      expect(allRows.every((r) => r.category === "Food & Dining")).toBe(true);
      expect(allRows.every((r) => r.merchantName === "Gupta Samosa Corner")).toBe(true);
      expect(allRows.every((r) => r.isUserVerified === true)).toBe(true);
      expect(
        allRows.filter((r) => r.categorizationStage === "vpa_mapping")
      ).toHaveLength(2);

      // Verify correction_events audit log
      const events = db.select().from(correctionEvents).all();
      expect(events).toHaveLength(1);
      expect(events[0].backfilledCount).toBe(2);

      // Verify future import for q84920173@ybl hits Stage 2 (vpa_mapping) and NEVER calls LLM
      const spyLlm = vi.fn();
      const futureSms = `Rs.60.00 debited from a/c **4821 on 05-12-26 17:30:00 to VPA q84920173@ybl (UPI Ref No 433940000004).`;
      const futureIngest = await ingestRawTransactions(db, {
        content: futureSms,
        sourceType: "bank_sms",
        classifier: spyLlm,
      });

      expect(spyLlm).not.toHaveBeenCalled();
      expect(futureIngest.stageBreakdown.vpa_mapping).toBe(1);
      expect(futureIngest.importedTransactions[0].category).toBe("Food & Dining");
      expect(futureIngest.importedTransactions[0].merchantName).toBe("Gupta Samosa Corner");
    } finally {
      sqlite.close();
    }
  });

  it("deduplicates across CSV + SMS by UPI Ref ID and enriches missing timestamps", async () => {
    const { db, sqlite } = createDatabase(":memory:");
    try {
      const csvRow = `Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance
15/11/26,UPI-ZOMATO-ZOMATO@HDFCBANK-HDFC0000240-431988990011-ORDER,0000431988990011,15/11/26,485.00,,102877.00`;

      const first = await ingestRawTransactions(db, {
        content: csvRow,
        sourceType: "csv_bank_statement",
      });
      expect(first.importedTransactions).toHaveLength(1);
      expect(first.importedTransactions[0].transactionTimestamp).toBeNull();

      // Now ingest the bank SMS for the exact same UTR 431988990011, which includes time 20:14:22
      const matchingSms = `Rs.485.00 debited from a/c **4821 on 15-11-26 20:14:22 to VPA zomato@hdfcbank (UPI Ref No 431988990011).`;
      const second = await ingestRawTransactions(db, {
        content: matchingSms,
        sourceType: "bank_sms",
      });

      expect(second.importedTransactions).toHaveLength(0);
      expect(second.duplicateCount).toBe(1);
      expect(second.enrichedCount).toBe(1);

      const stored = db.select().from(transactions).all();
      expect(stored).toHaveLength(1);
      expect(stored[0].transactionTimestamp).toBe("2026-11-15T20:14:22+05:30");
    } finally {
      sqlite.close();
    }
  });

  it("supports direct VPA mapping creation with automatic historical backfill", async () => {
    const { db, sqlite } = createDatabase(":memory:");
    try {
      await ingestRawTransactions(db, {
        content: `Rs.120.00 debited from a/c **4821 on 01-12-26 19:00:00 to VPA kumar.books@okicici (UPI Ref No 433599001122).`,
        sourceType: "bank_sms",
      });

      const res = upsertVpaMappingAndBackfill(db, {
        vpa: "kumar.books@okicici",
        displayName: "Kumar Book Depot",
        category: "Education & Learning",
      });

      expect(res.backfilledCount).toBe(1);
      const mappings = db.select().from(vpaMappings).all();
      expect(mappings).toHaveLength(1);
      const tx = db.select().from(transactions).get();
      expect(tx?.category).toBe("Education & Learning");
      expect(tx?.merchantName).toBe("Kumar Book Depot");
    } finally {
      sqlite.close();
    }
  });

  it("seeds realistic Indian UPI dataset covering all 3 sources and all 3 Expense Detective stages", async () => {
    const { db, sqlite } = createDatabase(":memory:");
    try {
      const seeded = await seedDatabase(db);
      expect(seeded.seededMappings).toBe(2);
      expect(seeded.totalImported).toBeGreaterThanOrEqual(50);
      expect(seeded.stageBreakdown.regex_rule).toBeGreaterThanOrEqual(15);
      expect(seeded.stageBreakdown.vpa_mapping).toBeGreaterThanOrEqual(3);
      expect(seeded.stageBreakdown.llm_inferred).toBeGreaterThanOrEqual(25);

      const rameshRows = db
        .select()
        .from(transactions)
        .where(eq(transactions.vpa, "ramesh.k98@okaxis"))
        .all();
      expect(rameshRows).toHaveLength(8);
      expect(rameshRows[0].category).toBe("Morning Tea/Snacks");
      expect(rameshRows[0].reasoningBadge).toContain("₹30");

      const rentRows = db
        .select()
        .from(transactions)
        .where(eq(transactions.vpa, "rajesh.verma62@okhdfcbank"))
        .all();
      expect(rentRows).toHaveLength(2);
      expect(rentRows[0].category).toBe("Rent & Housing");

      const maidRows = db
        .select()
        .from(transactions)
        .where(eq(transactions.vpa, "sunita.devi74@ybl"))
        .all();
      expect(maidRows).toHaveLength(2);
      expect(maidRows[0].category).toBe("Rent & Housing");

      const milkRows = db
        .select()
        .from(transactions)
        .where(eq(transactions.vpa, "mahesh.p@ybl"))
        .all();
      expect(milkRows).toHaveLength(5);
      expect(milkRows[0].category).toBe("Groceries & Essentials");

      const commuteRows = db
        .select()
        .from(transactions)
        .where(eq(transactions.vpa, "vikram.s@paytm"))
        .all();
      expect(commuteRows).toHaveLength(4);
      expect(commuteRows[0].merchantName).toBe("Vikram S");
      expect(commuteRows[0].category).toBe("Commute & Transport");
      expect(commuteRows[0].reasoningBadge).toContain("commute");
    } finally {
      sqlite.close();
    }
  });
});
