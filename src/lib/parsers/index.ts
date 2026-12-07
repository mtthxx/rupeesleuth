import type { ImportSourceType } from "@/db/schema";
import { parseBankStatementCsv } from "./csv-parser";
import { parseGpayTakeout } from "./gpay-parser";
import { parseBankSmsAlerts } from "./sms-parser";
import type { ParseResult } from "./types";

export * from "./types";
export * from "./entity-extractor";
export { parseBankStatementCsv } from "./csv-parser";
export { parseGpayTakeout, parseGpayTakeoutHtml, parseGpayTakeoutJson, parseGpayTakeoutCsv } from "./gpay-parser";
export { parseBankSmsAlerts, splitSmsBlock } from "./sms-parser";

export function detectSourceType(
  content: string,
  filename?: string
): Extract<ImportSourceType, "csv_bank_statement" | "gpay_takeout" | "bank_sms"> {
  const lowerFile = (filename ?? "").toLowerCase();
  const trimmed = content.trim();

  if (
    lowerFile.includes("takeout") ||
    lowerFile.includes("my activity") ||
    lowerFile.includes("gpay") ||
    lowerFile.includes("google pay") ||
    lowerFile.endsWith(".html") ||
    lowerFile.endsWith(".htm") ||
    lowerFile.endsWith(".json") ||
    trimmed.startsWith("{") ||
    trimmed.startsWith("[") ||
    /<html|outer-cell|Google Pay/i.test(trimmed.slice(0, 1500))
  ) {
    return "gpay_takeout";
  }

  if (lowerFile.endsWith(".csv")) {
    // Distinguish Google Pay Transactions.csv from bank statement CSV
    const firstLine = trimmed.split("\n")[0]?.toLowerCase() ?? "";
    if (firstLine.includes("transaction id") && firstLine.includes("payment method") && firstLine.includes("status")) {
      return "gpay_takeout";
    }
    return "csv_bank_statement";
  }

  // Heuristic: CSV usually has multiple commas per line and header terms
  const firstLines = trimmed.split("\n").slice(0, 10).join("\n").toLowerCase();
  if (
    (firstLines.includes("narration") ||
      firstLines.includes("withdrawal") ||
      firstLines.includes("particulars") ||
      firstLines.includes("transaction remarks") ||
      (firstLines.includes("debit") && firstLines.includes("credit"))) &&
    (firstLines.match(/,/g)?.length ?? 0) >= 6
  ) {
    return "csv_bank_statement";
  }

  return "bank_sms";
}

export function parseTransactionsInput(params: {
  content: string;
  sourceType?: "auto" | "csv_bank_statement" | "gpay_takeout" | "bank_sms";
  filename?: string;
}): ParseResult {
  const resolvedType =
    !params.sourceType || params.sourceType === "auto"
      ? detectSourceType(params.content, params.filename)
      : params.sourceType;

  switch (resolvedType) {
    case "csv_bank_statement":
      return parseBankStatementCsv(params.content, params.filename);
    case "gpay_takeout":
      return parseGpayTakeout(params.content, params.filename);
    case "bank_sms":
      return parseBankSmsAlerts(params.content);
  }
}
