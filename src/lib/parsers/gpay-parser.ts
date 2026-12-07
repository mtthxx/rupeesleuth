import * as cheerio from "cheerio";
import { parse } from "csv-parse/sync";
import {
  cleanMerchantName,
  computeDedupeHash,
  extractAccountLast4,
  extractBankName,
  extractUpiEntities,
  extractUpiRefId,
  extractVpa,
  parseAmountToPaise,
  parseIndianDateTime,
} from "./entity-extractor";
import type { ParseResult, ParsedTransaction, SkippedRecord, ParseErrorRecord } from "./types";
import type { TransactionDirection } from "@/db/schema";

const FAILED_STATUS_REGEX = /\b(failed|declined|cancelled|canceled|expired|pending|reversed)\b/i;

function parseGpayActivitySentence(text: string): {
  direction: TransactionDirection;
  amountPaise: number;
  counterparty: string | null;
  accountLast4: string | null;
} | null {
  const normalized = text.replace(/\u202f|\u00a0/g, " ").replace(/\s+/g, " ").trim();

  // Paid ₹30.00 to Ramesh Kumar using Bank Account XXXXXXXX4821
  // Sent ₹1,200.00 to Priya Nair using ...
  const debitMatch = normalized.match(
    /\b(?:Paid|Sent)\s+(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d+)?)\s+to\s+(.+?)(?:\s+using\s+(.+?))?(?:\s*$|\n)/i
  );
  if (debitMatch) {
    const amt = parseAmountToPaise(debitMatch[1]);
    if (!amt) return null;
    return {
      direction: "debit",
      amountPaise: amt.amountPaise,
      counterparty: debitMatch[2]?.trim() || null,
      accountLast4: debitMatch[3] ? extractAccountLast4(debitMatch[3]) : null,
    };
  }

  // Received ₹500.00 from Rahul Verma
  const creditMatch = normalized.match(
    /\bReceived\s+(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d+)?)(?:\s+from\s+(.+?))?(?:\s+using\s+(.+?))?(?:\s*$|\n)/i
  );
  if (creditMatch) {
    const amt = parseAmountToPaise(creditMatch[1]);
    if (!amt) return null;
    return {
      direction: "credit",
      amountPaise: amt.amountPaise,
      counterparty: creditMatch[2]?.trim() || null,
      accountLast4: creditMatch[3] ? extractAccountLast4(creditMatch[3]) : null,
    };
  }

  // Generic "Paid ₹250.00 using Bank Account ..." (without "to ...")
  const simpleDebit = normalized.match(
    /\b(?:Paid|Sent)\s+(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d+)?)(?:\s+using\s+(.+?))?(?:\s*$|\n)/i
  );
  if (simpleDebit) {
    const amt = parseAmountToPaise(simpleDebit[1]);
    if (!amt) return null;
    return {
      direction: "debit",
      amountPaise: amt.amountPaise,
      counterparty: null,
      accountLast4: simpleDebit[2] ? extractAccountLast4(simpleDebit[2]) : null,
    };
  }

  return null;
}

/**
 * Parses Google Takeout -> Google Pay -> My Activity/My Activity.html
 */
