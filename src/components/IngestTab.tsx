"use client";

import React, { useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Eye,
  FileSpreadsheet,
  FileText,
  MessageSquareText,
  Sparkles,
  Upload,
} from "lucide-react";
import { formatINR } from "@/lib/categories";
import { PILL_SPRING, SpotlightCard } from "./motion/MotionPrimitives";
import {
  SAMPLE_BANK_SMS_ALERTS,
  SAMPLE_GPAY_TAKEOUT_HTML,
  SAMPLE_GPAY_TAKEOUT_JSON,
  SAMPLE_HDFC_CSV,
} from "@/lib/sample-inputs";

interface PreviewTx {
  transactionDate: string;
  transactionTimestamp: string | null;
  amountPaise: number;
  direction: "debit" | "credit";
  merchantName: string | null;
  vpa: string | null;
  upiRefId: string | null;
  bankName: string | null;
}

interface PreviewResult {
  detectedFormat: string;
  bankName: string | null;
  transactions: PreviewTx[];
  skippedRows: Array<{ raw: string; reason: string }>;
  errors: Array<{ raw: string; error: string }>;
}

interface ImportSuccess {
  detectedFormat: string;
  importedCount: number;
  duplicateCount: number;
  enrichedCount: number;
  stageBreakdown: {
    regex_rule: number;
    vpa_mapping: number;
    llm_inferred: number;
    uncategorized: number;
  };
}

interface IngestTabProps {
  onIngested: (summary: ImportSuccess) => void;
}

type Mode = "csv_bank_statement" | "gpay_takeout" | "bank_sms";

