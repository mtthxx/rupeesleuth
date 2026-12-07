import crypto from "crypto";
import { and, eq, ne, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  correctionEvents,
  transactions,
  vpaMappings,
  type AccountingMode,
  type Transaction,
  type VpaMapping,
} from "@/db/schema";
import { normalizeCategory, type ExpenseCategory } from "@/lib/categories";

export interface CorrectTransactionInput {
  transactionId: string;
  category: string;
  subCategory?: string | null;
  displayName?: string | null;
  notes?: string | null;
  accountingMode?: AccountingMode;
}

export interface CorrectTransactionResult {
  transaction: Transaction;
  vpaMapping: VpaMapping | null;
  backfilledCount: number;
  backfilledIds: string[];
}

/**
 * Atomically updates a transaction's category, upserts the VPA into `vpa_mappings`,
 * backfills ALL other transactions sharing that VPA, and records a correction audit event.
 */
export function correctTransactionCategory(
  db: AppDatabase,
  input: CorrectTransactionInput
): CorrectTransactionResult {
  const newCategory: ExpenseCategory = normalizeCategory(input.category);
  const newSubCategory = input.subCategory?.trim() || null;
  const newDisplayName = input.displayName?.trim() || null;
  const now = Date.now();

  return db.transaction((txDb) => {
    const existing = txDb
      .select()
      .from(transactions)
      .where(eq(transactions.id, input.transactionId))
      .get();

    if (!existing) {
      throw new Error(`Transaction not found: ${input.transactionId}`);
    }

    const previousCategory = existing.category;
    const normVpa = existing.vpa?.trim().toLowerCase() || null;

    const preservedOriginal =
      existing.originalInferredCategory ??
      (existing.categorizationStage === "llm_inferred" ? existing.category : null);

    const updatedBadge = normVpa
      ? `Confirmed by you & learned for ${normVpa}`
      : `Confirmed by you: ${newCategory}`;

    const updatedMerchant = newDisplayName || existing.merchantName;

    txDb
      .update(transactions)
      .set({
        category: newCategory,
        subCategory: newSubCategory ?? existing.subCategory,
        merchantName: updatedMerchant,
        categorizationStage: "user_corrected",
        confidence: 1.0,
        isUserVerified: true,
        reasoningBadge: updatedBadge,
        originalInferredCategory: preservedOriginal,
        accountingMode: input.accountingMode ?? existing.accountingMode,
        notes: input.notes !== undefined ? input.notes : existing.notes,
        updatedAt: now,
      })
      .where(eq(transactions.id, existing.id))
      .run();

    let vpaMapping: VpaMapping | null = null;
    const backfilledIds: string[] = [];

    if (normVpa) {
      // 1. Upsert into vpa_mappings
      const existingMapping = txDb
        .select()
        .from(vpaMappings)
        .where(eq(vpaMappings.vpa, normVpa))
        .get();

      if (existingMapping) {
        txDb
          .update(vpaMappings)
          .set({
            category: newCategory,
            subCategory: newSubCategory ?? existingMapping.subCategory,
            displayName: newDisplayName ?? existingMapping.displayName ?? updatedMerchant,
            source: "user_corrected",
            confidence: 1.0,
            notes: input.notes !== undefined ? input.notes : existingMapping.notes,
            correctionCount: existingMapping.correctionCount + 1,
            updatedAt: now,
          })
          .where(eq(vpaMappings.id, existingMapping.id))
          .run();

        vpaMapping = txDb
          .select()
          .from(vpaMappings)
          .where(eq(vpaMappings.id, existingMapping.id))
          .get()!;
      } else {
        const newMapping: VpaMapping = {
          id: crypto.randomUUID(),
          vpa: normVpa,
          displayName: newDisplayName ?? updatedMerchant,
          category: newCategory,
          subCategory: newSubCategory,
          source: "user_corrected",
          confidence: 1.0,
          notes: input.notes ?? null,
          correctionCount: 1,
          createdAt: now,
          updatedAt: now,
        };
        txDb.insert(vpaMappings).values(newMapping).run();
        vpaMapping = newMapping;
      }

      // 2. Backfill ALL other transactions from this VPA
      const siblings = txDb
        .select()
        .from(transactions)
        .where(
          and(
            sql`lower(${transactions.vpa}) = ${normVpa}`,
            ne(transactions.id, existing.id)
          )
        )
        .all();

      const labelForBadge = vpaMapping.displayName || normVpa;

      for (const sib of siblings) {
        const sibOriginal =
          sib.originalInferredCategory ??
          (sib.categorizationStage === "llm_inferred" ? sib.category : null);

        txDb
          .update(transactions)
          .set({
            category: newCategory,
            subCategory: newSubCategory ?? sib.subCategory,
            merchantName: newDisplayName ? newDisplayName : sib.merchantName,
            categorizationStage: "vpa_mapping",
            confidence: 1.0,
            isUserVerified: true,
            reasoningBadge: `Backfilled from learned VPA rule: ${labelForBadge} → ${newCategory}`,
            originalInferredCategory: sibOriginal,
            updatedAt: now,
          })
          .where(eq(transactions.id, sib.id))
          .run();

        backfilledIds.push(sib.id);
      }
    }

    // 3. Log correction event
    txDb
      .insert(correctionEvents)
      .values({
        id: crypto.randomUUID(),
        transactionId: existing.id,
        vpa: normVpa,
        previousCategory,
        newCategory,
        newDisplayName,
        backfilledCount: backfilledIds.length,
        createdAt: now,
      })
      .run();

    const updatedTx = txDb
      .select()
      .from(transactions)
      .where(eq(transactions.id, existing.id))
      .get()!;

    return {
      transaction: updatedTx,
      vpaMapping,
      backfilledCount: backfilledIds.length,
      backfilledIds,
    };
  });
}

