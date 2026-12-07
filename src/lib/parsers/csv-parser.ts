import { parse } from "csv-parse/sync";
import {
  computeDedupeHash,
  extractBankName,
  extractUpiEntities,
  parseAmountToPaise,
  parseIndianDateTime,
} from "./entity-extractor";
import type { ParseResult, ParsedTransaction, SkippedRecord, ParseErrorRecord } from "./types";
import type { TransactionDirection } from "@/db/schema";

interface ColumnMap {
  dateIdx: number;
  timeIdx: number;
  narrationIdx: number;
  refIdx: number;
  debitIdx: number;
  creditIdx: number;
  amountIdx: number;
  typeIdx: number;
  vpaIdx: number;
  merchantIdx: number;
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function detectColumnMap(headers: string[]): ColumnMap | null {
  const norm = headers.map(normalizeHeader);

  const find = (patterns: RegExp[], exclude?: RegExp): number =>
    norm.findIndex(
      (h) => patterns.some((p) => p.test(h)) && (!exclude || !exclude.test(h))
    );

  const dateIdx = find(
    [/^(txn|tran|transaction|tx)?\s*date$/, /^date$/, /^posting date$/, /^timestamp$/],
    /value/
  );
  const fallbackDateIdx = dateIdx >= 0 ? dateIdx : find([/date/]);

  const timeIdx = find([/^(txn|transaction)?\s*time$/, /^timestamp$/]);

  const narrationIdx = find([
    /narration/,
    /description/,
    /particulars/,
    /remarks/,
    /details/,
    /transaction\s*info/,
    /memo/,
  ]);

  const refIdx = find([
    /chq.*ref/,
    /ref\s*no/,
    /reference/,
    /utr/,
    /rrn/,
    /upi.*id/,
    /cheque/,
  ]);

  const debitIdx = find([/withdrawal/, /^debit/, /^dr$/, /debit\s*amt/, /dr\s*amount/, /paid\s*out/]);
  const creditIdx = find([/deposit/, /^credit/, /^cr$/, /credit\s*amt/, /cr\s*amount/, /paid\s*in/]);
  const amountIdx = find([/^amount/, /txn\s*amount/, /transaction\s*amount/]);
  const typeIdx = find([/^(dr|cr|type|txn\s*type|transaction\s*type|indicator)$/]);
  const vpaIdx = find([/^vpa$/, /upi\s*vpa/, /upi\s*handle/, /payee\s*vpa/]);
  const merchantIdx = find([/^merchant/, /^payee$/, /^recipient/, /^counterparty/]);

  const hasAmountCols = debitIdx >= 0 || creditIdx >= 0 || amountIdx >= 0;
  const hasDescOrMerchant = narrationIdx >= 0 || merchantIdx >= 0 || vpaIdx >= 0;

  if (fallbackDateIdx < 0 || !hasAmountCols || !hasDescOrMerchant) {
    return null;
  }

  return {
    dateIdx: fallbackDateIdx,
    timeIdx: timeIdx === fallbackDateIdx ? -1 : timeIdx,
    narrationIdx,
    refIdx,
    debitIdx,
    creditIdx,
    amountIdx,
    typeIdx,
    vpaIdx,
    merchantIdx,
  };
}

function detectBankFromCsvContext(preHeaderText: string, headers: string[]): {
  bankName: string | null;
  formatLabel: string;
} {
  const joinedHeaders = headers.map(normalizeHeader).join(" | ");
  const bankFromPreamble = extractBankName(preHeaderText);

  if (joinedHeaders.includes("narration") && joinedHeaders.includes("withdrawal amt")) {
    return { bankName: bankFromPreamble || "HDFC Bank", formatLabel: "HDFC Bank CSV" };
  }
  if (joinedHeaders.includes("transaction remarks") && joinedHeaders.includes("withdrawal amount")) {
    return { bankName: bankFromPreamble || "ICICI Bank", formatLabel: "ICICI Bank CSV" };
  }
  if (joinedHeaders.includes("txn date") && joinedHeaders.includes("ref no cheque no")) {
    return { bankName: bankFromPreamble || "SBI", formatLabel: "SBI Bank CSV" };
  }
  if (joinedHeaders.includes("tran date") && joinedHeaders.includes("particulars")) {
    return { bankName: bankFromPreamble || "Axis Bank", formatLabel: "Axis Bank CSV" };
  }
  if (joinedHeaders.includes("chq ref no") && joinedHeaders.includes("sl no")) {
    return { bankName: bankFromPreamble || "Kotak Bank", formatLabel: "Kotak Bank CSV" };
  }

  return {
    bankName: bankFromPreamble,
    formatLabel: bankFromPreamble ? `${bankFromPreamble} CSV` : "Generic Bank CSV",
  };
}

function isSummaryOrNoiseRow(row: string[]): boolean {
  const joined = row.join(" ").trim().toLowerCase();
  if (!joined) return true;
  if (/^\*+$|^[-=_]+$/.test(joined.replace(/\s+/g, ""))) return true;
  if (
    /^(opening balance|closing balance|statement summary|total|generated on|page \d|end of statement)/.test(
      joined
    )
  ) {
    return true;
  }
  return false;
}

export function parseBankStatementCsv(csvContent: string, filename?: string): ParseResult {
  const skippedRows: SkippedRecord[] = [];
  const errors: ParseErrorRecord[] = [];
  const transactions: ParsedTransaction[] = [];

  const rows: string[][] = parse(csvContent, {
    bom: true,
    relax_column_count: true,
    skip_empty_lines: true,
    trim: true,
  });

  if (rows.length === 0) {
    return {
      sourceType: "csv_bank_statement",
      detectedFormat: "Empty CSV",
      bankName: null,
      transactions,
      skippedRows,
      errors: [{ raw: "", error: "CSV file is empty" }],
    };
  }

  // Stage 1: Locate table header row (skip bank statement metadata banners)
  let headerRowIdx = -1;
  let colMap: ColumnMap | null = null;
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const candidate = detectColumnMap(rows[i]);
    if (candidate) {
      headerRowIdx = i;
      colMap = candidate;
      break;
    }
  }

