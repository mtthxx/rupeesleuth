"use client";

import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Pencil,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { AccountingMode } from "@/db/schema";
import { MOTION_EASE, PILL_SPRING, SpotlightCard } from "./motion/MotionPrimitives";
import {
  CATEGORY_META,
  EXPENSE_CATEGORIES,
  formatINR,
  normalizeCategory,
} from "@/lib/categories";
import {
  formatShortDate,
  formatTimeFromMinutes,
  sourceTypeLabel,
  type TransactionDTO,
} from "./types";

export interface LedgerFilters {
  search: string;
  category: string;
  stage: string;
  sourceType: string;
  accountingMode: string;
  vpa: string;
  unverifiedOnly: boolean;
  lowConfidenceOnly: boolean;
  dayOfWeek: number | null;
  timeSlot: string;
  heatmapLabel: string;
}

interface TransactionsTabProps {
  transactions: TransactionDTO[];
  total: number;
  lowConfidenceCount: number;
  unverifiedAiCount: number;
  excludedCount: number;
  splitCount: number;
  loading: boolean;
  filters: LedgerFilters;
  onFiltersChange: (next: LedgerFilters) => void;
  onQuickConfirmOrRelabel: (
    tx: TransactionDTO,
    category: string
  ) => Promise<void>;
  onUpdateAccountingMode: (
    tx: TransactionDTO,
    accountingMode: AccountingMode
  ) => Promise<void>;
  onSelectForCorrection: (tx: TransactionDTO) => void;
  onDeleteTransaction: (id: string) => Promise<void>;
}

const LOW_CONFIDENCE_THRESHOLD = 0.8;