export interface UpsertVpaMappingInput {
  vpa: string;
  category: string;
  subCategory?: string | null;
  displayName?: string | null;
  notes?: string | null;
}

/**
 * Creates or updates a VPA mapping directly from the VPA Mappings Manager
 * and automatically backfills all matching historical transactions.
 */
export function upsertVpaMappingAndBackfill(
  db: AppDatabase,
  input: UpsertVpaMappingInput
): { mapping: VpaMapping; backfilledCount: number } {
  const normVpa = input.vpa.trim().toLowerCase();
  if (!normVpa || !normVpa.includes("@")) {
    throw new Error("Invalid VPA: expected format like name@handle (e.g. ramesh@okaxis)");
  }

  const newCategory = normalizeCategory(input.category);
  const newSubCategory = input.subCategory?.trim() || null;
  const newDisplayName = input.displayName?.trim() || null;
  const now = Date.now();

  return db.transaction((txDb) => {
    const existing = txDb
      .select()
      .from(vpaMappings)
      .where(eq(vpaMappings.vpa, normVpa))
      .get();

    let mapping: VpaMapping;
    if (existing) {
      txDb
        .update(vpaMappings)
        .set({
          category: newCategory,
          subCategory: newSubCategory ?? existing.subCategory,
          displayName: newDisplayName ?? existing.displayName,
          source: "user_corrected",
          confidence: 1.0,
          notes: input.notes !== undefined ? input.notes : existing.notes,
          correctionCount: existing.correctionCount + 1,
          updatedAt: now,
        })
        .where(eq(vpaMappings.id, existing.id))
        .run();
      mapping = txDb
        .select()
        .from(vpaMappings)
        .where(eq(vpaMappings.id, existing.id))
        .get()!;
    } else {
      mapping = {
        id: crypto.randomUUID(),
        vpa: normVpa,
        displayName: newDisplayName,
        category: newCategory,
        subCategory: newSubCategory,
        source: "user_created",
        confidence: 1.0,
        notes: input.notes ?? null,
        correctionCount: 1,
        createdAt: now,
        updatedAt: now,
      };
      txDb.insert(vpaMappings).values(mapping).run();
    }

    const matchingTxs = txDb
      .select()
      .from(transactions)
      .where(sql`lower(${transactions.vpa}) = ${normVpa}`)
      .all();

    const labelForBadge = mapping.displayName || normVpa;
    for (const tx of matchingTxs) {
      const orig =
        tx.originalInferredCategory ??
        (tx.categorizationStage === "llm_inferred" ? tx.category : null);
      txDb
        .update(transactions)
        .set({
          category: newCategory,
          subCategory: newSubCategory ?? tx.subCategory,
          merchantName: newDisplayName ? newDisplayName : tx.merchantName,
          categorizationStage: "vpa_mapping",
          confidence: 1.0,
          isUserVerified: true,
          reasoningBadge: `Backfilled from learned VPA rule: ${labelForBadge} → ${newCategory}`,
          originalInferredCategory: orig,
          updatedAt: now,
        })
        .where(eq(transactions.id, tx.id))
        .run();
    }

    return { mapping, backfilledCount: matchingTxs.length };
  });
}

/**
 * Updates only the Split/Exclude accounting mode for a single transaction
 * without altering category or VPA mappings.
 */
export function updateTransactionAccountingMode(
  db: AppDatabase,
  transactionId: string,
  accountingMode: AccountingMode
): Transaction {
  const existing = db
    .select()
    .from(transactions)
    .where(eq(transactions.id, transactionId))
    .get();

  if (!existing) {
    throw new Error(`Transaction not found: ${transactionId}`);
  }

  db.update(transactions)
    .set({
      accountingMode,
      updatedAt: Date.now(),
    })
    .where(eq(transactions.id, transactionId))
    .run();

  return db
    .select()
    .from(transactions)
    .where(eq(transactions.id, transactionId))
    .get()!;
}
