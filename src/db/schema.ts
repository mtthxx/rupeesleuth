import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export type ImportSourceType =
  | "csv_bank_statement"
  | "gpay_takeout"
  | "bank_sms"
  | "seed"
  | "manual";

export type TransactionDirection = "debit" | "credit";

export type AccountingMode = "personal" | "split_50" | "excluded";

export type PaymentMethod = "UPI" | "IMPS" | "NEFT" | "CARD" | "ATM" | "OTHER";

export type CategorizationStage =
  | "regex_rule"
  | "vpa_mapping"
  | "llm_inferred"
  | "user_corrected"
  | "uncategorized";

export type VpaMappingSource =
  | "user_corrected"
  | "user_created"
  | "llm_promoted"
  | "system_rule";

export const importBatches = sqliteTable("import_batches", {
  id: text("id").primaryKey(),
  sourceType: text("source_type").$type<ImportSourceType>().notNull(),
  sourceName: text("source_name").notNull(),
  bankName: text("bank_name"),
  totalRecords: integer("total_records").notNull().default(0),
  importedCount: integer("imported_count").notNull().default(0),
  duplicateCount: integer("duplicate_count").notNull().default(0),
  failedCount: integer("failed_count").notNull().default(0),
  createdAt: integer("created_at").notNull(),
});

export const vpaMappings = sqliteTable(
  "vpa_mappings",
  {
    id: text("id").primaryKey(),
    vpa: text("vpa").notNull(),
    displayName: text("display_name"),
    category: text("category").notNull(),
    subCategory: text("sub_category"),
    source: text("source").$type<VpaMappingSource>().notNull().default("user_corrected"),
    confidence: real("confidence").notNull().default(1.0),
    notes: text("notes"),
    correctionCount: integer("correction_count").notNull().default(1),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [uniqueIndex("idx_vpa_mappings_vpa").on(table.vpa)]
);

export const transactions = sqliteTable(
  "transactions",
  {
    id: text("id").primaryKey(),
    importBatchId: text("import_batch_id").references(() => importBatches.id, {
      onDelete: "set null",
    }),
    sourceType: text("source_type").$type<ImportSourceType>().notNull(),
    rawText: text("raw_text").notNull(),
    dedupeHash: text("dedupe_hash").notNull(),

    direction: text("direction").$type<TransactionDirection>().notNull().default("debit"),
    amountPaise: integer("amount_paise").notNull(),
    currency: text("currency").notNull().default("INR"),

    transactionDate: text("transaction_date").notNull(), // YYYY-MM-DD (IST)
    transactionTimestamp: text("transaction_timestamp"), // ISO-8601 with +05:30 if time known
    timeOfDayMinutes: integer("time_of_day_minutes"), // 0..1439 in IST
    dayOfWeek: integer("day_of_week").notNull(), // 0 (Sun) .. 6 (Sat)

    upiRefId: text("upi_ref_id"),
    merchantName: text("merchant_name"),
    vpa: text("vpa"),
    bankName: text("bank_name"),
    paymentMethod: text("payment_method").$type<PaymentMethod>().notNull().default("UPI"),
    accountLast4: text("account_last4"),

    category: text("category").notNull().default("Uncategorized"),
    subCategory: text("sub_category"),
    categorizationStage: text("categorization_stage")
      .$type<CategorizationStage>()
      .notNull()
      .default("uncategorized"),
    confidence: real("confidence").notNull().default(0),
    reasoningBadge: text("reasoning_badge"),
    inferredByModel: text("inferred_by_model"),
    isUserVerified: integer("is_user_verified", { mode: "boolean" })
      .notNull()
      .default(false),
    originalInferredCategory: text("original_inferred_category"),
    accountingMode: text("accounting_mode")
      .$type<AccountingMode>()
      .notNull()
      .default("personal"),
    notes: text("notes"),

    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("idx_transactions_dedupe_hash").on(table.dedupeHash),
    index("idx_transactions_vpa").on(table.vpa),
    index("idx_transactions_date").on(table.transactionDate),
    index("idx_transactions_category").on(table.category),
    index("idx_transactions_upi_ref").on(table.upiRefId),
    index("idx_transactions_stage").on(table.categorizationStage),
  ]
);

export const correctionEvents = sqliteTable(
  "correction_events",
  {
    id: text("id").primaryKey(),
    transactionId: text("transaction_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    vpa: text("vpa"),
    previousCategory: text("previous_category").notNull(),
    newCategory: text("new_category").notNull(),
    newDisplayName: text("new_display_name"),
    backfilledCount: integer("backfilled_count").notNull().default(0),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_correction_events_vpa").on(table.vpa),
    index("idx_correction_events_tx").on(table.transactionId),
  ]
);

export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export type ImportBatch = typeof importBatches.$inferSelect;
export type NewImportBatch = typeof importBatches.$inferInsert;

export type VpaMapping = typeof vpaMappings.$inferSelect;
export type NewVpaMapping = typeof vpaMappings.$inferInsert;

export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;

export type CorrectionEvent = typeof correctionEvents.$inferSelect;
export type NewCorrectionEvent = typeof correctionEvents.$inferInsert;

export type AppSetting = typeof appSettings.$inferSelect;
