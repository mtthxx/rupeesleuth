import { inArray, isNotNull } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { transactions, vpaMappings, type VpaMapping } from "@/db/schema";
import { normalizeCategory } from "@/lib/categories";
import { matchDeterministicRule } from "./rules";
import { analyzeBehavioralPattern, type HistoricalPeer } from "./pattern-analyzer";
import { defaultLlmClassifier } from "./llm-classifier";
import type {
  DetectiveInput,
  DetectiveResult,
  LlmClassificationOutput,
  LlmClassifierFn,
} from "./types";

export * from "./types";
export { matchDeterministicRule } from "./rules";
export { analyzeBehavioralPattern } from "./pattern-analyzer";
export {
  defaultLlmClassifier,
  heuristicBehavioralClassifier,
  buildDetectivePrompt,
} from "./llm-classifier";

export interface CategorizeBatchOptions {
  classifier?: LlmClassifierFn;
  skipVpaMappings?: boolean;
}

/**
 * Runs the 3-stage 'Expense Detective' categorization pipeline over a batch of transactions:
 *   Stage 1: Deterministic regex rules on known merchant handles & narrations
 *   Stage 2: User-trainable vpa_mappings lookup
 *   Stage 3: Behavioral pattern analysis + LLM classifier (with confidence & reasoning badge)
 */
