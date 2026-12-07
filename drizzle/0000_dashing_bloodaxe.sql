CREATE TABLE `correction_events` (
	`id` text PRIMARY KEY NOT NULL,
	`transaction_id` text NOT NULL,
	`vpa` text,
	`previous_category` text NOT NULL,
	`new_category` text NOT NULL,
	`new_display_name` text,
	`backfilled_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_correction_events_vpa` ON `correction_events` (`vpa`);--> statement-breakpoint
CREATE INDEX `idx_correction_events_tx` ON `correction_events` (`transaction_id`);--> statement-breakpoint
CREATE TABLE `import_batches` (
	`id` text PRIMARY KEY NOT NULL,
	`source_type` text NOT NULL,
	`source_name` text NOT NULL,
	`bank_name` text,
	`total_records` integer DEFAULT 0 NOT NULL,
	`imported_count` integer DEFAULT 0 NOT NULL,
	`duplicate_count` integer DEFAULT 0 NOT NULL,
	`failed_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`import_batch_id` text,
	`source_type` text NOT NULL,
	`raw_text` text NOT NULL,
	`dedupe_hash` text NOT NULL,
	`direction` text DEFAULT 'debit' NOT NULL,
	`amount_paise` integer NOT NULL,
	`currency` text DEFAULT 'INR' NOT NULL,
	`transaction_date` text NOT NULL,
	`transaction_timestamp` text,
	`time_of_day_minutes` integer,
	`day_of_week` integer NOT NULL,
	`upi_ref_id` text,
	`merchant_name` text,
	`vpa` text,
	`bank_name` text,
	`payment_method` text DEFAULT 'UPI' NOT NULL,
	`account_last4` text,
	`category` text DEFAULT 'Uncategorized' NOT NULL,
	`sub_category` text,
	`categorization_stage` text DEFAULT 'uncategorized' NOT NULL,
	`confidence` real DEFAULT 0 NOT NULL,
	`reasoning_badge` text,
	`inferred_by_model` text,
	`is_user_verified` integer DEFAULT false NOT NULL,
	`original_inferred_category` text,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`import_batch_id`) REFERENCES `import_batches`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_transactions_dedupe_hash` ON `transactions` (`dedupe_hash`);--> statement-breakpoint
CREATE INDEX `idx_transactions_vpa` ON `transactions` (`vpa`);--> statement-breakpoint
CREATE INDEX `idx_transactions_date` ON `transactions` (`transaction_date`);--> statement-breakpoint
CREATE INDEX `idx_transactions_category` ON `transactions` (`category`);--> statement-breakpoint
CREATE INDEX `idx_transactions_upi_ref` ON `transactions` (`upi_ref_id`);--> statement-breakpoint
CREATE INDEX `idx_transactions_stage` ON `transactions` (`categorization_stage`);--> statement-breakpoint
CREATE TABLE `vpa_mappings` (
	`id` text PRIMARY KEY NOT NULL,
	`vpa` text NOT NULL,
	`display_name` text,
	`category` text NOT NULL,
	`sub_category` text,
	`source` text DEFAULT 'user_corrected' NOT NULL,
	`confidence` real DEFAULT 1 NOT NULL,
	`notes` text,
	`correction_count` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_vpa_mappings_vpa` ON `vpa_mappings` (`vpa`);