export function IngestTab({ onIngested }: IngestTabProps) {
  const [mode, setMode] = useState<Mode>("bank_sms");
  const [content, setContent] = useState("");
  const [filename, setFilename] = useState<string | undefined>(undefined);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [importSuccess, setImportSuccess] = useState<ImportSuccess | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleModeChange(next: Mode) {
    setMode(next);
    setContent("");
    setFilename(undefined);
    setPreview(null);
    setImportSuccess(null);
    setError(null);
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setFilename(file.name);
    setContent(text);
    setPreview(null);
    setImportSuccess(null);
    setError(null);
  }

  function loadSample(variant?: "html" | "json") {
    setPreview(null);
    setImportSuccess(null);
    setError(null);
    if (mode === "csv_bank_statement") {
      setFilename("HDFC_Statement_Nov_Dec_2026.csv");
      setContent(SAMPLE_HDFC_CSV);
    } else if (mode === "gpay_takeout") {
      if (variant === "html") {
        setFilename("My Activity.html");
        setContent(SAMPLE_GPAY_TAKEOUT_HTML);
      } else {
        setFilename("GooglePay_Takeout_Activity.json");
        setContent(SAMPLE_GPAY_TAKEOUT_JSON);
      }
    } else {
      setFilename(undefined);
      setContent(SAMPLE_BANK_SMS_ALERTS);
    }
  }

  async function runPreview() {
    if (!content.trim()) {
      setError("Please upload a file or paste text first.");
      return;
    }
    setLoading(true);
    setError(null);
    setImportSuccess(null);
    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content,
          sourceType: mode,
          filename,
          dryRun: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Preview failed");
      setPreview(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function runImport() {
    if (!content.trim()) {
      setError("Please upload a file or paste text first.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content,
          sourceType: mode,
          filename,
          dryRun: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import failed");
      const summary: ImportSuccess = {
        detectedFormat: data.detectedFormat,
        importedCount: data.importedTransactions?.length ?? 0,
        duplicateCount: data.duplicateCount ?? 0,
        enrichedCount: data.enrichedCount ?? 0,
        stageBreakdown: data.stageBreakdown,
      };
      setImportSuccess(summary);
      setPreview(null);
      onIngested(summary);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Mode Selector */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          {
            id: "csv_bank_statement" as Mode,
            title: "Bank CSV Statement",
            desc: "HDFC, ICICI, SBI, Axis, Kotak & generic CSV exports",
            icon: FileSpreadsheet,
          },
          {
            id: "gpay_takeout" as Mode,
            title: "Google Pay Takeout",
            desc: "My Activity.html, MyActivity.json, or Transactions.csv",
            icon: FileText,
          },
          {
            id: "bank_sms" as Mode,
            title: "Raw Bank Debit SMS",
            desc: "Paste single or bulk Indian bank UPI/debit SMS alerts",
            icon: MessageSquareText,
          },
        ].map((item) => {
          const Icon = item.icon;
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleModeChange(item.id)}
              className={`relative flex items-start gap-3 overflow-hidden rounded-xl border p-6 text-left transition-colors ${
                active
                  ? "border-[#09090B] bg-[#F4F4F5] dark:border-[#FAFAFA] dark:bg-[#18181B]"
                  : "border-[#E4E4E7] bg-white hover:border-[#D4D4D8] dark:border-[#27272A] dark:bg-[#111113] dark:hover:border-[#3F3F46]"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="ingest-mode-pill"
                  transition={PILL_SPRING}
                  className="pointer-events-none absolute inset-0 rounded-xl border border-[#09090B] dark:border-[#FAFAFA]"
                />
              )}
              <div className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] text-[#09090B] dark:border-[#27272A] dark:bg-[#111113] dark:text-[#FAFAFA]">
                <Icon className="h-4 w-4" />
              </div>
              <div className="relative z-10">
                <div className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                  {item.title}
                </div>
                <p className="mt-1 text-xs text-[#71717A]">{item.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Input Panel */}
      <SpotlightCard className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              Ingestion Pipeline
            </div>
            <h2 className="mt-1 text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
              {mode === "csv_bank_statement"
                ? "Upload or Paste Bank Statement CSV"
                : mode === "gpay_takeout"
                  ? "Upload or Paste Google Pay Takeout File"
                  : "Paste Raw Indian Bank SMS Alerts"}
            </h2>
            {filename && (
              <span className="mt-1 inline-block font-mono text-xs text-[#52525B] dark:text-[#A1A1AA]">
                Loaded file: {filename}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode !== "bank_sms" && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={
                    mode === "csv_bank_statement"
                      ? ".csv,.txt"
                      : ".html,.htm,.json,.csv"
                  }
                  onChange={handleFileSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#52525B] transition-colors hover:bg-[#F4F4F5] hover:text-[#09090B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Choose File
                </button>
              </>
            )}

            {mode === "gpay_takeout" ? (
              <>
                <button
                  type="button"
                  onClick={() => loadSample("html")}
                  className="rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3 py-1.5 text-xs font-medium text-[#52525B] transition-colors hover:border-[#D4D4D8] hover:text-[#09090B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:border-[#3F3F46] dark:hover:text-[#FAFAFA]"
                >
                  Load Sample Takeout HTML
                </button>
                <button
                  type="button"
                  onClick={() => loadSample("json")}
                  className="rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3 py-1.5 text-xs font-medium text-[#52525B] transition-colors hover:border-[#D4D4D8] hover:text-[#09090B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:border-[#3F3F46] dark:hover:text-[#FAFAFA]"
                >
                  Load Sample Takeout JSON
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => loadSample()}
                className="rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3 py-1.5 text-xs font-medium text-[#52525B] transition-colors hover:border-[#D4D4D8] hover:text-[#09090B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:border-[#3F3F46] dark:hover:text-[#FAFAFA]"
              >
                Load Sample{" "}
                {mode === "csv_bank_statement" ? "HDFC CSV" : "Bank SMS Alerts"}
              </button>
            )}
          </div>
        </div>

        <textarea
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            setPreview(null);
            setImportSuccess(null);
          }}
          rows={9}
          placeholder={
            mode === "bank_sms"
              ? "Paste one or more Indian bank debit SMS messages here...\n\nExample:\nSent Rs.30.00 From HDFC Bank A/C *4821 To ramesh.k98@okaxis On 04/12/26 09:05:00 Ref 433812345678"
              : mode === "csv_bank_statement"
                ? "Upload a bank statement .csv file above or paste raw CSV content here..."
                : "Upload Google Takeout My Activity.html / JSON / CSV above or paste content here..."
          }
          className="mt-4 w-full rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] p-3.5 font-mono text-xs text-[#09090B] placeholder:text-[#71717A] focus:border-[#3F3F46] focus:bg-white focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FAFAFA] dark:focus:bg-[#09090B]"
        />

        {error && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] px-3.5 py-2.5 text-xs text-[#DC2626] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F87171]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={loading || !content.trim()}
            onClick={runPreview}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-4 py-2 text-sm font-medium text-[#52525B] transition-colors hover:bg-[#F4F4F5] hover:text-[#09090B] disabled:opacity-50 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
          >
            <Eye className="h-4 w-4" />
            Preview Multi-Stage Parse
          </button>
          <button
            type="button"
            disabled={loading || !content.trim()}
            onClick={runImport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-50 dark:bg-[#60A5FA] dark:text-[#09090B] dark:hover:bg-[#93C5FD]"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? "Processing..." : "Import & Run Expense Detective"}
          </button>
        </div>
      </SpotlightCard>

      {/* Import Result Banner */}
      {importSuccess && (
        <SpotlightCard className="p-6">
          <div className="flex items-start gap-3">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#059669] dark:bg-[#34D399]" />
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                Ingested via {importSuccess.detectedFormat}
              </h3>
              <p className="mt-1 text-xs text-[#71717A]">
                <strong className="text-[#09090B] dark:text-[#FAFAFA]">
                  {importSuccess.importedCount}
                </strong>{" "}
                new transactions imported,{" "}
                <strong className="text-[#09090B] dark:text-[#FAFAFA]">
                  {importSuccess.duplicateCount}
                </strong>{" "}
                duplicates skipped
                {importSuccess.enrichedCount > 0
                  ? ` (${importSuccess.enrichedCount} existing records enriched with missing timestamps/VPAs)`
                  : ""}
                .
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <span className="rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2.5 py-1 font-medium text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
                  Stage 1 (Regex Rules): {importSuccess.stageBreakdown.regex_rule}
                </span>
                <span className="rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2.5 py-1 font-medium text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
                  Stage 2 (VPA Mappings): {importSuccess.stageBreakdown.vpa_mapping}
                </span>
                <span className="rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2.5 py-1 font-medium text-[#D97706] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FBBF24]">
                  Stage 3 (Detective AI): {importSuccess.stageBreakdown.llm_inferred}
                </span>
              </div>
            </div>
          </div>
        </SpotlightCard>
      )}

      {/* Live Parser Preview */}
      {preview && (
        <SpotlightCard className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E7] p-6 dark:border-[#27272A]">
            <div>
              <h3 className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                Parser Preview · {preview.detectedFormat}
              </h3>
              <p className="mt-0.5 text-xs text-[#71717A] tabular-nums">
                {preview.transactions.length} extracted · {preview.skippedRows.length} skipped ·{" "}
                {preview.errors.length} errors
              </p>
            </div>
            <button
              type="button"
              onClick={runImport}
              disabled={loading || preview.transactions.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-50 dark:bg-[#60A5FA] dark:text-[#09090B] dark:hover:bg-[#93C5FD]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Confirm &amp; Import ({preview.transactions.length})
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E4E4E7] bg-[#F4F4F5] text-[11px] uppercase tracking-wider text-[#71717A] dark:border-[#27272A] dark:bg-[#18181B]">
                <tr>
                  <th className="px-6 py-3 font-medium">Date / Timestamp</th>
                  <th className="px-4 py-3 font-medium">Merchant</th>
                  <th className="px-4 py-3 font-medium">VPA / UPI ID</th>
                  <th className="px-4 py-3 font-medium">UPI Ref (UTR)</th>
                  <th className="px-6 py-3 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                {preview.transactions.slice(0, 30).map((t, idx) => (
                  <tr
                    key={idx}
                    className="transition-colors hover:bg-[#F4F4F5] dark:hover:bg-[#18181B]"
                  >
                    <td className="whitespace-nowrap px-6 py-3 font-mono text-[#52525B] dark:text-[#A1A1AA]">
                      {t.transactionTimestamp
                        ? t.transactionTimestamp.replace("T", " ").replace("+05:30", "")
                        : t.transactionDate}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#09090B] dark:text-[#FAFAFA]">
                      {t.merchantName || "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#71717A]">
                      {t.vpa || "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#71717A]">
                      {t.upiRefId || "—"}
                    </td>
                    <td
                      className={`whitespace-nowrap px-6 py-3 text-right font-semibold tabular-nums ${
                        t.direction === "credit"
                          ? "text-[#059669] dark:text-[#34D399]"
                          : "text-[#09090B] dark:text-[#FAFAFA]"
                      }`}
                    >
                      {t.direction === "credit" ? "+" : "-"}
                      {formatINR(t.amountPaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SpotlightCard>
      )}
    </div>
  );
}
