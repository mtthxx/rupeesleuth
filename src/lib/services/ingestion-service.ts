import crypto from "crypto";
import { eq, inArray } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  importBatches,
  transactions,
  type ImportBatch,
  type ImportSourceType,
  type Transaction,
} from "@/db/schema";
import { parseTransactionsInput, type ParseResult, type ParsedTransaction } from "@/lib/parsers";
import {
  categorizeTransactionsBatch,
  type LlmClassifierFn,
} from "@/lib/detective/engine";

export interface IngestInput {
  content: string;
  sourceType?: "auto" | "csv_bank_statement" | "gpay_takeout" | "bank_sms";
  filename?: string;
  sourceName?: string;
  classifier?: LlmClassifierFn;
}

export interface IngestResult {
  batch: ImportBatch;
  detectedFormat: string;
  parseSummary: {
    totalParsed: number;
    skippedRows: ParseResult["skippedRows"];
    errors: ParseResult["errors"];
  };
  importedTransactions: Transaction[];
  duplicateCount: number;
  enrichedCount: number;
  stageBreakdown: {
    regex_rule: number;
    vpa_mapping: number;
    llm_inferred: number;
    uncategorized: number;
  };
}

export async function ingestRawTransactions(
  db: AppDatabase,
  input: IngestInput
): Promise<IngestResult> {
  const parseResult = parseTransactionsInput({
    content: input.content,
    sourceType: input.sourceType,
    filename: input.filename,
  });

  const now = Date.now();
  const batchId = crypto.randomUUID();
  const resolvedSourceType: ImportSourceType = parseResult.sourceType;
  const sourceName =
    input.sourceName ||
    input.filename ||
    (resolvedSourceType === "bank_sms"
      ? `SMS Paste (${parseResult.transactions.length} alerts)`
      : parseResult.detectedFormat);

  // Deduplicate incoming transactions (both within the upload and against SQLite)
  const seenInBatch = new Set<string>();
  const uniqueParsed: ParsedTransaction[] = [];
  let duplicateCount = 0;

  for (const tx of parseResult.transactions) {
    if (seenInBatch.has(tx.dedupeHash)) {
      duplicateCount++;
      continue;
    }
    seenInBatch.add(tx.dedupeHash);
    uniqueParsed.push(tx);
  }

  const hashes = uniqueParsed.map((t) => t.dedupeHash);
  const existingByHash = new Map<string, Transaction>();
  if (hashes.length > 0) {
    const existingRows = db
      .select()
      .from(transactions)
      .where(inArray(transactions.dedupeHash, hashes))
      .all();
    for (const row of existingRows) {
      existingByHash.set(row.dedupeHash, row);
    }
  }

  const newParsed: ParsedTransaction[] = [];
  let enrichedCount = 0;

  for (const tx of uniqueParsed) {
    const existing = existingByHash.get(tx.dedupeHash);
    if (existing) {
      duplicateCount++;
      // Cross-source enrichment: e.g., bank CSV lacked timestamp or VPA, now SMS/GPay provides it!
      const updates: Partial<typeof transactions.$inferInsert> = {};
      if (!existing.transactionTimestamp && tx.transactionTimestamp) {
        updates.transactionTimestamp = tx.transactionTimestamp;
        updates.timeOfDayMinutes = tx.timeOfDayMinutes;
      }
      if (!existing.vpa && tx.vpa) {
        updates.vpa = tx.vpa;
      }
      if (!existing.upiRefId && tx.upiRefId) {
        updates.upiRefId = tx.upiRefId;
      }
      if (Object.keys(updates).length > 0) {
        updates.updatedAt = now;
        db.update(transactions)
          .set(updates)
          .where(eq(transactions.id, existing.id))
          .run();
        enrichedCount++;
      }
      continue;
    }
    newParsed.push(tx);
  }

  // Run 3-stage Expense Detective on all new transactions
  const detectiveResults = await categorizeTransactionsBatch(
    db,
    newParsed.map((t) => ({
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
    })),
    { classifier: input.classifier }
  );

  const stageBreakdown = {
    regex_rule: 0,
    vpa_mapping: 0,
    llm_inferred: 0,
    uncategorized: 0,
  };

  const batchRecord: ImportBatch = {
    id: batchId,
    sourceType: resolvedSourceType,
    sourceName,
    bankName: parseResult.bankName,
    totalRecords:
      parseResult.transactions.length +
      parseResult.skippedRows.length +
      parseResult.errors.length,
    importedCount: newParsed.length,
    duplicateCount,
    failedCount: parseResult.errors.length,
    createdAt: now,
  };

  const importedTransactions: Transaction[] = [];

  db.transaction((txDb) => {
    txDb.insert(importBatches).values(batchRecord).run();

    for (let i = 0; i < newParsed.length; i++) {
      const parsed = newParsed[i];
      const cat = detectiveResults[i];

      if (cat.stage === "regex_rule") stageBreakdown.regex_rule++;
      else if (cat.stage === "vpa_mapping") stageBreakdown.vpa_mapping++;
      else if (cat.stage === "llm_inferred") stageBreakdown.llm_inferred++;
      else stageBreakdown.uncategorized++;

      const row: Transaction = {
        id: crypto.randomUUID(),
        importBatchId: batchId,
        sourceType: parsed.sourceType,
        rawText: parsed.rawText,
        dedupeHash: parsed.dedupeHash,
        direction: parsed.direction,
        amountPaise: parsed.amountPaise,
        currency: parsed.currency,
        transactionDate: parsed.transactionDate,
        transactionTimestamp: parsed.transactionTimestamp,
        timeOfDayMinutes: parsed.timeOfDayMinutes,
        dayOfWeek: parsed.dayOfWeek,
        upiRefId: parsed.upiRefId,
        merchantName: cat.matchedDisplayName || parsed.merchantName,
        vpa: parsed.vpa,
        bankName: parsed.bankName,
        paymentMethod: parsed.paymentMethod,
        accountLast4: parsed.accountLast4,
        category: cat.category,
        subCategory: cat.subCategory,
        categorizationStage: cat.stage,
        confidence: cat.confidence,
        reasoningBadge: cat.reasoningBadge,
        inferredByModel: cat.inferredByModel,
        isUserVerified: false,
        originalInferredCategory: cat.stage === "llm_inferred" ? cat.category : null,
        accountingMode: "personal",
        notes: null,
        createdAt: now,
        updatedAt: now,
      };

      txDb.insert(transactions).values(row).run();
      importedTransactions.push(row);
    }
  });

  return {
    batch: batchRecord,
    detectedFormat: parseResult.detectedFormat,
    parseSummary: {
      totalParsed: parseResult.transactions.length,
      skippedRows: parseResult.skippedRows,
      errors: parseResult.errors,
    },
    importedTransactions,
    duplicateCount,
    enrichedCount,
    stageBreakdown,
  };
}
