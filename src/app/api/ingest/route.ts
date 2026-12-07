import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { parseTransactionsInput } from "@/lib/parsers";
import { ingestRawTransactions } from "@/lib/services/ingestion-service";

const jsonIngestSchema = z.object({
  content: z.string().min(1, "Input content is required"),
  sourceType: z
    .enum(["auto", "csv_bank_statement", "gpay_takeout", "bank_sms"])
    .optional()
    .default("auto"),
  filename: z.string().optional(),
  sourceName: z.string().optional(),
  dryRun: z.boolean().optional().default(false),
});

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let content = "";
    let sourceType: "auto" | "csv_bank_statement" | "gpay_takeout" | "bank_sms" = "auto";
    let filename: string | undefined;
    let sourceName: string | undefined;
    let dryRun = false;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      const textField = formData.get("content");
      const srcField = formData.get("sourceType");
      const nameField = formData.get("sourceName");
      const dryRunField = formData.get("dryRun");

      if (file instanceof File) {
        content = await file.text();
        filename = file.name;
      } else if (typeof textField === "string") {
        content = textField;
      }

      if (
        typeof srcField === "string" &&
        ["auto", "csv_bank_statement", "gpay_takeout", "bank_sms"].includes(srcField)
      ) {
        sourceType = srcField as typeof sourceType;
      }
      if (typeof nameField === "string" && nameField.trim()) {
        sourceName = nameField.trim();
      }
      dryRun = dryRunField === "true";

      if (!content.trim()) {
        return NextResponse.json(
          { error: "Please upload a non-empty file or paste transaction text." },
          { status: 400 }
        );
      }
    } else {
      const body = await req.json();
      const parsed = jsonIngestSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid payload" },
          { status: 400 }
        );
      }
      content = parsed.data.content;
      sourceType = parsed.data.sourceType;
      filename = parsed.data.filename;
      sourceName = parsed.data.sourceName;
      dryRun = parsed.data.dryRun;
    }

    if (dryRun) {
      const preview = parseTransactionsInput({ content, sourceType, filename });
      return NextResponse.json({
        dryRun: true,
        ...preview,
      });
    }

    const db = getDb();
    const result = await ingestRawTransactions(db, {
      content,
      sourceType,
      filename,
      sourceName,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("[POST /api/ingest]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to ingest transactions" },
      { status: 500 }
    );
  }
}