export function parseGpayTakeoutHtml(html: string): ParseResult {
  const transactions: ParsedTransaction[] = [];
  const skippedRows: SkippedRecord[] = [];
  const errors: ParseErrorRecord[] = [];

  const $ = cheerio.load(html);
  const cells = $(".outer-cell");

  if (cells.length === 0) {
    return {
      sourceType: "gpay_takeout",
      detectedFormat: "Google Pay Takeout HTML",
      bankName: null,
      transactions,
      skippedRows,
      errors: [{ raw: html.slice(0, 120), error: "No Google Takeout activity cards (.outer-cell) found in HTML." }],
    };
  }

  cells.each((idx, el) => {
    const card = $(el);
    const contentCell = card.find(".content-cell").first();
    const captionCell = card.find(".content-cell.mdl-typography--caption").first();

    // Extract text lines cleanly by splitting on <br>
    const contentHtml = contentCell.html() || "";
    const contentLines = contentHtml
      .split(/<br\s*\/?>/i)
      .map((frag) => cheerio.load(frag).text().replace(/\s+/g, " ").trim())
      .filter(Boolean);

    const captionHtml = captionCell.html() || "";
    const captionLines = captionHtml
      .split(/<br\s*\/?>/i)
      .map((frag) => cheerio.load(frag).text().replace(/\s+/g, " ").trim())
      .filter(Boolean);
    const captionText = captionLines.join("\n");
    const fullText = [...contentLines, ...captionLines].filter(Boolean).join("\n");

    if (!fullText) return;

    if (FAILED_STATUS_REGEX.test(captionText)) {
      skippedRows.push({
        line: idx + 1,
        raw: fullText,
        reason: "Non-completed Google Pay transaction (failed/cancelled/pending)",
      });
      return;
    }

    const titleLine = contentLines[0] ?? "";
    const dateLine = contentLines.find((line, i) => i > 0 && parseIndianDateTime(line) !== null) ?? contentLines[1] ?? "";

    const sentence = parseGpayActivitySentence(titleLine);
    if (!sentence) {
      skippedRows.push({
        line: idx + 1,
        raw: fullText,
        reason: "Not a payment/transfer activity item",
      });
      return;
    }

    const parsedDt = parseIndianDateTime(dateLine) ?? parseIndianDateTime(fullText);
    if (!parsedDt) {
      errors.push({
        line: idx + 1,
        raw: fullText,
        error: `Could not parse timestamp from "${dateLine}"`,
      });
      return;
    }

    const vpa = extractVpa(fullText);
    const upiRefId = extractUpiRefId(fullText);
    const counterpartyClean =
      sentence.counterparty && !sentence.counterparty.includes("@")
        ? cleanMerchantName(sentence.counterparty)
        : null;

    const entities = extractUpiEntities(fullText, {
      vpa: vpa || (sentence.counterparty?.includes("@") ? extractVpa(sentence.counterparty) : null),
      merchantName: counterpartyClean,
      upiRefId,
    });

    const dedupeHash = computeDedupeHash({
      upiRefId: entities.upiRefId,
      transactionDate: parsedDt.transactionDate,
      direction: sentence.direction,
      amountPaise: sentence.amountPaise,
      vpa: entities.vpa,
      merchantName: entities.merchantName,
      rawText: fullText,
    });

    transactions.push({
      sourceType: "gpay_takeout",
      rawText: fullText,
      amountPaise: sentence.amountPaise,
      direction: sentence.direction,
      currency: "INR",
      transactionDate: parsedDt.transactionDate,
      transactionTimestamp: parsedDt.transactionTimestamp,
      timeOfDayMinutes: parsedDt.timeOfDayMinutes,
      dayOfWeek: parsedDt.dayOfWeek,
      upiRefId: entities.upiRefId,
      merchantName: entities.merchantName,
      vpa: entities.vpa,
      bankName: entities.bankName || extractBankName(fullText) || "Google Pay",
      paymentMethod: "UPI",
      accountLast4: sentence.accountLast4 || entities.accountLast4,
      dedupeHash,
      parseConfidence: 0.97,
      parseNotes: ["stage1:gpay_takeout_html", ...entities.notes],
    });
  });

  return {
    sourceType: "gpay_takeout",
    detectedFormat: "Google Pay Takeout HTML",
    bankName: "Google Pay",
    transactions,
    skippedRows,
    errors,
  };
}

interface GpayJsonItem {
  title?: string;
  description?: string;
  time?: string;
  timestamp?: string;
  date?: string;
  amount?: string | number;
  direction?: string;
  type?: string;
  status?: string;
  merchant?: string;
  recipient?: string;
  merchantName?: string;
  vpa?: string;
  upiId?: string;
  upiRefId?: string;
  transactionId?: string;
  utr?: string;
  bankName?: string;
  accountLast4?: string;
  details?: Array<{ name?: string; value?: string }>;
}

/**
 * Parses Google Pay Takeout JSON (either Google Takeout MyActivity.json or structured GPay JSON)
 */