function DetectiveReasoningChip({ tx }: { tx: TransactionDTO }) {
  const confPct = Math.round(tx.confidence * 100);
  const isLowConf =
    tx.categorizationStage === "llm_inferred" &&
    !tx.isUserVerified &&
    tx.confidence < LOW_CONFIDENCE_THRESHOLD;

  if (tx.categorizationStage === "llm_inferred") {
    return (
      <div className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-md border border-[#E4E4E7] bg-[#F4F4F5] px-2 py-0.5 text-[11px] text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            isLowConf
              ? "bg-[#D97706] dark:bg-[#FBBF24]"
              : "bg-[#71717A]"
          }`}
        />
        <span className="truncate">{tx.reasoningBadge || "Inferred by Detective"}</span>
        <span
          className={`shrink-0 font-mono text-[10px] font-semibold tabular-nums ${
            isLowConf
              ? "text-[#D97706] dark:text-[#FBBF24]"
              : "text-[#09090B] dark:text-[#FAFAFA]"
          }`}
        >
          {confPct}%
        </span>
      </div>
    );
  }
  if (tx.categorizationStage === "vpa_mapping") {
    return (
      <div className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-md border border-[#E4E4E7] bg-[#F4F4F5] px-2 py-0.5 text-[11px] text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#71717A]" />
        <span className="truncate">{tx.reasoningBadge || "Matched VPA Mapping"}</span>
      </div>
    );
  }
  if (tx.categorizationStage === "user_corrected") {
    return (
      <div className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-md border border-[#E4E4E7] bg-[#F4F4F5] px-2 py-0.5 text-[11px] text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#059669] dark:bg-[#34D399]" />
        <span className="truncate">{tx.reasoningBadge || "Confirmed by you"}</span>
      </div>
    );
  }
  if (tx.categorizationStage === "regex_rule") {
    return (
      <div className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-md border border-[#E4E4E7] bg-[#F4F4F5] px-2 py-0.5 text-[11px] text-[#71717A] dark:border-[#27272A] dark:bg-[#18181B]">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#71717A]" />
        <span className="truncate">{tx.reasoningBadge || "Known merchant rule"}</span>
      </div>
    );
  }
  return null;
}

export function TransactionsTab({
  transactions,
  total,
  lowConfidenceCount,
  unverifiedAiCount,
  excludedCount,
  splitCount,
  loading,
  filters,
  onFiltersChange,
  onQuickConfirmOrRelabel,
  onUpdateAccountingMode,
  onSelectForCorrection,
  onDeleteTransaction,
}: TransactionsTabProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const activeQueueKey = filters.lowConfidenceOnly
    ? "low_conf"
    : filters.unverifiedOnly
      ? "all_ai"
      : filters.accountingMode === "split_50"
        ? "split_50"
        : filters.accountingMode === "excluded"
          ? "excluded"
          : "all";

  const hasActiveFilters =
    Boolean(filters.search) ||
    filters.category !== "all" ||
    filters.stage !== "all" ||
    filters.sourceType !== "all" ||
    filters.accountingMode !== "all" ||
    Boolean(filters.vpa) ||
    filters.unverifiedOnly ||
    filters.lowConfidenceOnly ||
    filters.dayOfWeek !== null ||
    Boolean(filters.timeSlot);

  async function runQuickAction(tx: TransactionDTO, nextCategory: string) {
    setBusyRowId(tx.id);
    try {
      await onQuickConfirmOrRelabel(tx, nextCategory);
    } finally {
      setBusyRowId(null);
    }
  }

  async function runAccountingToggle(
    tx: TransactionDTO,
    nextMode: AccountingMode
  ) {
    if (tx.accountingMode === nextMode) return;
    setBusyRowId(tx.id);
    try {
      await onUpdateAccountingMode(tx, nextMode);
    } finally {
      setBusyRowId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Quick Review Queue Switcher Banner with shared layoutId pill */}
      <SpotlightCard className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onFiltersChange({
                  ...filters,
                  unverifiedOnly: false,
                  lowConfidenceOnly: false,
                  accountingMode: "all",
                  stage: "all",
                })
              }
              className={`relative rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                activeQueueKey === "all"
                  ? "text-[#09090B] dark:text-[#FAFAFA]"
                  : "text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
              }`}
            >
              {activeQueueKey === "all" && (
                <motion.span
                  layoutId="ledger-queue-pill"
                  transition={PILL_SPRING}
                  className="absolute inset-0 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] dark:border-[#27272A] dark:bg-[#18181B]"
                />
              )}
              <span className="relative z-10">All Expenses</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onFiltersChange({
                  ...filters,
                  lowConfidenceOnly: true,
                  unverifiedOnly: false,
                  accountingMode: "all",
                  stage: "llm_inferred",
                })
              }
              className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                activeQueueKey === "low_conf"
                  ? "text-[#09090B] dark:text-[#FAFAFA]"
                  : "text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
              }`}
            >
              {activeQueueKey === "low_conf" && (
                <motion.span
                  layoutId="ledger-queue-pill"
                  transition={PILL_SPRING}
                  className="absolute inset-0 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] dark:border-[#27272A] dark:bg-[#18181B]"
                />
              )}
              <span className="relative z-10 h-1.5 w-1.5 rounded-full bg-[#D97706] dark:bg-[#FBBF24]" />
              <span className="relative z-10">Needs Review (Low Conf)</span>
              <span
                className={`relative z-10 rounded-full border border-[#E4E4E7] bg-white px-1.5 py-0.5 text-[10px] font-medium tabular-nums dark:border-[#27272A] dark:bg-[#111113] ${
                  lowConfidenceCount > 0
                    ? "text-[#D97706] dark:text-[#FBBF24]"
                    : "text-[#71717A]"
                }`}
              >
                {lowConfidenceCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onFiltersChange({
                  ...filters,
                  unverifiedOnly: true,
                  lowConfidenceOnly: false,
                  accountingMode: "all",
                  stage: "llm_inferred",
                })
              }
              className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                activeQueueKey === "all_ai"
                  ? "text-[#09090B] dark:text-[#FAFAFA]"
                  : "text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
              }`}
            >
              {activeQueueKey === "all_ai" && (
                <motion.span
                  layoutId="ledger-queue-pill"
                  transition={PILL_SPRING}
                  className="absolute inset-0 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] dark:border-[#27272A] dark:bg-[#18181B]"
                />
              )}
              <Sparkles className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">All AI Guesses</span>
              <span className="relative z-10 rounded-full border border-[#E4E4E7] bg-white px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[#52525B] dark:border-[#27272A] dark:bg-[#111113] dark:text-[#A1A1AA]">
                {unverifiedAiCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onFiltersChange({
                  ...filters,
                  accountingMode:
                    filters.accountingMode === "split_50" ? "all" : "split_50",
                  unverifiedOnly: false,
                  lowConfidenceOnly: false,
                })
              }
              className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                activeQueueKey === "split_50"
                  ? "text-[#09090B] dark:text-[#FAFAFA]"
                  : "text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
              }`}
            >
              {activeQueueKey === "split_50" && (
                <motion.span
                  layoutId="ledger-queue-pill"
                  transition={PILL_SPRING}
                  className="absolute inset-0 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] dark:border-[#27272A] dark:bg-[#18181B]"
                />
              )}
              <Scissors className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">Split 50% ({splitCount})</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onFiltersChange({
                  ...filters,
                  accountingMode:
                    filters.accountingMode === "excluded" ? "all" : "excluded",
                  unverifiedOnly: false,
                  lowConfidenceOnly: false,
                })
              }
              className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                activeQueueKey === "excluded"
                  ? "text-[#09090B] dark:text-[#FAFAFA]"
                  : "text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
              }`}
            >
              {activeQueueKey === "excluded" && (
                <motion.span
                  layoutId="ledger-queue-pill"
                  transition={PILL_SPRING}
                  className="absolute inset-0 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] dark:border-[#27272A] dark:bg-[#18181B]"
                />
              )}
              <Ban className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">Excluded ({excludedCount})</span>
            </button>
          </div>

          <p className="text-xs text-[#71717A]">
            Confirm or relabel any row in 1 click to train{" "}
            <code className="rounded border border-[#E4E4E7] bg-[#F4F4F5] px-1 py-0.5 font-mono text-[11px] text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
              vpa_mappings
            </code>{" "}
            &amp; backfill prior txns
          </p>
        </div>
      </SpotlightCard>

      {/* Search & Filter Toolbar */}
      <SpotlightCard className="p-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) =>
                onFiltersChange({ ...filters, search: e.target.value })
              }
              placeholder="Search merchant, VPA (@okaxis), UTR ref, or Detective reasoning..."
              className="w-full rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] py-2 pl-9 pr-3 text-sm text-[#09090B] placeholder:text-[#71717A] focus:border-[#3F3F46] focus:bg-white focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FAFAFA] dark:focus:bg-[#09090B]"
            />
          </div>

          <select
            value={filters.category}
            onChange={(e) =>
              onFiltersChange({ ...filters, category: e.target.value })
            }
            className="rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-xs font-medium text-[#52525B] focus:border-[#3F3F46] focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]"
          >
            <option value="all">All Categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={filters.stage}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                stage: e.target.value,
                unverifiedOnly: false,
                lowConfidenceOnly: false,
              })
            }
            className="rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-xs font-medium text-[#52525B] focus:border-[#3F3F46] focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]"
          >
            <option value="all">All Detective Stages</option>
            <option value="llm_inferred">Stage 3 · Detective AI</option>
            <option value="vpa_mapping">Stage 2 · VPA Mapping</option>
            <option value="regex_rule">Stage 1 · Merchant Rule</option>
            <option value="user_corrected">User Verified</option>
          </select>

          <select
            value={filters.sourceType}
            onChange={(e) =>
              onFiltersChange({ ...filters, sourceType: e.target.value })
            }
            className="rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-xs font-medium text-[#52525B] focus:border-[#3F3F46] focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]"
          >
            <option value="all">All Sources</option>
            <option value="csv_bank_statement">Bank CSV</option>
            <option value="gpay_takeout">GPay Takeout</option>
            <option value="bank_sms">Bank SMS</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() =>
                onFiltersChange({
                  search: "",
                  category: "all",
                  stage: "all",
                  sourceType: "all",
                  accountingMode: "all",
                  vpa: "",
                  unverifiedOnly: false,
                  lowConfidenceOnly: false,
                  dayOfWeek: null,
                  timeSlot: "",
                  heatmapLabel: "",
                })
              }
              className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-2 text-xs font-medium text-[#71717A] transition-colors hover:bg-[#F4F4F5] hover:text-[#09090B] dark:border-[#27272A] dark:bg-[#18181B] dark:hover:text-[#FAFAFA]"
            >
              <X className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
        </div>

        {(filters.vpa || filters.heatmapLabel) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            {filters.vpa && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2.5 py-0.5 font-mono font-medium text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
                VPA: {filters.vpa}
                <button
                  type="button"
                  onClick={() => onFiltersChange({ ...filters, vpa: "" })}
                  className="hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {filters.heatmapLabel && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2.5 py-0.5 font-medium text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
                Heatmap Slot: {filters.heatmapLabel}
                <button
                  type="button"
                  onClick={() =>
                    onFiltersChange({
                      ...filters,
                      dayOfWeek: null,
                      timeSlot: "",
                      heatmapLabel: "",
                    })
                  }
                  className="hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
          </div>
        )}
      </SpotlightCard>

      {/* Ledger Table */}
      <SpotlightCard className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E4E4E7] bg-[#F4F4F5] px-6 py-3.5 dark:border-[#27272A] dark:bg-[#18181B]">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Showing{" "}
            <strong className="font-semibold text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
              {transactions.length}
            </strong>{" "}
            of{" "}
            <strong className="font-semibold text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
              {total}
            </strong>{" "}
            transactions
          </span>
          <span className="hidden text-[11px] text-[#71717A] sm:inline">
            Low-confidence AI guesses (&lt;80%) flagged with Needs Review
          </span>
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-[#71717A]">
            Loading transactions...
          </div>
        ) : transactions.length === 0 ? (
          <div className="py-16 text-center text-sm text-[#71717A]">
            No transactions match the current filters.
          </div>
        ) : (
          <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
            <AnimatePresence initial={false} mode="popLayout">
              {transactions.map((tx) => {
                const meta = CATEGORY_META[normalizeCategory(tx.category)];
                const timeStr = formatTimeFromMinutes(tx.timeOfDayMinutes);
                const isExpanded = expandedId === tx.id;
                const isUnverifiedAi =
                  tx.categorizationStage === "llm_inferred" && !tx.isUserVerified;
                const isLowConfidence =
                  isUnverifiedAi && tx.confidence < LOW_CONFIDENCE_THRESHOLD;
                const isBusy = busyRowId === tx.id;
                const mode = tx.accountingMode ?? "personal";
                const isExcluded = mode === "excluded";
                const isSplit = mode === "split_50";
                const effectivePaise = isExcluded
                  ? 0
                  : isSplit
                    ? Math.round(tx.amountPaise / 2)
                    : tx.amountPaise;

                return (
                  <motion.div
                    key={tx.id}
                    layout="position"
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={
                      prefersReducedMotion
                        ? undefined
                        : {
                            opacity: 0,
                            height: 0,
                            scale: 0.985,
                            overflow: "hidden",
                          }
                    }
                    transition={{ duration: 0.22, ease: MOTION_EASE }}
                    data-testid={`tx-row-${tx.id}`}
                    className={`px-6 py-4 transition-colors ${
                      isExcluded
                        ? "bg-[#FAFAFA] opacity-70 hover:opacity-100 dark:bg-[#09090B]"
                        : "bg-white hover:bg-[#F4F4F5] dark:bg-[#111113] dark:hover:bg-[#18181B]"
                    }`}
                  >
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                      {/* Left: Merchant + Badges + Metadata */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
                            {tx.merchantName || tx.vpa || "Unknown Counterparty"}
                          </span>

                          {isExcluded && (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[#71717A] dark:border-[#27272A] dark:bg-[#18181B]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#71717A]" />
                              Excluded · Personal Transfer
                            </span>
                          )}

                          {isSplit && (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
                              <Scissors className="h-2.5 w-2.5" />
                              Split Bill (50%)
                            </span>
                          )}

                          {isLowConfidence && (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[#D97706] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FBBF24]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#D97706] dark:bg-[#FBBF24]" />
                              Needs Review
                            </span>
                          )}

                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
                          >
                            {tx.category}
                          </span>

                          <span className="rounded-md border border-[#E4E4E7] bg-[#F4F4F5] px-1.5 py-0.5 text-[10px] font-medium text-[#71717A] dark:border-[#27272A] dark:bg-[#18181B]">
                            {sourceTypeLabel(tx.sourceType)}
                          </span>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#71717A]">
                          <span className="tabular-nums">
                            {formatShortDate(tx.transactionDate)}
                            {timeStr ? ` · ${timeStr}` : ""}
                          </span>
                          {tx.vpa && (
                            <button
                              type="button"
                              onClick={() =>
                                onFiltersChange({ ...filters, vpa: tx.vpa! })
                              }
                              className="font-mono text-[11px] text-[#52525B] hover:text-[#09090B] hover:underline dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
                              title="Filter all transactions for this VPA"
                            >
                              {tx.vpa}
                              {(tx.vpaTransactionCount ?? 1) > 1
                                ? ` (${tx.vpaTransactionCount}×)`
                                : ""}
                            </button>
                          )}
                          {tx.upiRefId && (
                            <span className="font-mono text-[11px] text-[#71717A]">
                              UTR {tx.upiRefId}
                            </span>
                          )}
                        </div>

                        <DetectiveReasoningChip tx={tx} />
                      </div>

                      {/* Right: 1-Click Review Actions + Amount + Tools */}
                      <div className="flex flex-wrap items-center justify-between gap-2.5 lg:justify-end">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isUnverifiedAi && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => runQuickAction(tx, tx.category)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#09090B] transition-colors hover:border-[#D4D4D8] hover:bg-[#F4F4F5] disabled:opacity-50 dark:border-[#27272A] dark:bg-[#111113] dark:text-[#FAFAFA] dark:hover:border-[#3F3F46] dark:hover:bg-[#27272A]"
                              title="Confirm category in 1 click, save to vpa_mappings, and backfill prior transactions"
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-[#059669] dark:bg-[#34D399]" />
                              <Check className="h-3 w-3" />
                              {isBusy ? "Saving..." : "Confirm"}
                            </button>
                          )}

                          <select
                            aria-label={`Relabel category for ${tx.merchantName || tx.vpa || "transaction"}`}
                            value={tx.category}
                            disabled={isBusy}
                            onChange={(e) => {
                              if (e.target.value !== tx.category) {
                                runQuickAction(tx, e.target.value);
                              }
                            }}
                            className="max-w-[160px] rounded-lg border border-[#E4E4E7] bg-white px-2 py-1.5 text-xs font-medium text-[#52525B] focus:border-[#3F3F46] focus:outline-none disabled:opacity-50 dark:border-[#27272A] dark:bg-[#111113] dark:text-[#A1A1AA]"
                            title="Relabel category in 1 click (auto-trains VPA & backfills history)"
                          >
                            {EXPENSE_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Split / Exclude Toggle with shared layoutId pill */}
                        {tx.direction === "debit" && (
                          <div
                            className="inline-flex rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] p-0.5 text-[11px] dark:border-[#27272A] dark:bg-[#09090B]"
                            role="group"
                            aria-label={`Forecast accounting mode for ${tx.merchantName || tx.vpa}`}
                          >
                            {[
                              {
                                id: "personal" as const,
                                label: "100%",
                                title: "Count 100% in monthly forecast",
                              },
                              {
                                id: "split_50" as const,
                                label: "Split 50%",
                                title: "Split Bill (50%): count half in monthly forecast",
                              },
                              {
                                id: "excluded" as const,
                                label: "Exclude",
                                title: "Personal Transfer / Excluded: ignore in monthly forecast",
                              },
                            ].map((opt) => {
                              const isActive = mode === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => runAccountingToggle(tx, opt.id)}
                                  className={`relative rounded-md px-2 py-1 font-medium transition-colors ${
                                    isActive
                                      ? "text-[#09090B] dark:text-[#FAFAFA]"
                                      : "text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
                                  }`}
                                  title={opt.title}
                                >
                                  {isActive && (
                                    <motion.span
                                      layoutId={`accounting-pill-${tx.id}`}
                                      transition={PILL_SPRING}
                                      className="absolute inset-0 rounded-md border border-[#E4E4E7] bg-white dark:border-[#27272A] dark:bg-[#18181B]"
                                    />
                                  )}
                                  <span className="relative z-10">{opt.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <div className="min-w-[92px] text-right">
                          {isExcluded ? (
                            <>
                              <div className="text-sm font-medium text-[#71717A] line-through tabular-nums">
                                -{formatINR(tx.amountPaise)}
                              </div>
                              <div className="text-[10px] font-medium text-[#71717A]">
                                ₹0 counted
                              </div>
                            </>
                          ) : isSplit ? (
                            <>
                              <div className="text-base font-semibold text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                                -{formatINR(effectivePaise)}
                              </div>
                              <div className="text-[10px] text-[#71717A] tabular-nums">
                                50% of {formatINR(tx.amountPaise)}
                              </div>
                            </>
                          ) : (
                            <div
                              className={`text-base font-semibold tabular-nums ${
                                tx.direction === "credit"
                                  ? "text-[#059669] dark:text-[#34D399]"
                                  : "text-[#09090B] dark:text-[#FAFAFA]"
                              }`}
                            >
                              {tx.direction === "credit" ? "+" : "-"}
                              {formatINR(tx.amountPaise)}
                            </div>
                          )}
                          {tx.bankName && !isExcluded && !isSplit && (
                            <div className="text-[11px] text-[#71717A]">
                              {tx.bankName}
                              {tx.accountLast4 ? ` · *${tx.accountLast4}` : ""}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectForCorrection(tx)}
                            className="rounded-lg border border-[#E4E4E7] bg-white p-1.5 text-[#52525B] transition-colors hover:border-[#D4D4D8] hover:bg-[#F4F4F5] hover:text-[#09090B] dark:border-[#27272A] dark:bg-[#111113] dark:text-[#A1A1AA] dark:hover:border-[#3F3F46] dark:hover:bg-[#18181B] dark:hover:text-[#FAFAFA]"
                            title="Edit display name, notes, and category"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedId(isExpanded ? null : tx.id)
                            }
                            className="rounded-lg p-1.5 text-[#71717A] transition-colors hover:bg-[#F4F4F5] hover:text-[#09090B] dark:hover:bg-[#27272A] dark:hover:text-[#FAFAFA]"
                            title="Inspect raw parsed payload"
                          >
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(tx.id)}
                            className="rounded-lg p-1.5 text-[#71717A] transition-colors hover:bg-[#F4F4F5] hover:text-[#DC2626] dark:hover:bg-[#27272A] dark:hover:text-[#F87171]"
                            title="Delete transaction"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <AnimatePresence initial={false}>
                      {isExpanded && (
                        <motion.div
                          initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={prefersReducedMotion ? undefined : { opacity: 0, height: 0 }}
                          transition={{ duration: 0.18, ease: MOTION_EASE }}
                          className="overflow-hidden"
                        >
                          <div className="mt-3 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] p-4 text-xs dark:border-[#27272A] dark:bg-[#09090B]">
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                              <div>
                                <span className="text-[#71717A]">Payment Method:</span>{" "}
                                <span className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
                                  {tx.paymentMethod}
                                </span>
                              </div>
                              <div>
                                <span className="text-[#71717A]">Timestamp (IST):</span>{" "}
                                <span className="font-mono text-[#09090B] dark:text-[#FAFAFA]">
                                  {tx.transactionTimestamp || "Date only"}
                                </span>
                              </div>
                              <div>
                                <span className="text-[#71717A]">Classifier Model:</span>{" "}
                                <span className="font-mono text-[#09090B] dark:text-[#FAFAFA]">
                                  {tx.inferredByModel || tx.categorizationStage}
                                </span>
                              </div>
                            </div>
                            {tx.originalInferredCategory &&
                              tx.originalInferredCategory !== tx.category && (
                                <div className="mt-2 text-[#52525B] dark:text-[#A1A1AA]">
                                  Originally inferred as{" "}
                                  <strong className="text-[#09090B] dark:text-[#FAFAFA]">
                                    {tx.originalInferredCategory}
                                  </strong>{" "}
                                  → corrected to{" "}
                                  <strong className="text-[#09090B] dark:text-[#FAFAFA]">
                                    {tx.category}
                                  </strong>
                                </div>
                              )}
                            <div className="mt-2.5">
                              <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                                Raw Source Payload
                              </div>
                              <pre className="mt-1 overflow-x-auto whitespace-pre-wrap break-all rounded-md border border-[#E4E4E7] bg-white p-2.5 font-mono text-[11px] text-[#52525B] dark:border-[#27272A] dark:bg-[#111113] dark:text-[#A1A1AA]">
                                {tx.rawText}
                              </pre>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </SpotlightCard>
    </div>
  );
}
