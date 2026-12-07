"use client";

import React, { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, RefreshCw, X } from "lucide-react";
import type { AccountingMode } from "@/db/schema";
import { EXPENSE_CATEGORIES, formatINR } from "@/lib/categories";
import { MOTION_EASE, PILL_SPRING } from "./motion/MotionPrimitives";
import type { TransactionDTO } from "./types";

interface CorrectTransactionModalProps {
  transaction: TransactionDTO;
  onClose: () => void;
  onSaved: (result: {
    backfilledCount: number;
    vpa: string | null;
    newCategory: string;
  }) => void;
}

export function CorrectTransactionModal({
  transaction,
  onClose,
  onSaved,
}: CorrectTransactionModalProps) {
  const [category, setCategory] = useState(transaction.category);
  const [displayName, setDisplayName] = useState(transaction.merchantName || "");
  const [subCategory, setSubCategory] = useState(transaction.subCategory || "");
  const [accountingMode, setAccountingMode] = useState<AccountingMode>(
    transaction.accountingMode ?? "personal"
  );
  const [notes, setNotes] = useState(transaction.notes || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const siblingCount = Math.max((transaction.vpaTransactionCount ?? 1) - 1, 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/transactions/${transaction.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          displayName: displayName.trim() || null,
          subCategory: subCategory.trim() || null,
          accountingMode,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save correction");
      }
      onSaved({
        backfilledCount: data.backfilledCount ?? 0,
        vpa: transaction.vpa,
        newCategory: category,
      });
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={prefersReducedMotion ? undefined : { opacity: 0 }}
      transition={{ duration: 0.16, ease: MOTION_EASE }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
    >
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.18, ease: MOTION_EASE }}
        className="w-full max-w-lg rounded-xl border border-[#E4E4E7] bg-white dark:border-[#27272A] dark:bg-[#111113]"
      >
        <div className="flex items-start justify-between border-b border-[#E4E4E7] p-6 dark:border-[#27272A]">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              Transaction Correction
            </div>
            <h3 className="mt-1 text-base font-semibold text-[#09090B] dark:text-[#FAFAFA]">
              Review &amp; Train Expense Detective
            </h3>
            <p className="mt-0.5 text-xs text-[#71717A]">
              {transaction.merchantName || "Unknown Merchant"} ·{" "}
              <span className="font-medium text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                {formatINR(transaction.amountPaise)}
              </span>{" "}
              on {transaction.transactionDate}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#71717A] transition-colors hover:bg-[#F4F4F5] hover:text-[#09090B] dark:hover:bg-[#18181B] dark:hover:text-[#FAFAFA]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {transaction.reasoningBadge && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3.5 py-2.5 text-xs text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D97706] dark:bg-[#FBBF24]" />
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                  Current Detective Signal
                </div>
                <div className="mt-0.5 text-[#09090B] dark:text-[#FAFAFA]">
                  {transaction.reasoningBadge}{" "}
                  <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
                    ({Math.round(transaction.confidence * 100)}% confidence)
                  </span>
                </div>
              </div>
            </div>
          )}

          {transaction.vpa && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3.5 py-2.5 text-xs dark:border-[#27272A] dark:bg-[#18181B]">
              <div>
                <span className="text-[#71717A]">Target VPA: </span>
                <code className="rounded border border-[#E4E4E7] bg-white px-1.5 py-0.5 font-mono font-medium text-[#09090B] dark:border-[#27272A] dark:bg-[#111113] dark:text-[#FAFAFA]">
                  {transaction.vpa}
                </code>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-white px-2.5 py-0.5 font-medium text-[#52525B] dark:border-[#27272A] dark:bg-[#111113] dark:text-[#A1A1AA]">
                <RefreshCw className="h-3 w-3" />
                {siblingCount > 0
                  ? `Will backfill ${siblingCount} prior tx${siblingCount > 1 ? "ns" : ""}`
                  : "Saves rule for future imports"}
              </span>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              Expense Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 text-sm text-[#09090B] focus:border-[#3F3F46] focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FAFAFA]"
            >
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                Friendly Merchant / Person Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Ramesh Chai Tapri"
                className="mt-1.5 w-full rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 text-sm text-[#09090B] placeholder:text-[#71717A] focus:border-[#3F3F46] focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FAFAFA]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                Sub-category Tag (optional)
              </label>
              <input
                type="text"
                value={subCategory}
                onChange={(e) => setSubCategory(e.target.value)}
                placeholder="e.g. Morning Chai, Maid"
                className="mt-1.5 w-full rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 text-sm text-[#09090B] placeholder:text-[#71717A] focus:border-[#3F3F46] focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FAFAFA]"
              />
            </div>
          </div>

          {transaction.direction === "debit" && (
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                Forecast Accounting (Split / Exclude)
              </label>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {[
                  { id: "personal" as const, label: "Personal (100%)" },
                  { id: "split_50" as const, label: "Split Bill (50%)" },
                  { id: "excluded" as const, label: "Exclude (0%)" },
                ].map((opt) => {
                  const active = accountingMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAccountingMode(opt.id)}
                      className={`relative rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                        active
                          ? "border-[#09090B] text-[#09090B] dark:border-[#FAFAFA] dark:text-[#FAFAFA]"
                          : "border-[#E4E4E7] bg-white text-[#71717A] hover:text-[#09090B] dark:border-[#27272A] dark:bg-[#111113] dark:hover:text-[#FAFAFA]"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="modal-accounting-pill"
                          transition={PILL_SPRING}
                          className="absolute inset-0 rounded-lg bg-[#F4F4F5] dark:bg-[#18181B]"
                        />
                      )}
                      <span className="relative z-10">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              Notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Tea stall outside office gate"
              className="mt-1.5 w-full rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 text-sm text-[#09090B] placeholder:text-[#71717A] focus:border-[#3F3F46] focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FAFAFA]"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3 py-2 text-xs text-[#DC2626] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F87171]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-[#E4E4E7] pt-4 dark:border-[#27272A]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E4E4E7] bg-white px-4 py-2 text-sm font-medium text-[#52525B] transition-colors hover:bg-[#F4F4F5] hover:text-[#09090B] dark:border-[#27272A] dark:bg-[#111113] dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#FAFAFA]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60 dark:bg-[#60A5FA] dark:text-[#09090B] dark:hover:bg-[#93C5FD]"
            >
              <CheckCircle2 className="h-4 w-4" />
              {saving
                ? "Saving & Backfilling..."
                : transaction.vpa && siblingCount > 0
                  ? `Confirm & Backfill (${siblingCount + 1})`
                  : "Confirm & Train VPA"}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
