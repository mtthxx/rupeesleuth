import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import fs from "fs";
import path from "path";
import * as schema from "./schema";

export type AppDatabase = BetterSQLite3Database<typeof schema>;

const INIT_SQL = `
CREATE TABLE IF NOT EXISTS import_batches (
  id TEXT PRIMARY KEY NOT NULL,
  source_type TEXT NOT NULL,
  source_name TEXT NOT NULL,
  bank_name TEXT,
  total_records INTEGER NOT NULL DEFAULT 0,
  imported_count INTEGER NOT NULL DEFAULT 0,
  duplicate_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS vpa_mappings (
  id TEXT PRIMARY KEY NOT NULL,
  vpa TEXT NOT NULL,
  display_name TEXT,
  category TEXT NOT NULL,
  sub_category TEXT,
  source TEXT NOT NULL DEFAULT 'user_corrected',
  confidence REAL NOT NULL DEFAULT 1.0,
  notes TEXT,
  correction_count INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_vpa_mappings_vpa ON vpa_mappings (vpa);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY NOT NULL,
  import_batch_id TEXT REFERENCES import_batches(id) ON DELETE SET NULL,
  source_type TEXT NOT NULL,
  raw_text TEXT NOT NULL,
  dedupe_hash TEXT NOT NULL,
  direction TEXT NOT NULL DEFAULT 'debit',
  amount_paise INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  transaction_date TEXT NOT NULL,
  transaction_timestamp TEXT,
  time_of_day_minutes INTEGER,
  day_of_week INTEGER NOT NULL,
  upi_ref_id TEXT,
  merchant_name TEXT,
  vpa TEXT,
  bank_name TEXT,
  payment_method TEXT NOT NULL DEFAULT 'UPI',
  account_last4 TEXT,
  category TEXT NOT NULL DEFAULT 'Uncategorized',
  sub_category TEXT,
  categorization_stage TEXT NOT NULL DEFAULT 'uncategorized',
  confidence REAL NOT NULL DEFAULT 0,
  reasoning_badge TEXT,
  inferred_by_model TEXT,
  is_user_verified INTEGER NOT NULL DEFAULT 0,
  original_inferred_category TEXT,
  accounting_mode TEXT NOT NULL DEFAULT 'personal',
  notes TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_dedupe_hash ON transactions (dedupe_hash);
CREATE INDEX IF NOT EXISTS idx_transactions_vpa ON transactions (vpa);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions (transaction_date);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions (category);
CREATE INDEX IF NOT EXISTS idx_transactions_upi_ref ON transactions (upi_ref_id);
CREATE INDEX IF NOT EXISTS idx_transactions_stage ON transactions (categorization_stage);

CREATE TABLE IF NOT EXISTS correction_events (
  id TEXT PRIMARY KEY NOT NULL,
  transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  vpa TEXT,
  previous_category TEXT NOT NULL,
  new_category TEXT NOT NULL,
  new_display_name TEXT,
  backfilled_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_correction_events_vpa ON correction_events (vpa);
CREATE INDEX IF NOT EXISTS idx_correction_events_tx ON correction_events (transaction_id);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
`;

export function initializeSchema(sqlite: Database.Database): void {
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.exec(INIT_SQL);

  // Safe forward migration for existing SQLite databases created before accounting_mode
  const cols = sqlite
    .prepare("PRAGMA table_info(transactions)")
    .all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === "accounting_mode")) {
    sqlite.exec(
      "ALTER TABLE transactions ADD COLUMN accounting_mode TEXT NOT NULL DEFAULT 'personal';"
    );
  }
}

export function createDatabase(dbPath?: string): {
  db: AppDatabase;
  sqlite: Database.Database;
} {
  const targetPath =
    dbPath ?? process.env.DATABASE_URL ?? path.join(process.cwd(), "data", "expense-tracker.db");

  if (targetPath !== ":memory:") {
    const resolved = path.isAbsolute(targetPath)
      ? targetPath
      : path.resolve(process.cwd(), targetPath);
    const dir = path.dirname(resolved);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const sqlite = new Database(resolved);
    initializeSchema(sqlite);
    return { db: drizzle(sqlite, { schema }), sqlite };
  }

  const sqlite = new Database(":memory:");
  initializeSchema(sqlite);
  return { db: drizzle(sqlite, { schema }), sqlite };
}

const globalForDb = globalThis as unknown as {
  __expenseTrackerDb?: AppDatabase;
  __expenseTrackerSqlite?: Database.Database;
};

export function getDb(): AppDatabase {
  if (!globalForDb.__expenseTrackerDb) {
    const { db, sqlite } = createDatabase();
    globalForDb.__expenseTrackerDb = db;
    globalForDb.__expenseTrackerSqlite = sqlite;
  }
  return globalForDb.__expenseTrackerDb;
}

export function getSqlite(): Database.Database {
  if (!globalForDb.__expenseTrackerSqlite) {
    getDb();
  }
  return globalForDb.__expenseTrackerSqlite!;
}
