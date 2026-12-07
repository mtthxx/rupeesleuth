"use client";

import React, { useState } from "react";
import { BookMarked, Plus, RefreshCw, Trash2 } from "lucide-react";
import {
  CATEGORY_META,
  EXPENSE_CATEGORIES,
  formatINR,
  normalizeCategory,
} from "@/lib/categories";
import { SpotlightCard } from "./motion/MotionPrimitives";
import type { VpaMappingDTO } from "./types";

interface VpaMappingsTabProps {
  mappings: VpaMappingDTO[];
  onSaved: (info: { vpa: string; backfilledCount: number }) => void;
  onDeleted: () => void;
  onViewTransactions: (vpa: string) => void;
}

export function VpaMappingsTab({
  mappings,
  onSaved,
  onDeleted,
  onViewTransactions,
}: VpaMappingsTabProps) {
  const [vpa, setVpa] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [category, setCategory] = useState<string>("Morning Tea/Snacks");
  const [subCategory, setSubCategory] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAddOrUpdate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/vpa-mappings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vpa: vpa.trim(),
          displayName: displayName.trim() || null,
          category,
          subCategory: subCategory.trim() || null,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save mapping");

      onSaved({
        vpa: data.mapping.vpa,
        backfilledCount: data.backfilledCount ?? 0,
      });
      setVpa("");
      setDisplayName("");
      setSubCategory("");
      setNotes("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/vpa-mappings/${id}`, { method: "DELETE" });
    if (res.ok) {
      onDeleted();
    }
  }

  return (
    <div className="space-y-6">
      {/* Add / Train VPA Form */}
      <SpotlightCard className="p-6">
        <form onSubmit={handleAddOrUpdate}>
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Deterministic Rules
          </div>
          <div className="mt-1 flex items-center gap-2">
            <BookMarked className="h-4 w-4 text-[#71717A]" />
            <h2 className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
              Train a VPA Mapping (Auto-Backfills Past Transactions)
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#71717A]">
            Adding or updating a VPA rule immediately backfills all historical transactions from
            that UPI ID and applies automatically to all future CSV, GPay, and SMS imports.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                VPA / UPI ID *
              </label>
              <input
                type="text"
                required
                value={vpa}
                onChange={(e) => setVpa(e.target.value)}
                placeholder="ramesh.k98@okaxis"
                className="mt-1.5 w-full rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-[#09090B] focus:border-[#3F3F46] focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FAFAFA]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ramesh Chai Tapri"
                className="mt-1.5 w-full rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 text-xs text-[#09090B] focus:border-[#3F3F46] focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FAFAFA]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 text-xs text-[#09090B] focus:border-[#3F3F46] focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FAFAFA]"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                Notes
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note"
                className="mt-1.5 w-full rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 text-xs text-[#09090B] focus:border-[#3F3F46] focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FAFAFA]"
              />
            </div>
          </div>

          {error && (
            <div className="mt-3 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3 py-2 text-xs text-[#DC2626] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F87171]">
              {error}
            </div>
          )}

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60 dark:bg-[#60A5FA] dark:text-[#09090B] dark:hover:bg-[#93C5FD]"
            >
              <Plus className="h-3.5 w-3.5" />
              {saving ? "Saving & Backfilling..." : "Save VPA Rule & Backfill"}
            </button>
          </div>
        </form>
      </SpotlightCard>

      {/* Mappings Table */}
      <SpotlightCard className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E7] p-6 dark:border-[#27272A]">
          <h3 className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
            Learned vpa_mappings ({mappings.length})
          </h3>
          <span className="text-xs text-[#71717A]">
            Used in Stage 2 of Expense Detective before invoking Stage 3 LLM
          </span>
        </div>

        {mappings.length === 0 ? (
          <div className="py-14 text-center text-sm text-[#71717A]">
            No VPA mappings trained yet. Correct any inferred transaction or add a rule above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E4E4E7] bg-[#F4F4F5] text-[11px] uppercase tracking-wider text-[#71717A] dark:border-[#27272A] dark:bg-[#18181B]">
                <tr>
                  <th className="px-6 py-3 font-medium">VPA / Display Name</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Source</th>
                  <th className="px-4 py-3 text-right font-medium">Matched Txns</th>
                  <th className="px-4 py-3 text-right font-medium">Total Spend</th>
                  <th className="px-6 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                {mappings.map((m) => {
                  const meta = CATEGORY_META[normalizeCategory(m.category)];
                  return (
                    <tr
                      key={m.id}
                      className="transition-colors hover:bg-[#F4F4F5] dark:hover:bg-[#18181B]"
                    >
                      <td className="px-6 py-3.5">
                        <div className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
                          {m.displayName || m.vpa}
                        </div>
                        <code className="font-mono text-[11px] text-[#71717A]">
                          {m.vpa}
                        </code>
                        {m.notes && (
                          <div className="mt-0.5 text-[11px] text-[#71717A]">
                            {m.notes}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
                        >
                          {m.category}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="rounded-md border border-[#E4E4E7] bg-[#F4F4F5] px-2 py-0.5 text-[11px] text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
                          {m.source === "user_corrected"
                            ? `User trained (${m.correctionCount}×)`
                            : m.source}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        <button
                          type="button"
                          onClick={() => onViewTransactions(m.vpa)}
                          className="font-medium text-[#52525B] hover:text-[#09090B] hover:underline dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
                        >
                          {m.transactionCount} txns
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                        {formatINR(m.totalDebitPaise)}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setVpa(m.vpa);
                              setDisplayName(m.displayName || "");
                              setCategory(m.category);
                              setNotes(m.notes || "");
                            }}
                            className="rounded-lg p-1.5 text-[#71717A] transition-colors hover:bg-[#F4F4F5] hover:text-[#09090B] dark:hover:bg-[#27272A] dark:hover:text-[#FAFAFA]"
                            title="Edit & re-backfill this VPA"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(m.id)}
                            className="rounded-lg p-1.5 text-[#71717A] transition-colors hover:bg-[#F4F4F5] hover:text-[#DC2626] dark:hover:bg-[#27272A] dark:hover:text-[#F87171]"
                            title="Delete mapping"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SpotlightCard>
    </div>
  );
}
