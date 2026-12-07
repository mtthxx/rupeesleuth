"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  BookMarked,
  Database,
  LayoutDashboard,
  ListFilter,
  Moon,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  UploadCloud,
} from "lucide-react";
import type { AccountingMode } from "@/db/schema";
import type { InsightAlert } from "@/lib/analytics/insights";
import { AntigravityBackground } from "./motion/AntigravityBackground";
import { MOTION_EASE, PILL_SPRING } from "./motion/MotionPrimitives";
import { DashboardTab } from "./DashboardTab";
import { InsightsTab } from "./InsightsTab";
import { TransactionsTab, type LedgerFilters } from "./TransactionsTab";
import { IngestTab } from "./IngestTab";
import { VpaMappingsTab } from "./VpaMappingsTab";
import { CorrectTransactionModal } from "./CorrectTransactionModal";
import { useTheme } from "./ThemeProvider";
import type { AnalyticsDTO, TransactionDTO, VpaMappingDTO } from "./types";

type Tab = "dashboard" | "insights" | "transactions" | "ingest" | "mappings";

const EMPTY_FILTERS: LedgerFilters = {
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
};

export function ExpenseTrackerApp() {
  const { theme, setTheme } = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<Tab>("dashboard");
  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const [analytics, setAnalytics] = useState<AnalyticsDTO | null>(null);
  const [transactions, setTransactions] = useState<TransactionDTO[]>([]);
  const [txTotal, setTxTotal] = useState(0);
  const [mappings, setMappings] = useState<VpaMappingDTO[]>([]);
  const [loadingTx, setLoadingTx] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [editingTx, setEditingTx] = useState<TransactionDTO | null>(null);
  const [filters, setFilters] = useState<LedgerFilters>(EMPTY_FILTERS);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 5500);
  }, []);

  const fetchAnalytics = useCallback(
    async (monthOverride?: string) => {
      const m = monthOverride !== undefined ? monthOverride : selectedMonth;
      const qs = m ? `?month=${encodeURIComponent(m)}` : "";
      const res = await fetch(`/api/analytics${qs}`, { cache: "no-store" });
      if (res.ok) {
        const data: AnalyticsDTO = await res.json();
        setAnalytics(data);
        if (!m && data.forecast?.targetMonth) {
          setSelectedMonth(data.forecast.targetMonth);
        }
      }
    },
    [selectedMonth]
  );

  const fetchMappings = useCallback(async () => {
    const res = await fetch("/api/vpa-mappings", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setMappings(data.mappings ?? []);
    }
  }, []);

  const fetchTransactions = useCallback(async () => {
    setLoadingTx(true);
    try {
      const params = new URLSearchParams();
      if (filters.search) params.set("search", filters.search);
      if (filters.category !== "all") params.set("category", filters.category);
      if (filters.stage !== "all") params.set("stage", filters.stage);
      if (filters.sourceType !== "all") params.set("sourceType", filters.sourceType);
      if (filters.accountingMode !== "all") {
        params.set("accountingMode", filters.accountingMode);
      }
      if (filters.vpa) params.set("vpa", filters.vpa);
      if (filters.unverifiedOnly) params.set("unverifiedOnly", "true");
      if (filters.lowConfidenceOnly) params.set("lowConfidenceOnly", "true");
      if (filters.dayOfWeek !== null) params.set("dayOfWeek", String(filters.dayOfWeek));
      if (filters.timeSlot) params.set("timeSlot", filters.timeSlot);
      params.set("limit", "250");

      const res = await fetch(`/api/transactions?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setTransactions(data.transactions ?? []);
        setTxTotal(data.total ?? 0);
      }
    } finally {
      setLoadingTx(false);
    }
  }, [filters]);

  const refreshAll = useCallback(async () => {
    await Promise.all([fetchAnalytics(), fetchTransactions(), fetchMappings()]);
  }, [fetchAnalytics, fetchTransactions, fetchMappings]);

  useEffect(() => {
    fetchAnalytics();
    fetchMappings();
  }, [fetchAnalytics, fetchMappings]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  async function handleSelectMonth(month: string) {
    setSelectedMonth(month);
    await fetchAnalytics(month);
  }

  async function handleUpdateBudget(monthlyBudgetRupees: number) {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ monthlyBudgetRupees }),
    });
    if (res.ok) {
      await fetchAnalytics();
      showToast(
        `Monthly budget target updated to ₹${new Intl.NumberFormat("en-IN").format(
          monthlyBudgetRupees
        )}.`
      );
    }
  }

  async function handleSeedData() {
    setBusyAction("seeding");
    try {
      const res = await fetch("/api/seed", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        await refreshAll();
        showToast(
          `Seeded ${data.totalImported} realistic Indian UPI transactions (${data.stageBreakdown.llm_inferred} inferred by Expense Detective).`
        );
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRerunDetective() {
    setBusyAction("rerun");
    try {
      const res = await fetch("/api/detective/rerun", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        await refreshAll();
        showToast(
          `Expense Detective re-evaluated ${data.updatedCount} unverified transactions.`
        );
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleQuickConfirmPattern(
    sampleTxId: string,
    category: string,
    vpa: string | null
  ) {
    const res = await fetch(`/api/transactions/${sampleTxId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category }),
    });
    if (res.ok) {
      const data = await res.json();
      await refreshAll();
      showToast(
        vpa
          ? `Trained vpa_mappings for ${vpa} → ${category} and backfilled ${data.backfilledCount} sibling transaction${
              data.backfilledCount === 1 ? "" : "s"
            }!`
          : `Confirmed transaction as ${category}.`
      );
    }
  }

  async function handleQuickConfirmOrRelabel(
    tx: TransactionDTO,
    category: string
  ) {
    await handleQuickConfirmPattern(tx.id, category, tx.vpa);
  }

  async function handleUpdateAccountingMode(
    tx: TransactionDTO,
    accountingMode: AccountingMode
  ) {
    const res = await fetch(`/api/transactions/${tx.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accountingMode }),
    });
    if (res.ok) {
      await refreshAll();
      const label =
        accountingMode === "excluded"
          ? "Excluded (0%) — removed from monthly forecast"
          : accountingMode === "split_50"
            ? "Split Bill (50%) — counted at half in monthly forecast"
            : "Personal (100%) — restored full amount in monthly forecast";
      showToast(`${tx.merchantName || tx.vpa || "Transaction"} marked as ${label}.`);
    }
  }

  function handleAlertAction(alert: InsightAlert) {
    if (alert.actionTarget === "simulator") {
      setActiveTab("insights");
      setTimeout(() => {
        document
          .getElementById("what-if-simulator")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
      return;
    }
    if (alert.actionTarget === "ledger_category" && alert.category) {
      setFilters({ ...EMPTY_FILTERS, category: alert.category });
      setActiveTab("transactions");
      return;
    }
    if (alert.actionTarget === "ledger_vpa" && alert.vpa) {
      setFilters({ ...EMPTY_FILTERS, vpa: alert.vpa });
      setActiveTab("transactions");
      return;
    }
    if (alert.actionTarget === "ledger_splits") {
      setFilters({ ...EMPTY_FILTERS, category: "Personal Transfers" });
      setActiveTab("transactions");
      return;
    }
    setActiveTab("insights");
  }

  async function handleDeleteTransaction(id: string) {
    const res = await fetch(`/api/transactions/${id}`, { method: "DELETE" });
    if (res.ok) {
      await refreshAll();
      showToast("Transaction deleted.");
    }
  }

  return (
    <div className="relative min-h-screen bg-[#FAFAFA] transition-colors duration-200 dark:bg-[#09090B]">
      <AntigravityBackground />
      <div className="relative z-10">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-[#E4E4E7] bg-white dark:border-[#27272A] dark:bg-[#111113]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] text-[#09090B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FAFAFA]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
                  RupeeSleuth
                </h1>
                <span className="rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#71717A] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
                  UPI Analytics &amp; Detective
                </span>
              </div>
              <p className="text-xs text-[#71717A]">
                Trend Forecasting · Insights &amp; What-If Simulator · CSV / GPay / SMS
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Segmented Dark / Light Mode Toggle with shared layoutId pill */}
            <div
              role="group"
              aria-label="Theme mode"
              className="inline-flex items-center rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] p-0.5 text-xs dark:border-[#27272A] dark:bg-[#09090B]"
            >
              <button
                type="button"
                onClick={() => setTheme("light")}
                aria-label="Light mode"
                aria-pressed={theme === "light"}
                className={`relative inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                  theme === "light"
                    ? "text-[#09090B]"
                    : "text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
                }`}
              >
                {theme === "light" && (
                  <motion.span
                    layoutId="theme-toggle-pill"
                    transition={PILL_SPRING}
                    className="absolute inset-0 rounded-md border border-[#E4E4E7] bg-white"
                  />
                )}
                <Sun className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10 hidden sm:inline">Light</span>
              </button>

              <button
                type="button"
                onClick={() => setTheme("dark")}
                aria-label="Dark mode"
                aria-pressed={theme === "dark"}
                className={`relative inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                  theme === "dark"
                    ? "text-[#FAFAFA]"
                    : "text-[#71717A] hover:text-[#09090B]"
                }`}
              >
                {theme === "dark" && (
                  <motion.span
                    layoutId="theme-toggle-pill"
                    transition={PILL_SPRING}
                    className="absolute inset-0 rounded-md border border-[#27272A] bg-[#18181B]"
                  />
                )}
                <Moon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10 hidden sm:inline">Dark</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleRerunDetective}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#52525B] transition-colors hover:border-[#D4D4D8] hover:bg-[#F4F4F5] hover:text-[#09090B] disabled:opacity-50 dark:border-[#27272A] dark:bg-[#111113] dark:text-[#A1A1AA] dark:hover:border-[#3F3F46] dark:hover:bg-[#18181B] dark:hover:text-[#FAFAFA]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${busyAction === "rerun" ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">Re-run Detective</span>
            </button>

            <button
              type="button"
              onClick={handleSeedData}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white transition active:scale-[0.98] hover:bg-[#1D4ED8] disabled:opacity-50 dark:bg-[#60A5FA] dark:text-[#09090B] dark:hover:bg-[#93C5FD]"
            >
              <Database className="h-3.5 w-3.5" />
              {busyAction === "seeding" ? "Seeding..." : "Load UPI Seed"}
            </button>
          </div>
        </div>

        {/* Navigation Tabs with shared layoutId indicator */}
        <div className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 pb-2 sm:px-6">
          {[
            {
              id: "dashboard" as Tab,
              label: "Analytics Dashboard",
              icon: LayoutDashboard,
              badge: 0,
              urgent: false,
            },
            {
              id: "insights" as Tab,
              label: "Insights & Automation",
              icon: SlidersHorizontal,
              badge: analytics?.alerts.length || 0,
              urgent: false,
            },
            {
              id: "transactions" as Tab,
              label: "Ledger & Review Queue",
              icon: ListFilter,
              badge:
                (analytics?.overview.lowConfidenceNeedingReview || 0) > 0
                  ? analytics?.overview.lowConfidenceNeedingReview || 0
                  : analytics?.overview.totalTransactions || 0,
              urgent: (analytics?.overview.lowConfidenceNeedingReview || 0) > 0,
            },
            {
              id: "ingest" as Tab,
              label: "Ingest CSV / GPay / SMS",
              icon: UploadCloud,
              badge: 0,
              urgent: false,
            },
            {
              id: "mappings" as Tab,
              label: "VPA Mappings",
              icon: BookMarked,
              badge: mappings.length,
              urgent: false,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "text-[#09090B] dark:text-[#FAFAFA]"
                    : "text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="main-nav-pill"
                    transition={PILL_SPRING}
                    className="absolute inset-0 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] dark:border-[#27272A] dark:bg-[#18181B]"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{tab.label}</span>
                {tab.badge > 0 && (
                  <span className="relative z-10 inline-flex items-center gap-1 rounded-full border border-[#E4E4E7] bg-white px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[#52525B] dark:border-[#27272A] dark:bg-[#111113] dark:text-[#A1A1AA]">
                    {tab.urgent && (
                      <span className="h-1.5 w-1.5 rounded-full bg-[#D97706] dark:bg-[#FBBF24]" />
                    )}
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.18, ease: MOTION_EASE }}
            className="fixed bottom-5 right-5 z-50 flex max-w-md items-center gap-2.5 rounded-xl border border-[#E4E4E7] bg-white px-4 py-3 text-xs font-medium text-[#09090B] dark:border-[#27272A] dark:bg-[#111113] dark:text-[#FAFAFA]"
          >
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#059669] dark:bg-[#34D399]" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: MOTION_EASE }}
          >
            {activeTab === "dashboard" && analytics && (
              <DashboardTab
                analytics={analytics}
                selectedMonth={selectedMonth}
                onSelectMonth={handleSelectMonth}
                onUpdateBudget={handleUpdateBudget}
                onFilterByCategory={(category) => {
                  setFilters({ ...EMPTY_FILTERS, category });
                  setActiveTab("transactions");
                }}
                onFilterByVpa={(vpa) => {
                  setFilters({ ...EMPTY_FILTERS, vpa });
                  setActiveTab("transactions");
                }}
                onFilterByHeatmapSlot={(dayOfWeek, slotId, label) => {
                  setFilters({
                    ...EMPTY_FILTERS,
                    dayOfWeek,
                    timeSlot: slotId,
                    heatmapLabel: label,
                  });
                  setActiveTab("transactions");
                }}
                onFilterNeedsReview={(lowConf = false) => {
                  setFilters({
                    ...EMPTY_FILTERS,
                    stage: "llm_inferred",
                    unverifiedOnly: !lowConf,
                    lowConfidenceOnly: lowConf,
                  });
                  setActiveTab("transactions");
                }}
                onAlertAction={handleAlertAction}
                onOpenInsights={() => setActiveTab("insights")}
                onQuickConfirmPattern={handleQuickConfirmPattern}
              />
            )}

            {activeTab === "insights" && analytics && (
              <InsightsTab
                analytics={analytics}
                onAlertAction={handleAlertAction}
                onFilterByVpa={(vpa) => {
                  setFilters({ ...EMPTY_FILTERS, vpa });
                  setActiveTab("transactions");
                }}
              />
            )}

            {activeTab === "transactions" && (
              <TransactionsTab
                transactions={transactions}
                total={txTotal}
                lowConfidenceCount={analytics?.overview.lowConfidenceNeedingReview ?? 0}
                unverifiedAiCount={analytics?.overview.inferredNeedingReview ?? 0}
                excludedCount={analytics?.overview.excludedCount ?? 0}
                splitCount={analytics?.overview.splitCount ?? 0}
                loading={loadingTx}
                filters={filters}
                onFiltersChange={setFilters}
                onQuickConfirmOrRelabel={handleQuickConfirmOrRelabel}
                onUpdateAccountingMode={handleUpdateAccountingMode}
                onSelectForCorrection={(tx) => setEditingTx(tx)}
                onDeleteTransaction={handleDeleteTransaction}
              />
            )}

            {activeTab === "ingest" && (
              <IngestTab
                onIngested={async (summary) => {
                  await refreshAll();
                  showToast(
                    `Imported ${summary.importedCount} transactions (${summary.stageBreakdown.llm_inferred} analyzed by Expense Detective).`
                  );
                }}
              />
            )}

            {activeTab === "mappings" && (
              <VpaMappingsTab
                mappings={mappings}
                onSaved={async ({ vpa, backfilledCount }) => {
                  await refreshAll();
                  showToast(
                    `Saved VPA mapping for ${vpa} and backfilled ${backfilledCount} historical transaction${
                      backfilledCount === 1 ? "" : "s"
                    }!`
                  );
                }}
                onDeleted={async () => {
                  await refreshAll();
                  showToast("VPA mapping removed.");
                }}
                onViewTransactions={(vpa) => {
                  setFilters({ ...EMPTY_FILTERS, vpa });
                  setActiveTab("transactions");
                }}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {editingTx && (
          <CorrectTransactionModal
            key={editingTx.id}
            transaction={editingTx}
            onClose={() => setEditingTx(null)}
            onSaved={async ({ backfilledCount, vpa, newCategory }) => {
              setEditingTx(null);
              await refreshAll();
              showToast(
                vpa
                  ? `Updated to ${newCategory}, saved ${vpa} to vpa_mappings, and backfilled ${backfilledCount} previous transaction${
                      backfilledCount === 1 ? "" : "s"
                    }!`
                  : `Transaction updated to ${newCategory}.`
              );
            }}
          />
        )}
      </AnimatePresence>
      </div>
    </div>
  );
}