  if (headerRowIdx < 0 || !colMap) {
    return {
      sourceType: "csv_bank_statement",
      detectedFormat: "Unrecognized CSV",
      bankName: null,
      transactions,
      skippedRows,
      errors: [
        {
          raw: rows[0]?.join(",") ?? "",
          error:
            "Could not detect bank statement columns (expected Date, Narration/Description, and Debit/Withdrawal/Amount columns).",
        },
      ],
    };
  }

  const preamble = [
    filename ?? "",
    ...rows.slice(0, headerRowIdx).map((r) => r.join(" ")),
  ].join("\n");
  const { bankName: statementBank, formatLabel } = detectBankFromCsvContext(
    preamble,
    rows[headerRowIdx]
  );

  // Stage 2 & 3: Row-level extraction & UPI entity normalization
  for (let i = headerRowIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    const lineNo = i + 1;

    if (isSummaryOrNoiseRow(row)) {
      skippedRows.push({
        line: lineNo,
        raw: row.join(", "),
        reason: "Summary or separator row",
      });
      continue;
    }

    const rawDate = row[colMap.dateIdx] ?? "";
    const rawTime = colMap.timeIdx >= 0 ? row[colMap.timeIdx] ?? "" : "";
    const narration = colMap.narrationIdx >= 0 ? row[colMap.narrationIdx] ?? "" : "";
    const refCell = colMap.refIdx >= 0 ? row[colMap.refIdx] ?? "" : "";
    const vpaCell = colMap.vpaIdx >= 0 ? row[colMap.vpaIdx] ?? "" : "";
    const merchantCell = colMap.merchantIdx >= 0 ? row[colMap.merchantIdx] ?? "" : "";

    const parsedDt = parseIndianDateTime(rawDate, rawTime);
    if (!parsedDt) {
      skippedRows.push({
        line: lineNo,
        raw: row.join(", "),
        reason: `Unparseable or non-transaction date: "${rawDate}"`,
      });
      continue;
    }

    let amountPaise: number | null = null;
    let direction: TransactionDirection = "debit";

    if (colMap.debitIdx >= 0 || colMap.creditIdx >= 0) {
      const debitAmt =
        colMap.debitIdx >= 0 ? parseAmountToPaise(row[colMap.debitIdx]) : null;
      const creditAmt =
        colMap.creditIdx >= 0 ? parseAmountToPaise(row[colMap.creditIdx]) : null;

      if (debitAmt && debitAmt.amountPaise > 0) {
        amountPaise = debitAmt.amountPaise;
        direction = "debit";
      } else if (creditAmt && creditAmt.amountPaise > 0) {
        amountPaise = creditAmt.amountPaise;
        direction = "credit";
      }
    }

    if (amountPaise === null && colMap.amountIdx >= 0) {
      const rawAmt = row[colMap.amountIdx] ?? "";
      const parsedAmt = parseAmountToPaise(rawAmt);
      if (parsedAmt) {
        amountPaise = parsedAmt.amountPaise;
        const typeVal = (colMap.typeIdx >= 0 ? row[colMap.typeIdx] : "").toLowerCase();
        if (
          typeVal === "cr" ||
          typeVal === "credit" ||
          /\bcr\b/i.test(rawAmt) ||
          (!parsedAmt.isNegative && /credit|refund|received|salary/i.test(typeVal))
        ) {
          direction = "credit";
        } else if (
          typeVal === "dr" ||
          typeVal === "debit" ||
          parsedAmt.isNegative ||
          /\bdr\b/i.test(rawAmt)
        ) {
          direction = "debit";
        }
      }
    }

    if (!amountPaise) {
      skippedRows.push({
        line: lineNo,
        raw: row.join(", "),
        reason: "Zero or missing transaction amount",
      });
      continue;
    }

    const combinedText = [narration, refCell, vpaCell].filter(Boolean).join(" | ");
    const refHint = /^\d{12}$/.test(refCell.replace(/^0+/, "").trim())
      ? refCell.replace(/^0+/, "").trim()
      : /^\d{12}$/.test(refCell.trim())
        ? refCell.trim()
        : null;

    const entities = extractUpiEntities(narration || combinedText, {
      vpa: vpaCell || undefined,
      merchantName: merchantCell || undefined,
      upiRefId: refHint || undefined,
      bankName: statementBank,
    });

    // If ref column contained an embedded 12-digit UTR (e.g. "0000431298765432")
    let finalRefId = entities.upiRefId;
    if (!finalRefId && refCell) {
      const refDigits = refCell.replace(/^0+/, "").match(/\b(\d{12})\b/);
      if (refDigits) finalRefId = refDigits[1];
    }

    const rawText = JSON.stringify({
      date: rawDate,
      ...(rawTime ? { time: rawTime } : {}),
      narration,
      ...(refCell ? { ref: refCell } : {}),
      amount: amountPaise / 100,
      direction,
    });

    const dedupeHash = computeDedupeHash({
      upiRefId: finalRefId,
      transactionDate: parsedDt.transactionDate,
      direction,
      amountPaise,
      vpa: entities.vpa,
      merchantName: entities.merchantName,
      rawText: narration || rawText,
    });

    transactions.push({
      sourceType: "csv_bank_statement",
      rawText,
      amountPaise,
      direction,
      currency: "INR",
      transactionDate: parsedDt.transactionDate,
      transactionTimestamp: parsedDt.transactionTimestamp,
      timeOfDayMinutes: parsedDt.timeOfDayMinutes,
      dayOfWeek: parsedDt.dayOfWeek,
      upiRefId: finalRefId,
      merchantName: entities.merchantName,
      vpa: entities.vpa,
      bankName: entities.bankName || statementBank,
      paymentMethod: entities.paymentMethod,
      accountLast4: entities.accountLast4,
      dedupeHash,
      parseConfidence: entities.vpa || finalRefId ? 0.96 : 0.85,
      parseNotes: [`stage1:${formatLabel.toLowerCase().replace(/\s+/g, "_")}`, ...entities.notes],
    });
  }

  return {
    sourceType: "csv_bank_statement",
    detectedFormat: formatLabel,
    bankName: statementBank,
    transactions,
    skippedRows,
    errors,
  };
}
