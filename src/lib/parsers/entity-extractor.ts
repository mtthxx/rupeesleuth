import crypto from "crypto";
import type { PaymentMethod, TransactionDirection } from "@/db/schema";

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const KNOWN_EMAIL_DOMAINS = new Set([
  "gmail",
  "yahoo",
  "outlook",
  "hotmail",
  "live",
  "icloud",
  "protonmail",
  "rediffmail",
  "ymail",
]);

const KNOWN_UPI_HANDLES = new Set([
  "okaxis",
  "okicici",
  "okhdfcbank",
  "oksbi",
  "ybl",
  "ibl",
  "axl",
  "paytm",
  "ptyes",
  "ptaxis",
  "pthdfc",
  "ptsbi",
  "upi",
  "icici",
  "hdfcbank",
  "axisbank",
  "sbi",
  "kotak",
  "apl",
  "rapl",
  "airtel",
  "airtelpaymentsbank",
  "jio",
  "freecharge",
  "jupiteraxis",
  "sliceaxis",
  "naviaxis",
  "yesbank",
  "yesbankltd",
  "federal",
  "fbl",
  "indus",
  "barodampay",
  "uboi",
  "cnrb",
  "pnb",
  "idfcfirst",
  "rbl",
  "bharatpe",
  "postbank",
  "pingpay",
  "waaxis",
  "wahdfcbank",
  "waicici",
  "wasbi",
  "ikwik",
  "fam",
  "superyes",
  "timecosmos",
  "okbizaxis",
  "okbizicici",
  "okbizhdfcbank",
  "okbizsbi",
  "mairtel",
  "axisb",
  "hdfc",
  "citi",
  "citigold",
  "hsbc",
  "sc",
  "dbs",
  "kvb",
  "sib",
  "cub",
  "bandhan",
  "equitas",
  "aubank",
  "ujjivan",
  "mahb",
  "indianbank",
  "iob",
  "centralbank",
  "unionbank",
  "ucobank",
  "boi",
  "bom",
  "kbl",
  "tmb",
  "csb",
  "dlb",
  "jkb",
  "nsdl",
  "payzapp",
  "cred",
  "amazonpay",
  "gpay",
]);

export interface ParsedDateTime {
  transactionDate: string; // YYYY-MM-DD in IST
  transactionTimestamp: string | null; // YYYY-MM-DDTHH:mm:ss+05:30
  timeOfDayMinutes: number | null;
  dayOfWeek: number; // 0..6
}

export interface ExtractedEntities {
  vpa: string | null;
  upiRefId: string | null;
  merchantName: string | null;
  bankName: string | null;
  paymentMethod: PaymentMethod;
  accountLast4: string | null;
  notes: string[];
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function normalizeYear(y: number): number {
  if (y < 100) {
    return y >= 70 ? 1900 + y : 2000 + y;
  }
  return y;
}

export function computeDayOfWeekForDate(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
}

function buildDateTime(
  year: number,
  month: number,
  day: number,
  hour?: number | null,
  minute?: number | null,
  second?: number | null
): ParsedDateTime | null {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }

  // Validate calendar date (e.g. reject Feb 30)
  const check = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  const transactionDate = `${year}-${pad2(month)}-${pad2(day)}`;
  const dayOfWeek = check.getUTCDay();

  if (hour !== undefined && hour !== null && minute !== undefined && minute !== null) {
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
      return {
        transactionDate,
        transactionTimestamp: null,
        timeOfDayMinutes: null,
        dayOfWeek,
      };
    }
    const sec = second !== undefined && second !== null && second >= 0 && second <= 59 ? second : 0;
    const transactionTimestamp = `${transactionDate}T${pad2(hour)}:${pad2(minute)}:${pad2(sec)}+05:30`;
    return {
      transactionDate,
      transactionTimestamp,
      timeOfDayMinutes: hour * 60 + minute,
      dayOfWeek,
    };
  }

  return {
    transactionDate,
    transactionTimestamp: null,
    timeOfDayMinutes: null,
    dayOfWeek,
  };
}