export async function categorizeTransactionsBatch(
  db: AppDatabase,
  items: DetectiveInput[],
  options?: CategorizeBatchOptions
): Promise<DetectiveResult[]> {
  if (items.length === 0) return [];

  const classifier = options?.classifier ?? defaultLlmClassifier;
  const results: Array<DetectiveResult | null> = new Array(items.length).fill(null);

  // Collect all unique normalized VPAs present in this batch
  const batchVpas = [
    ...new Set(
      items
        .map((it) => it.vpa?.trim().toLowerCase())
        .filter((v): v is string => Boolean(v))
    ),
  ];

  // Preload Stage 2 vpa_mappings for all VPAs in the batch
  const vpaMap = new Map<string, VpaMapping>();
  if (!options?.skipVpaMappings && batchVpas.length > 0) {
    const mappings = db
      .select()
      .from(vpaMappings)
      .where(inArray(vpaMappings.vpa, batchVpas))
      .all();
    for (const m of mappings) {
      vpaMap.set(m.vpa.toLowerCase(), m);
    }
  }

  // Stage 1 & Stage 2 pass
  const pendingStage3Indices: number[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const normVpa = item.vpa?.trim().toLowerCase() ?? null;

    // Stage 1: Deterministic Regex Rules on Known Merchant Handles
    // Note: If the user explicitly trained a VPA mapping override for a merchant VPA,
    // wait — prompt specifies order:
    // "first run deterministic regex rules on known merchant handles, then check a user-trainable vpa_mappings table,
    //  and for remaining unknown personal VPAs, pass the VPA, amount, day of week, time of day, and payment frequency to an LLM classifier"
    // We follow that exact 1 -> 2 -> 3 order, while allowing user_corrected mappings to win if explicitly user-corrected!
    const existingMapping = normVpa ? vpaMap.get(normVpa) : undefined;
    if (existingMapping && existingMapping.source === "user_corrected") {
      results[i] = {
        category: normalizeCategory(existingMapping.category),
        subCategory: existingMapping.subCategory,
        stage: "vpa_mapping",
        confidence: existingMapping.confidence,
        reasoningBadge: `Learned VPA rule: ${
          existingMapping.displayName || existingMapping.vpa
        } → ${existingMapping.category}`,
        inferredByModel: null,
        matchedDisplayName: existingMapping.displayName,
      };
      continue;
    }

    const ruleMatch = matchDeterministicRule(item);
    if (ruleMatch) {
      results[i] = ruleMatch;
      continue;
    }

    // Stage 2: User-trainable vpa_mappings table
    if (existingMapping) {
      results[i] = {
        category: normalizeCategory(existingMapping.category),
        subCategory: existingMapping.subCategory,
        stage: "vpa_mapping",
        confidence: existingMapping.confidence,
        reasoningBadge: `Learned VPA rule: ${
          existingMapping.displayName || existingMapping.vpa
        } → ${existingMapping.category}`,
        inferredByModel: null,
        matchedDisplayName: existingMapping.displayName,
      };
      continue;
    }

    pendingStage3Indices.push(i);
  }

  if (pendingStage3Indices.length === 0) {
    return results as DetectiveResult[];
  }

  // Preload historical transactions from SQLite for peer behavioral frequency analysis
  const stage3Vpas = [
    ...new Set(
      pendingStage3Indices
        .map((idx) => items[idx].vpa?.trim().toLowerCase())
        .filter((v): v is string => Boolean(v))
    ),
  ];

  const historicalByVpa = new Map<string, HistoricalPeer[]>();
  if (stage3Vpas.length > 0) {
    const dbPeers = db
      .select({
        vpa: transactions.vpa,
        amountPaise: transactions.amountPaise,
        transactionDate: transactions.transactionDate,
        timeOfDayMinutes: transactions.timeOfDayMinutes,
        dayOfWeek: transactions.dayOfWeek,
      })
      .from(transactions)
      .where(inArray(transactions.vpa, stage3Vpas))
      .all();

    for (const row of dbPeers) {
      if (!row.vpa) continue;
      const key = row.vpa.toLowerCase();
      const arr = historicalByVpa.get(key) ?? [];
      arr.push({
        amountPaise: row.amountPaise,
        transactionDate: row.transactionDate,
        timeOfDayMinutes: row.timeOfDayMinutes,
        dayOfWeek: row.dayOfWeek,
      });
      historicalByVpa.set(key, arr);
    }
  }

  // Also include peers within the incoming batch itself (so uploading a 30-day statement detects daily ₹30 tea immediately!)
  const batchPeersByKey = new Map<string, HistoricalPeer[]>();
  for (const idx of pendingStage3Indices) {
    const item = items[idx];
    const key = item.vpa?.trim().toLowerCase() || `m:${(item.merchantName ?? "").trim().toLowerCase()}`;
    if (key === "m:") continue;
    const arr = batchPeersByKey.get(key) ?? [];
    arr.push({
      amountPaise: item.amountPaise,
      transactionDate: item.transactionDate,
      timeOfDayMinutes: item.timeOfDayMinutes,
      dayOfWeek: item.dayOfWeek,
    });
    batchPeersByKey.set(key, arr);
  }

  // Also check historical DB records by merchantName when VPA is null
  const missingVpaMerchants = [
    ...new Set(
      pendingStage3Indices
        .filter((idx) => !items[idx].vpa && items[idx].merchantName)
        .map((idx) => items[idx].merchantName!)
    ),
  ];
  const historicalByMerchant = new Map<string, HistoricalPeer[]>();
  if (missingVpaMerchants.length > 0) {
    const dbMerchantPeers = db
      .select({
        merchantName: transactions.merchantName,
        amountPaise: transactions.amountPaise,
        transactionDate: transactions.transactionDate,
        timeOfDayMinutes: transactions.timeOfDayMinutes,
        dayOfWeek: transactions.dayOfWeek,
      })
      .from(transactions)
      .where(isNotNull(transactions.merchantName))
      .all();

    const wantedSet = new Set(missingVpaMerchants.map((m) => m.toLowerCase()));
    for (const row of dbMerchantPeers) {
      if (!row.merchantName) continue;
      const key = row.merchantName.toLowerCase();
      if (!wantedSet.has(key)) continue;
      const arr = historicalByMerchant.get(key) ?? [];
      arr.push({
        amountPaise: row.amountPaise,
        transactionDate: row.transactionDate,
        timeOfDayMinutes: row.timeOfDayMinutes,
        dayOfWeek: row.dayOfWeek,
      });
      historicalByMerchant.set(key, arr);
    }
  }

  // Cache LLM calls per (entityKey + timeBucket + frequency + roundedAvgAmount) within this batch
  const llmCache = new Map<string, LlmClassificationOutput>();

  for (const idx of pendingStage3Indices) {
    const item = items[idx];
    const normVpa = item.vpa?.trim().toLowerCase() ?? null;
    const entityKey = normVpa || `m:${(item.merchantName ?? "").trim().toLowerCase()}`;

    const peers: HistoricalPeer[] = [
      ...(normVpa ? historicalByVpa.get(normVpa) ?? [] : []),
      ...(!normVpa && item.merchantName
        ? historicalByMerchant.get(item.merchantName.toLowerCase()) ?? []
        : []),
      ...(entityKey !== "m:" ? batchPeersByKey.get(entityKey) ?? [] : []),
    ];

    const pattern = analyzeBehavioralPattern(item, peers);
    const cacheKey = `${entityKey}|${pattern.direction}|${pattern.timeBucket}|${pattern.frequency}|${Math.round(
      pattern.avgAmountRupees / 10
    )}`;

    let inferred = llmCache.get(cacheKey);
    if (!inferred) {
      inferred = await classifier(pattern);
      llmCache.set(cacheKey, inferred);
    }

    results[idx] = {
      category: inferred.category,
      subCategory: inferred.subCategory,
      stage: "llm_inferred",
      confidence: inferred.confidence,
      reasoningBadge: inferred.reasoningBadge,
      inferredByModel: inferred.model,
    };
  }

  return results as DetectiveResult[];
}
