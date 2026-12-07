import {
  computeDedupeHash,
  extractAccountLast4,
  extractBankName,
  extractUpiEntities,
  parseAmountToPaise,
  parseIndianDateTime,
} from "./entity-extractor";
import type { ParseResult, ParsedTransaction, SkippedRecord, ParseErrorRecord } from "./types";
import type { TransactionDirection } from "@/db/schema";

const IGNORE_SMS_REGEX =
  /\b(otp|one time password|verification code|failed|declined|insufficient\s+(?:funds|balance)|could not be processed|mandate created|bill is due|minimum due|statement generated)\b/i;

const AMOUNT_PATTERNS = [
  /(?:INR|Rs\.?|₹)\s*([\d,]+(?:\.\d{1,2})?)/i,
  /(?:debited|credited|sent|paid|spent|deducted)\s+(?:by|for|with|of)?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i,
];

/**
 * Splits a pasted block of raw Indian bank SMS alerts into individual SMS messages.
 * Supports blank-line separation, `---` separators, or line-per-SMS pastes.
 */
export function splitSmsBlock(rawInput: string): string[] {
  const normalized = rawInput.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  // First split by blank lines or horizontal dividers (---)
  const blocks = normalized
    .split(/\n\s*(?:---+|\*\*\*+)?\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  const messages: string[] = [];
  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length <= 1) {
      messages.push(block);
      continue;
    }

    // Check if multiple lines are actually independent single-line SMS alerts
    const linesWithCurrency = lines.filter((l) =>
      /(?:Rs\.?|INR|₹|\bdebited\b|\bcredited\b|\bSent\b)/i.test(l)
    );
    if (linesWithCurrency.length >= 2) {
      let current = "";
      for (const line of lines) {
        // Optional timestamp/sender header right before an SMS, e.g. "[15 Nov 2026, 9:04 AM]" or "From: AD-HDFCBK"
        if (/^(?:\[.*?\]|from:\s*[a-z0-9-]+)$/i.test(line)) {
          if (current) messages.push(current.trim());
          current = line + " ";
          continue;
        }
        const looksLikeNewSms = /(?:Rs\.?|INR|₹|\bSent\b|\bDear\b|\bICICI\b|\bHDFC\b|\bSBI\b|\bAxis\b|\bKotak\b)/i.test(
          line
        );
        if (current && looksLikeNewSms && !/^(?:\[.*?\]|from:\s*[a-z0-9-]+)\s*$/i.test(current)) {
          messages.push(current.trim());
          current = line;
        } else {
          current = current ? `${current} ${line}` : line;
        }
      }
      if (current.trim()) messages.push(current.trim());
    } else {
      // Multi-line single SMS (e.g., HDFC sends multi-line alerts with "Sent Rs.30\nFrom HDFC...\nTo ...\nOn 15/11/26\nRef ...")
      messages.push(lines.join(" "));
    }
  }

  return messages;
}

function detectSmsDirection(sms: string): TransactionDirection | null {
  const lower = sms.toLowerCase();

  // Check primary account action verb (avoid being tricked by "AMAZON PAY INDIA credited" in ICICI debit SMS!)
  if (
    /(?:a\/c|acct|account|ac|card|upi\s+user)[^.;]{0,45}\b(?:debited|spent|deducted|withdrawn)\b/i.test(
      sms
    )
  ) {
    return "debit";
  }
  if (/^\s*(?:\[[^\]]+\]\s*)?(?:sent|paid|spent|debited|inr\s*[\d,.]+\s*debited|rs\.?\s*[\d,.]+\s*debited|₹\s*[\d,.]+\s*debited)/i.test(sms)) {
    return "debit";
  }
  if (
    /(?:a\/c|acct|account|ac)[^.;]{0,45}\b(?:credited|deposited|received)\b/i.test(sms)
  ) {
    return "credit";
  }
  if (/\b(?:debited|sent|paid|spent|withdrawn|deducted)\b/.test(lower)) {
    return "debit";
  }
  if (/\b(?:credited|received|refunded|cashback)\b/.test(lower)) {
    return "credit";
  }
  return null;
}