function parseTimeComponent(text: string): {
  hour: number;
  minute: number;
  second: number;
} | null {
  // Match 12-hour format like 9:04 AM, 09:04:12 PM, 10:05am
  const match12 = text.match(
    /(?:^|[\s,T@]|at\s+)(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)\b/i
  );
  if (match12) {
    let hour = parseInt(match12[1], 10);
    const minute = parseInt(match12[2], 10);
    const second = match12[3] ? parseInt(match12[3], 10) : 0;
    const meridiem = match12[4].toLowerCase();
    if (hour >= 1 && hour <= 12 && minute <= 59) {
      if (meridiem === "pm" && hour !== 12) hour += 12;
      if (meridiem === "am" && hour === 12) hour = 0;
      return { hour, minute, second };
    }
  }

  // Match 24-hour format like 20:14:22, 08:42 IST, T09:05:00
  const match24 = text.match(
    /(?:^|[\s,T@]|at\s+)([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?(?:\s*(?:IST|hrs|h))?(?=$|[\s,.)+;])/i
  );
  if (match24) {
    return {
      hour: parseInt(match24[1], 10),
      minute: parseInt(match24[2], 10),
      second: match24[3] ? parseInt(match24[3], 10) : 0,
    };
  }

  return null;
}

/**
 * Converts a UTC/offset ISO string to IST (+05:30) components.
 */
function parseIsoToIst(input: string): ParsedDateTime | null {
  const isoWithTz = input.match(
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})$/i
  );
  if (!isoWithTz) return null;

  const dateObj = new Date(input);
  if (Number.isNaN(dateObj.getTime())) return null;

  // Shift UTC ms by +05:30 (330 minutes) and read UTC fields
  const istMs = dateObj.getTime() + 330 * 60 * 1000;
  const ist = new Date(istMs);

  return buildDateTime(
    ist.getUTCFullYear(),
    ist.getUTCMonth() + 1,
    ist.getUTCDate(),
    ist.getUTCHours(),
    ist.getUTCMinutes(),
    ist.getUTCSeconds()
  );
}

/**
 * Parses a wide variety of Indian bank, GPay Takeout, and SMS date/time strings into IST.
 */