export function parseGpayTakeoutJson(jsonText: string): ParseResult {
  const transactions: ParsedTransaction[] = [];
  const skippedRows: SkippedRecord[] = [];
  const errors: ParseErrorRecord[] = [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return {
      sourceType: "gpay_takeout",
      detectedFormat: "Google Pay Takeout JSON",
      bankName: "Google Pay",
      transactions,
      skippedRows,
      errors: [{ raw: jsonText.slice(0, 120), error: `Invalid JSON: ${(err as Error).message}` }],
    };
  }

  const items: GpayJsonItem[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray((parsed as Record<string, unknown>)?.transactions)
      ? ((parsed as Record<string, unknown>).transactions as GpayJsonItem[])
      : Array.isArray((parsed as Record<string, unknown>)?.activities)
        ? ((parsed as Record<string, unknown>).activities as GpayJsonItem[])
        : [];

  if (items.length === 0) {
    return {
      sourceType: "gpay_takeout",
      detectedFormat: "Google Pay Takeout JSON",
      bankName: "Google Pay",
      transactions,
      skippedRows,
      errors: [{ raw: jsonText.slice(0, 120), error: "JSON contains no transaction array." }],
    };
  }

  items.forEach((item, idx) => {
    const rawStr = JSON.stringify(item);
    const detailsText = (item.details ?? [])
      .map((d) => [d.name, d.value].filter(Boolean).join(": "))
      .join(" | ");
    const combined = [item.title, item.description, detailsText, item.vpa, item.upiId]
      .filter(Boolean)
      .join(" ");

    const statusStr = [item.status, detailsText].filter(Boolean).join(" ");
    if (FAILED_STATUS_REGEX.test(statusStr)) {
      skippedRows.push({
        line: idx + 1,
        raw: rawStr,
        reason: `Skipped non-completed status: ${item.status || "failed/cancelled"}`,
      });
      return;
    }

    const sentence = item.title ? parseGpayActivitySentence(item.title) : null;

    let amountPaise: number | null = sentence?.amountPaise ?? null;
    let direction: TransactionDirection = sentence?.direction ?? "debit";

    if (amountPaise === null && item.amount !== undefined) {
      const amt = parseAmountToPaise(item.amount);
      if (amt) {
        amountPaise = amt.amountPaise;
        const dirHint = (item.direction || item.type || "").toLowerCase();
        if (dirHint.includes("credit") || dirHint.includes("received") || dirHint === "cr") {
          direction = "credit";
        } else {
          direction = "debit";
        }
      }
    }

    if (!amountPaise) {
      skippedRows.push({
        line: idx + 1,
        raw: rawStr,
        reason: "No valid transaction amount found in JSON item",
      });
      return;
    }

    const timeStr = item.time || item.timestamp || item.date || "";
    const parsedDt = parseIndianDateTime(timeStr);
    if (!parsedDt) {
      errors.push({
        line: idx + 1,
        raw: rawStr,
        error: `Could not parse timestamp "${timeStr}"`,
      });
      return;
    }

    const explicitMerchant = item.merchantName || item.merchant || item.recipient || sentence?.counterparty || null;
    const explicitVpa = item.vpa || item.upiId || (explicitMerchant?.includes("@") ? extractVpa(explicitMerchant) : null);
    const explicitRef = item.upiRefId || item.utr || item.transactionId || null;

    const entities = extractUpiEntities(combined, {
      vpa: explicitVpa,
      merchantName: explicitMerchant && !explicitMerchant.includes("@") ? explicitMerchant : null,
      upiRefId: explicitRef,
      bankName: item.bankName || "Google Pay",
    });

    const dedupeHash = computeDedupeHash({
      upiRefId: entities.upiRefId,
      transactionDate: parsedDt.transactionDate,
      direction,
      amountPaise,
      vpa: entities.vpa,
      merchantName: entities.merchantName,
      rawText: combined || rawStr,
    });

    transactions.push({
      sourceType: "gpay_takeout",
      rawText: rawStr,
      amountPaise,
      direction,
      currency: "INR",
      transactionDate: parsedDt.transactionDate,
      transactionTimestamp: parsedDt.transactionTimestamp,
      timeOfDayMinutes: parsedDt.timeOfDayMinutes,
      dayOfWeek: parsedDt.dayOfWeek,
      upiRefId: entities.upiRefId,
      merchantName: entities.merchantName,
      vpa: entities.vpa,
      bankName: entities.bankName || "Google Pay",
      paymentMethod: "UPI",
      accountLast4: item.accountLast4 || sentence?.accountLast4 || entities.accountLast4,
      dedupeHash,
      parseConfidence: 0.97,
      parseNotes: ["stage1:gpay_takeout_json", ...entities.notes],
    });
  });

  return {
    sourceType: "gpay_takeout",
    detectedFormat: "Google Pay Takeout JSON",
    bankName: "Google Pay",
    transactions,
    skippedRows,
    errors,
  };
}

/**
 * Parses Google Pay Takeout Transactions CSV (e.g. Google Pay/Transactions/Transactions.csv)
 */
export function parseGpayTakeoutCsv(csvText: string): ParseResult {
  const transactions: ParsedTransaction[] = [];
  const skippedRows: SkippedRecord[] = [];
  const errors: ParseErrorRecord[] = [];

  const records: Record<string, string>[] = parse(csvText, {
    bom: true,
    columns: true,
    skip_empty_lines: true,
    relax_column_count: true,
    trim: true,
  });

  records.forEach((rec, idx) => {
    const get = (keys: string[]): string => {
      for (const k of Object.keys(rec)) {
        const nk = k.toLowerCase().trim();
        if (keys.some((target) => nk === target || nk.includes(target))) {
          if (rec[k]) return rec[k];
        }
      }
      return "";
    };

    const rawStr = JSON.stringify(rec);
    const status = get(["status"]);
    if (status && FAILED_STATUS_REGEX.test(status)) {
      skippedRows.push({
        line: idx + 2,
        raw: rawStr,
        reason: `Skipped status: ${status}`,
      });
      return;
    }

    const timeVal = get(["time", "date", "timestamp"]);
    const descVal = get(["description", "title", "merchant", "recipient"]);
    const amountVal = get(["amount"]);
    const txIdVal = get(["upi transaction id", "upi ref", "utr", "transaction id"]);
    const vpaVal = get(["vpa", "upi id"]);
    const payMethodVal = get(["payment method"]);

    const parsedDt = parseIndianDateTime(timeVal);
    if (!parsedDt) {
      errors.push({
        line: idx + 2,
        raw: rawStr,
        error: `Could not parse Google Pay CSV time: "${timeVal}"`,
      });
      return;
    }

    const sentence = parseGpayActivitySentence(descVal);
    const amt = parseAmountToPaise(amountVal);
    const amountPaise = amt?.amountPaise ?? sentence?.amountPaise ?? null;

    if (!amountPaise) {
      skippedRows.push({
        line: idx + 2,
        raw: rawStr,
        reason: "Missing or zero amount",
      });
      return;
    }

    let direction: TransactionDirection = sentence?.direction ?? "debit";
    if (!sentence && /\breceived\b|\brefund\b|\bcashback\b|\breward\b/i.test(descVal)) {
      direction = "credit";
    }

    const combined = [descVal, vpaVal, txIdVal, payMethodVal].filter(Boolean).join(" | ");
    const entities = extractUpiEntities(combined, {
      vpa: vpaVal || null,
      merchantName: sentence?.counterparty || null,
      upiRefId: txIdVal || null,
      bankName: extractBankName(payMethodVal) || "Google Pay",
    });

    const dedupeHash = computeDedupeHash({
      upiRefId: entities.upiRefId,
      transactionDate: parsedDt.transactionDate,
      direction,
      amountPaise,
      vpa: entities.vpa,
      merchantName: entities.merchantName,
      rawText: descVal || rawStr,
    });

    transactions.push({
      sourceType: "gpay_takeout",
      rawText: rawStr,
      amountPaise,
      direction,
      currency: "INR",
      transactionDate: parsedDt.transactionDate,
      transactionTimestamp: parsedDt.transactionTimestamp,
      timeOfDayMinutes: parsedDt.timeOfDayMinutes,
      dayOfWeek: parsedDt.dayOfWeek,
      upiRefId: entities.upiRefId,
      merchantName: entities.merchantName,
      vpa: entities.vpa,
      bankName: entities.bankName || "Google Pay",
      paymentMethod: "UPI",
      accountLast4: extractAccountLast4(payMethodVal) || entities.accountLast4,
      dedupeHash,
      parseConfidence: 0.96,
      parseNotes: ["stage1:gpay_takeout_csv", ...entities.notes],
    });
  });

  return {
    sourceType: "gpay_takeout",
    detectedFormat: "Google Pay Takeout CSV",
    bankName: "Google Pay",
    transactions,
    skippedRows,
    errors,
  };
}

export function parseGpayTakeout(content: string, filename?: string): ParseResult {
  const trimmed = content.trim();
  const ext = filename?.toLowerCase().split(".").pop();

  if (ext === "json" || trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return parseGpayTakeoutJson(trimmed);
  }
  if (ext === "html" || ext === "htm" || /<html|outer-cell|content-cell/i.test(trimmed)) {
    return parseGpayTakeoutHtml(trimmed);
  }
  return parseGpayTakeoutCsv(trimmed);
}