function extractSmsAmount(sms: string): number | null {
  // Remove "Avl Bal: INR 42,105.20" / "Bal Rs.12,345" so we never extract available balance as txn amount
  const withoutBalance = sms.replace(
    /(?:avl\.?\s*bal(?:ance)?|available\s*bal(?:ance)?|bal(?:ance)?\s*(?:is|:)?)\s*[:.]?\s*(?:INR|Rs\.?|₹)?\s*[\d,]+(?:\.\d{1,2})?/gi,
    ""
  );

  for (const pat of AMOUNT_PATTERNS) {
    const m = withoutBalance.match(pat);
    if (m?.[1]) {
      const parsed = parseAmountToPaise(m[1]);
      if (parsed) return parsed.amountPaise;
    }
  }
  return null;
}

export function parseBankSmsAlerts(
  rawInput: string,
  fallbackDate?: string
): ParseResult {
  const transactions: ParsedTransaction[] = [];
  const skippedRows: SkippedRecord[] = [];
  const errors: ParseErrorRecord[] = [];

  const messages = splitSmsBlock(rawInput);

  if (messages.length === 0) {
    return {
      sourceType: "bank_sms",
      detectedFormat: "Indian Bank SMS Alerts",
      bankName: null,
      transactions,
      skippedRows,
      errors: [{ raw: "", error: "No SMS text provided." }],
    };
  }

  const detectedBanks = new Set<string>();

  messages.forEach((sms, idx) => {
    const lineNo = idx + 1;

    if (IGNORE_SMS_REGEX.test(sms)) {
      skippedRows.push({
        line: lineNo,
        raw: sms,
        reason: "Ignored non-completed / OTP / informational SMS",
      });
      return;
    }

    const direction = detectSmsDirection(sms);
    if (!direction) {
      skippedRows.push({
        line: lineNo,
        raw: sms,
        reason: "Not a debit or credit transaction alert",
      });
      return;
    }

    const amountPaise = extractSmsAmount(sms);
    if (!amountPaise) {
      errors.push({
        line: lineNo,
        raw: sms,
        error: "Could not extract transaction amount from SMS",
      });
      return;
    }

    // Extract optional bracketed timestamp header like "[15 Nov 2026, 09:04 AM]"
    const headerBracket = sms.match(/^\[([^\]]+)\]/);
    const bodyText = headerBracket ? sms.slice(headerBracket[0].length).trim() : sms;

    // Strip helpline numbers so date/ref extractors aren't confused
    const cleanedForDate = bodyText.replace(/call\s*[-:]?\s*\d{6,}/gi, "");

    let parsedDt = parseIndianDateTime(cleanedForDate);
    if (headerBracket) {
      const headerDt = parseIndianDateTime(headerBracket[1]);
      if (!parsedDt && headerDt) {
        parsedDt = headerDt;
      } else if (parsedDt && !parsedDt.transactionTimestamp && headerDt?.transactionTimestamp) {
        // Enrich SMS date with header timestamp if dates match
        if (parsedDt.transactionDate === headerDt.transactionDate) {
          parsedDt = headerDt;
        }
      }
    }

    if (!parsedDt && fallbackDate) {
      parsedDt = parseIndianDateTime(fallbackDate);
    }

    if (!parsedDt) {
      // Fallback to today's IST date only if SMS completely omits a date
      const nowIst = new Date(Date.now() + 330 * 60 * 1000);
      const todayIso = nowIst.toISOString().slice(0, 10);
      parsedDt = parseIndianDateTime(todayIso)!;
    }

    const entities = extractUpiEntities(bodyText);
    const bankName = entities.bankName || extractBankName(sms);
    if (bankName) detectedBanks.add(bankName);

    const dedupeHash = computeDedupeHash({
      upiRefId: entities.upiRefId,
      transactionDate: parsedDt.transactionDate,
      direction,
      amountPaise,
      vpa: entities.vpa,
      merchantName: entities.merchantName,
      rawText: bodyText,
    });

    transactions.push({
      sourceType: "bank_sms",
      rawText: sms,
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
      bankName,
      paymentMethod: entities.paymentMethod,
      accountLast4: entities.accountLast4 || extractAccountLast4(sms),
      dedupeHash,
      parseConfidence: entities.vpa || entities.upiRefId ? 0.95 : 0.84,
      parseNotes: ["stage1:indian_bank_sms", ...entities.notes],
    });
  });

  return {
    sourceType: "bank_sms",
    detectedFormat: "Indian Bank SMS Alerts",
    bankName: detectedBanks.size === 1 ? [...detectedBanks][0] : null,
    transactions,
    skippedRows,
    errors,
  };
}