export function parseIndianDateTime(
  dateInput: string,
  separateTimeInput?: string | null
): ParsedDateTime | null {
  const cleaned = dateInput
    .replace(/\u202f|\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;

  // 1. Strict ISO-8601 with timezone (e.g. GPay Takeout JSON UTC timestamps)
  const isoTz = parseIsoToIst(cleaned);
  if (isoTz) return isoTz;

  const timeSource = separateTimeInput ? `${cleaned} ${separateTimeInput}` : cleaned;
  const timePart = parseTimeComponent(timeSource);

  // 2. YYYY-MM-DD (optionally followed by time)
  const ymd = cleaned.match(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (ymd) {
    return buildDateTime(
      parseInt(ymd[1], 10),
      parseInt(ymd[2], 10),
      parseInt(ymd[3], 10),
      timePart?.hour,
      timePart?.minute,
      timePart?.second
    );
  }

  // 3. Google Pay Takeout style: "Nov 15, 2026, 9:04:12 AM GMT+05:30" or "Nov 15, 2026"
  const mdyText = cleaned.match(
    /\b([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{2,4})\b/
  );
  if (mdyText) {
    const month = MONTHS[mdyText[1].toLowerCase()];
    if (month) {
      // Check if there is a non-IST GMT offset (e.g. GMT+00:00 or UTC)
      const gmtMatch = cleaned.match(/(?:GMT|UTC)\s*([+-]\d{2}):?(\d{2})/i);
      const isUtc = /\bUTC\b/i.test(cleaned) && !gmtMatch;
      const year = normalizeYear(parseInt(mdyText[3], 10));
      const day = parseInt(mdyText[2], 10);

      if (timePart && (isUtc || (gmtMatch && `${gmtMatch[1]}:${gmtMatch[2]}` !== "+05:30"))) {
        const offsetSign = gmtMatch?.[1]?.startsWith("-") ? -1 : 1;
        const offsetH = gmtMatch ? Math.abs(parseInt(gmtMatch[1], 10)) : 0;
        const offsetM = gmtMatch ? parseInt(gmtMatch[2], 10) : 0;
        const totalOffsetMin = offsetSign * (offsetH * 60 + offsetM);
        const utcMs =
          Date.UTC(year, month - 1, day, timePart.hour, timePart.minute, timePart.second) -
          totalOffsetMin * 60 * 1000;
        const ist = new Date(utcMs + 330 * 60 * 1000);
        return buildDateTime(
          ist.getUTCFullYear(),
          ist.getUTCMonth() + 1,
          ist.getUTCDate(),
          ist.getUTCHours(),
          ist.getUTCMinutes(),
          ist.getUTCSeconds()
        );
      }

      return buildDateTime(
        year,
        month,
        day,
        timePart?.hour,
        timePart?.minute,
        timePart?.second
      );
    }
  }

  // 4. Indian bank style with month name: "18-Nov-26", "18 Nov 2026", "19Nov26", "02-Dec-2026"
  const dmyText = cleaned.match(
    /\b(\d{1,2})[\s\-/]*([A-Za-z]{3,9})[\s\-/,]*(\d{2,4})\b/
  );
  if (dmyText) {
    const month = MONTHS[dmyText[2].toLowerCase()];
    if (month) {
      return buildDateTime(
        normalizeYear(parseInt(dmyText[3], 10)),
        month,
        parseInt(dmyText[1], 10),
        timePart?.hour,
        timePart?.minute,
        timePart?.second
      );
    }
  }

  // 5. Indian numeric DD/MM/YY, DD/MM/YYYY, DD-MM-YYYY, DD.MM.YY
  const dmyNum = cleaned.match(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/);
  if (dmyNum) {
    let day = parseInt(dmyNum[1], 10);
    let month = parseInt(dmyNum[2], 10);
    const year = normalizeYear(parseInt(dmyNum[3], 10));

    // Handle edge case where a US-formatted CSV had MM/DD/YYYY (month > 12 -> swap)
    if (month > 12 && day <= 12) {
      const tmp = day;
      day = month;
      month = tmp;
    }

    return buildDateTime(
      year,
      month,
      day,
      timePart?.hour,
      timePart?.minute,
      timePart?.second
    );
  }

  return null;
}

/**
 * Parses INR currency amounts into integer paise.
 * Supports: "₹1,25,000.50", "Rs. 30.00", "INR 485", "-250.75", "(150.00)", "180.0"
 */
export function parseAmountToPaise(raw: string | number | null | undefined): {
  amountPaise: number;
  isNegative: boolean;
} | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw === 0) return null;
    return {
      amountPaise: Math.round(Math.abs(raw) * 100),
      isNegative: raw < 0,
    };
  }

  const trimmed = raw.trim();
  if (!trimmed || trimmed === "-" || trimmed === "--" || trimmed.toLowerCase() === "nil") {
    return null;
  }

  const isParenNeg = trimmed.startsWith("(") && trimmed.endsWith(")");
  const isMinusNeg = /^[-−]/.test(trimmed) || /(?:₹|rs\.?|inr)\s*[-−]/i.test(trimmed);

  const numericStr = trimmed
    .replace(/^(?:INR|Rs\.?|₹)\s*/i, "")
    .replace(/[₹,\s()]/g, "")
    .replace(/\s*(?:DR|CR|INR|Rs\.?)$/i, "")
    .replace(/^[+−-]/, "");

  if (!/^\d+(?:\.\d+)?$/.test(numericStr)) {
    return null;
  }

  const value = Number(numericStr);
  if (!Number.isFinite(value) || value <= 0) return null;

  return {
    amountPaise: Math.round(value * 100),
    isNegative: isParenNeg || isMinusNeg,
  };
}

/**
 * Extracts a valid Indian UPI VPA (e.g., ramesh.chai@okaxis, swiggyupi@axisbank)
 * while filtering out email addresses like support@hdfcbank.com.
 */
export function extractVpa(text: string): string | null {
  if (!text) return null;

  const isValidCandidate = (candidate: string): boolean => {
    const [user, handle] = candidate.split("@");
    if (!user || !handle || user.length < 2 || handle.length < 2) return false;
    if (KNOWN_EMAIL_DOMAINS.has(handle)) return false;
    if (handle === "example" || handle === "email") return false;
    return true;
  };

  // Special handling for HDFC-style dash-delimited narrations:
  // UPI-MERCHANT-SWIGGYUPI@AXISBANK-UTIB0000100-431298765432-ORDER
  if (/(?:^|[\s"'|])UPI-/i.test(text)) {
    const dashParts = text.split("-");
    for (const part of dashParts) {
      if (!part.includes("@")) continue;
      const m = part.match(
        /([a-zA-Z0-9][a-zA-Z0-9._]{1,63}@[a-zA-Z][a-zA-Z0-9]{1,31})(?!\.[a-zA-Z]{2,})(?![a-zA-Z0-9])/
      );
      if (m) {
        const candidate = m[1].toLowerCase();
        if (isValidCandidate(candidate)) {
          return candidate;
        }
      }
    }
  }

  // Match username@handle not followed by a domain TLD like .com / .in / .co.in
  const regex =
    /(?<![a-zA-Z0-9._-])([a-zA-Z0-9][a-zA-Z0-9._-]{1,63}@[a-zA-Z][a-zA-Z0-9]{1,31})(?!\.[a-zA-Z]{2,})(?![a-zA-Z0-9])/g;

  const candidates: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const candidate = match[1].toLowerCase();
    if (!isValidCandidate(candidate)) continue;
    candidates.push(candidate);
  }

  if (candidates.length === 0) return null;

  // Prefer known UPI PSP/bank handles
  const known = candidates.find((c) => KNOWN_UPI_HANDLES.has(c.split("@")[1]));
  return known ?? candidates[0];
}

/**
 * Extracts 12-digit NPCI UPI Reference ID (UTR/RRN) or GPay alphanumeric transaction ID.
 */
export function extractUpiRefId(text: string): string | null {
  if (!text) return null;

  // 1. Explicitly labeled 12-digit UPI ref / UTR / RRN / Refno
  const explicitNumeric = text.match(
    /(?:UPI\s*(?:Ref(?:\s*No\.?)?|Txn\s*ID|Transaction\s*ID|ID)?|Ref(?:\s*No\.?|no\.?|\.)|UTR|RRN)\s*[:#/\-\s]\s*(\d{12})\b/i
  );
  if (explicitNumeric && !explicitNumeric[1].startsWith("1800")) {
    return explicitNumeric[1];
  }

  // 2. UPI:432211009988 or UPI/DR/432011223344 or UPI/P2M/432144556677 or -431298765432-
  const structuredNumeric = text.match(
    /(?:UPI[:/\-](?:(?:DR|CR|P2P|P2M|REV|INTENT)[/\-])?|[/-])(\d{12})(?=[/\-\s.,)]|$)/i
  );
  if (structuredNumeric && !structuredNumeric[1].startsWith("1800")) {
    return structuredNumeric[1];
  }

  // 3. Google Pay Takeout alphanumeric UPI Transaction ID (when not 12-digit numeric)
  const gpayTxId = text.match(
    /UPI\s+Transaction\s+ID\s*[:#]\s*([A-Za-z0-9]{10,36})\b/i
  );
  if (gpayTxId) {
    return gpayTxId[1];
  }

  // 4. Standalone 12-digit number not preceded by account/call/toll-free keywords and not part of a VPA
  const fallbackMatches = text.matchAll(/(?<![a-zA-Z0-9@])\b(\d{12})\b(?![@])/g);
  for (const m of fallbackMatches) {
    const val = m[1];
    if (val.startsWith("1800") || val.startsWith("0000")) continue;
    const prefix = text.slice(Math.max(0, (m.index ?? 0) - 18), m.index ?? 0).toLowerCase();
    if (/(?:a\/c|acct|account|call|helpline|card|bal)/.test(prefix)) continue;
    return val;
  }

  return null;
}

export function extractBankName(text: string): string | null {
  const lower = text.toLowerCase();
  if (/\bhdfc\b|hdfcbk|okhdfcbank|@hdfcbank/.test(lower)) return "HDFC Bank";
  if (/\bicici\b|icicib|okicici|@icici/.test(lower)) return "ICICI Bank";
  if (/\bsbi\b|state bank|sbiinb|oksbi|@sbi/.test(lower)) return "SBI";
  if (/\baxis\b|axisbk|okaxis|@axisbank/.test(lower)) return "Axis Bank";
  if (/\bkotak\b|kotakb|@kotak/.test(lower)) return "Kotak Bank";
  if (/\bidfc\b|idfcfirst/.test(lower)) return "IDFC First Bank";
  if (/\byes\s*bank\b|@ybl|@yesbank/.test(lower)) return "Yes Bank";
  if (/\bindusind\b/.test(lower)) return "IndusInd Bank";
  if (/\bfederal\b/.test(lower)) return "Federal Bank";
  if (/\bpaytm\s*payments?\s*bank\b/.test(lower)) return "Paytm Payments Bank";
  if (/\bbob\b|bank of baroda/.test(lower)) return "Bank of Baroda";
  if (/\bpnb\b|punjab national/.test(lower)) return "PNB";
  return null;
}

export function extractAccountLast4(text: string): string | null {
  const m = text.match(
    /(?:a\/c|acct|account|ac)\s*(?:no\.?)?\s*(?:ending\s*(?:with|in)?\s*)?(?:[*xX]+)(\d{3,4})\b/i
  );
  if (m) return m[1];
  const m2 = text.match(/bank\s+account\s+[xX*]+(\d{4})\b/i);
  return m2 ? m2[1] : null;
}

export function detectPaymentMethod(text: string, hasVpa: boolean): PaymentMethod {
  const upper = text.toUpperCase();
  if (hasVpa || /\bUPI\b|@OK|@YBL|@IBL|@AXL|@PAYTM|BHARATPE|GOOGLE\s*PAY|GPAY|PHONEPE/.test(upper)) {
    return "UPI";
  }
  if (/\bIMPS\b/.test(upper)) return "IMPS";
  if (/\bNEFT\b|\bRTGS\b/.test(upper)) return "NEFT";
  if (/\bATM\b|CASH\s*WDL/.test(upper)) return "ATM";
  if (/\bPOS\b|\bECOM\b|DEBIT\s*CARD|CREDIT\s*CARD|\bCARD\b/.test(upper)) return "CARD";
  return "OTHER";
}

function toTitleCase(input: string): string {
  return input
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      if (["upi", "atm", "emi", "irctc", "pvr", "inox", "kfc", "hpcl", "bpcl", "iocl", "dmrc", "bbps"].includes(word)) {
        return word.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

export function cleanMerchantName(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let cleaned = raw
    .replace(/\s+/g, " ")
    .replace(/^(?:UPI[\s/-]+|TO\s+|FROM\s+|PAID\s+TO\s+|SENT\s+TO\s+|MR\.?\s+|MRS\.?\s+|MS\.?\s+|M\/S\.?\s+)/i, "")
    .replace(/\s+(?:PVT\.?\s*LTD\.?|PRIVATE\s+LIMITED|LIMITED|LTD\.?|INDIA\s+SYSTEMS?)$/i, "")
    .replace(/[-/|]+$/, "")
    .trim();

  // Remove IFSC codes or pure 12-digit refs accidentally captured
  if (/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(cleaned)) return null;
  if (/^\d{9,}$/.test(cleaned)) return null;
  if (/^(?:UPI|DR|CR|P2P|P2M|PAYMENT|TRANSFER|NA|NULL|PAY|PAYMENT FROM PH|PAYMENT FROM PHONE)$/i.test(cleaned)) {
    return null;
  }

  // If it's an uppercase bank string, title-case it nicely
  if (cleaned === cleaned.toUpperCase() && /[A-Z]{3,}/.test(cleaned)) {
    cleaned = toTitleCase(cleaned);
  }

  return cleaned.length >= 2 ? cleaned : null;
}

export function deriveMerchantFromVpa(vpa: string): string {
  const local = vpa.split("@")[0] ?? vpa;

  // Paytm / PhonePe / BharatPe opaque QR handles
  if (/^paytmqr[a-z0-9]+$/i.test(local)) return `Paytm QR (${local.slice(-6).toUpperCase()})`;
  if (/^q\d{6,}$/i.test(local)) return `PhonePe QR (${local.toUpperCase()})`;
  if (/^bharatpe\.?\d+$/i.test(local)) return `BharatPe Merchant (${local.slice(-6)})`;
  if (/^\d{10}$/.test(local)) return `UPI Mobile (${local.slice(0, 2)}******${local.slice(-2)})`;

  const cleaned = local
    .replace(/[._-]+/g, " ")
    .replace(/\bupi\b/gi, "")
    .replace(/\d{3,}$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length >= 2) {
    return toTitleCase(cleaned);
  }
  return vpa;
}

/**
 * Multi-stage narration parser for Indian bank CSV narrations, GPay descriptions, and SMS alerts.
 */
export function extractUpiEntities(
  rawText: string,
  hints?: {
    vpa?: string | null;
    merchantName?: string | null;
    upiRefId?: string | null;
    bankName?: string | null;
  }
): ExtractedEntities {
  const notes: string[] = [];
  const text = rawText.trim();

  let vpa = hints?.vpa ? hints.vpa.trim().toLowerCase() : extractVpa(text);
  if (vpa) notes.push("stage2:vpa_extracted");

  let upiRefId = hints?.upiRefId?.trim() || extractUpiRefId(text);
  if (upiRefId) notes.push("stage2:upi_ref_extracted");

  let merchantName: string | null = cleanMerchantName(hints?.merchantName);

  // Stage 2A: Structured Indian bank UPI narration patterns
  if (!merchantName) {
    // Pattern 1: HDFC -> UPI-MERCHANT NAME-VPA@HANDLE-IFSC-REF12-REMARK
    const hdfcDash = text.match(/^UPI-(.+)$/i);
    if (hdfcDash) {
      const parts = hdfcDash[1].split("-").map((p) => p.trim());
      const vpaIdx = parts.findIndex((p) => p.includes("@"));
      if (vpaIdx > 0) {
        const candidateMerchant = parts.slice(0, vpaIdx).join(" ");
        merchantName = cleanMerchantName(candidateMerchant);
        if (!vpa) vpa = extractVpa(parts[vpaIdx]);
        if (!upiRefId) {
          const refSeg = parts.find((p) => /^\d{12}$/.test(p));
          if (refSeg) upiRefId = refSeg;
        }
        notes.push("stage2:hdfc_upi_narration");
      } else if (parts.length >= 2) {
        merchantName = cleanMerchantName(parts[0]);
        notes.push("stage2:hdfc_upi_simple");
      }
    }
  }

  if (!merchantName) {
    // Pattern 2: SBI -> TO TRANSFER-UPI/DR/432011223344/ANITA SHARMA/SBIN/anita.cook@oksbi/Monthly--
    const sbiMatch = text.match(
      /UPI\/(?:DR|CR)\/(\d{12})\/([^/]+)\/([A-Z]{4})\/([^/]+)/i
    );
    if (sbiMatch) {
      if (!upiRefId) upiRefId = sbiMatch[1];
      merchantName = cleanMerchantName(sbiMatch[2]);
      if (!vpa) vpa = extractVpa(sbiMatch[4]);
      notes.push("stage2:sbi_upi_narration");
    }
  }

  if (!merchantName) {
    // Pattern 3: Axis / ICICI / Kotak slash-separated UPI narrations
    // e.g. UPI/P2M/432144556677/ZEPTO MARKETPLACE/zepto@icici/Pay
    // e.g. UPI/P2P/432488990011/suresh.milk@ybl/Milk
    // e.g. UPI/RAJU KIRANA/raju.kirana@ybl/431987654321/groceries
    // e.g. UPI/431823456789/Payment from Ph/zomato@hdfcbank/HDFC Bank
    if (/\bUPI\//i.test(text)) {
      const idx = text.search(/\bUPI\//i);
      const upiSlice = text
        .slice(idx + 4)
        .split(/(?:\.\s+|\s+Avl\b|\s+Available\s+Bal|\s+Bal(?:ance)?\s*[:.]|\s+Call\b|\s+Not\s+You|\s+If\s+not|[;\n])/i)[0];
      const segments = upiSlice
        .split("/")
        .map((s) => s.trim())
        .filter(Boolean);

      let vpaSegIdx = -1;
      segments.forEach((seg, segIdx) => {
        if (!upiRefId && /^\d{12}$/.test(seg)) {
          upiRefId = seg;
          return;
        }
        if (seg.includes("@")) {
          const foundVpa = extractVpa(seg);
          if (foundVpa) {
            if (!vpa) vpa = foundVpa;
            if (vpaSegIdx === -1) vpaSegIdx = segIdx;
          }
        }
      });

      // Only look at segments BEFORE the VPA (or all segments if no VPA in slash chain) for merchant name,
      // because segments after the VPA are typically payment remarks (e.g. "Pay", "Milk", "Rent") or bank names.
      const merchantSearchSegments =
        vpaSegIdx > 0 ? segments.slice(0, vpaSegIdx) : vpaSegIdx === 0 ? [] : segments;

      for (const seg of merchantSearchSegments) {
        if (/^(?:P2P|P2M|DR|CR|REV|UPI|PAY|INTENT|MOBILE|ONLINE|TRANSFER)$/i.test(seg)) continue;
        if (/^\d{10,16}$/.test(seg)) continue;
        if (seg.includes("@")) continue;
        if (/^[A-Z]{4}0?[A-Z0-9]{0,7}$/.test(seg) && seg.length <= 11 && /^(SBIN|HDFC|ICIC|UTIB|KKBK|YESB|BARB|CNRB|IDFB|INDB|FDRL)/.test(seg)) continue;
        if (/^(?:HDFC|ICICI|SBI|AXIS|KOTAK|YES|IDFC)\s*BANK$/i.test(seg)) continue;
        const cleaned = cleanMerchantName(seg);
        if (cleaned) {
          merchantName = cleaned;
          notes.push("stage2:slash_upi_narration");
          break;
        }
      }
    }
  }

  // Stage 2B: SMS & GPay prose patterns
  if (!merchantName) {
    const patterns = [
      /(?:Paid|Sent)\s+(?:₹|Rs\.?|INR)\s*[\d,]+(?:\.\d+)?\s+to\s+(.+?)(?:\s+using|\s+on\s|\s+via\s|\s+from\s|[.;\n]|$)/i,
      /Received\s+(?:₹|Rs\.?|INR)\s*[\d,]+(?:\.\d+)?\s+from\s+(.+?)(?:\s+using|\s+on\s|\s+via\s|[.;\n]|$)/i,
      /\btrf\s+to\s+(.+?)(?:\s+Refno|\s+Ref|\s+UPI|\s+on\s|[.;\n]|$)/i,
      /;\s*([A-Za-z0-9 &.'@_-]{2,60}?)\s+credited\b/i,
      /\bto\s+VPA\s+([^\s(),;]+)/i,
      /\bto\s+([A-Za-z0-9 &.'@_-]{2,60}?)(?:\s+on\s+\d|\s+Ref\b|\s+UPI\b|\s+via\b|\.\s|[;\n]|$)/i,
    ];

    for (const pat of patterns) {
      const m = text.match(pat);
      if (m?.[1]) {
        const candidate = m[1].trim().replace(/\.+$/, "");
        if (candidate.includes("@")) {
          if (!vpa) vpa = extractVpa(candidate);
          break;
        } else {
          const cleaned = cleanMerchantName(candidate);
          if (cleaned) {
            merchantName = cleaned;
            notes.push("stage2:prose_merchant_extracted");
            break;
          }
        }
      }
    }
  }

  // Stage 2C: Fallback derive readable name from VPA
  if (!merchantName && vpa) {
    merchantName = deriveMerchantFromVpa(vpa);
    notes.push("stage2:merchant_derived_from_vpa");
  }

  // Stage 2D: Non-UPI card/NEFT/IMPS description fallback
  if (!merchantName) {
    const generic = cleanMerchantName(
      text
        .replace(/^(?:POS|ECOM|NEFT|IMPS|RTGS|ACH|NACH|ATM)[\s/-]+/i, "")
        .split(/[/-]/)[0]
    );
    if (generic) {
      merchantName = generic;
      notes.push("stage2:generic_narration_name");
    }
  }

  const bankName = hints?.bankName || extractBankName(text);
  const accountLast4 = extractAccountLast4(text);
  const paymentMethod = detectPaymentMethod(text, Boolean(vpa));

  return {
    vpa,
    upiRefId,
    merchantName,
    bankName,
    paymentMethod,
    accountLast4,
    notes,
  };
}

export function computeDedupeHash(params: {
  upiRefId: string | null;
  transactionDate: string;
  direction: TransactionDirection;
  amountPaise: number;
  vpa: string | null;
  merchantName: string | null;
  rawText: string;
}): string {
  // Prefer cross-source deduplication by 12-digit NPCI UTR/RRN
  const key =
    params.upiRefId && /^\d{12}$/.test(params.upiRefId)
      ? `upi:${params.upiRefId}:${params.direction}:${params.amountPaise}`
      : `tx:${params.transactionDate}:${params.direction}:${params.amountPaise}:${(
          params.vpa ||
          params.merchantName ||
          params.rawText.slice(0, 80)
        )
          .trim()
          .toLowerCase()}`;

  return crypto.createHash("sha256").update(key).digest("hex");
}
