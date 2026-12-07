import crypto from "crypto";
import type { AppDatabase } from "@/db";
import { vpaMappings } from "@/db/schema";
import { ingestRawTransactions } from "@/lib/services/ingestion-service";
import {
  SAMPLE_BANK_SMS_ALERTS,
  SAMPLE_GPAY_TAKEOUT_JSON,
  SAMPLE_HDFC_CSV,
} from "@/lib/sample-inputs";

export async function seedDatabase(db: AppDatabase): Promise<{
  seededMappings: number;
  totalImported: number;
  stageBreakdown: {
    regex_rule: number;
    vpa_mapping: number;
    llm_inferred: number;
    uncategorized: number;
  };
}> {
  const now = Date.now();

  // Pre-seed two user-trained VPA mappings so Stage 2 (vpa_mappings) is showcased immediately
  const initialMappings = [
    {
      id: crypto.randomUUID(),
      vpa: "laxmi.kirana@ybl",
      displayName: "Laxmi Super Kirana",
      category: "Groceries & Essentials",
      subCategory: "Local Kirana",
      source: "user_created" as const,
      confidence: 1.0,
      notes: "Neighborhood grocery store near metro gate",
      correctionCount: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: crypto.randomUUID(),
      vpa: "sharma.laundry@okaxis",
      displayName: "Sharma Dry Cleaners & Press",
      category: "Bills & Utilities",
      subCategory: "Laundry & Ironing",
      source: "user_created" as const,
      confidence: 1.0,
      notes: "Weekly clothes ironing and dry cleaning",
      correctionCount: 1,
      createdAt: now,
      updatedAt: now,
    },
  ];

  let seededMappings = 0;
  for (const m of initialMappings) {
    const res = db
      .insert(vpaMappings)
      .values(m)
      .onConflictDoNothing({ target: vpaMappings.vpa })
      .run();
    if (res.changes > 0) seededMappings++;
  }

  // Run all three real ingestion sources through the full parser + Expense Detective pipeline
  const hdfcRes = await ingestRawTransactions(db, {
    content: SAMPLE_HDFC_CSV,
    sourceType: "csv_bank_statement",
    filename: "HDFC_Statement_Nov_Dec_2026.csv",
    sourceName: "HDFC Statement (Nov–Dec 2026)",
  });

  const gpayRes = await ingestRawTransactions(db, {
    content: SAMPLE_GPAY_TAKEOUT_JSON,
    sourceType: "gpay_takeout",
    filename: "GooglePay_Takeout_Activity.json",
    sourceName: "Google Pay Takeout (Activity JSON)",
  });

  const smsRes = await ingestRawTransactions(db, {
    content: SAMPLE_BANK_SMS_ALERTS,
    sourceType: "bank_sms",
    sourceName: "Bank Debit SMS Alerts (7 messages)",
  });

  // Additional realistic Oct–Dec 2026 transactions enriching:
  // - 28–31 day repeating monthly subscriptions & bills (Oct -> Nov -> Dec)
  // - Micro-spend Chai/Snack surge & Saturday ₹3,200 Shopping spike for Anomaly & Leak Alerts
  // - Low-confidence personal UPI transfers for the Review Queue & Split/Exclude workflows
  const supplementalGpayJson = JSON.stringify([
    // October counterparts creating genuine 28-31 day recurring billing cycles
    {
      title: "Paid ₹10,000.00 to Zerodha Broking using Bank Account XXXXXXXX4821",
      time: "2026-10-05T10:00:00+05:30",
      vpa: "zerodha@hdfcbank",
      upiRefId: "427991000001",
      status: "Completed",
    },
    {
      title: "Paid ₹1,790.00 to BESCOM Electricity using Bank Account XXXXXXXX4821",
      time: "2026-10-08T11:30:00+05:30",
      vpa: "bescom@okicici",
      upiRefId: "428291000002",
      status: "Completed",
    },
    {
      title: "Paid ₹649.00 to Netflix Entertainment using Bank Account XXXXXXXX4821",
      time: "2026-10-10T09:15:00+05:30",
      vpa: "netflix@hdfcbank",
      upiRefId: "428491000003",
      status: "Completed",
    },
    {
      title: "Paid ₹999.00 to Airtel Fiber using Bank Account XXXXXXXX4821",
      time: "2026-10-12T14:20:00+05:30",
      vpa: "airtel@ybl",
      upiRefId: "428691000004",
      status: "Completed",
    },
    {
      title: "Paid ₹149.00 to YouTube Premium using Bank Account XXXXXXXX4821",
      time: "2026-10-16T08:30:00+05:30",
      vpa: "youtube@axisbank",
      upiRefId: "429091000005",
      status: "Completed",
    },
    {
      title: "Paid ₹149.00 to YouTube Premium using Bank Account XXXXXXXX4821",
      time: "2026-11-16T08:35:00+05:30",
      vpa: "youtube@axisbank",
      upiRefId: "432191000006",
      status: "Completed",
    },
    {
      title: "Paid ₹119.00 to Spotify India using Bank Account XXXXXXXX4821",
      time: "2026-11-03T11:10:00+05:30",
      vpa: "spotify@axisbank",
      upiRefId: "430791000001",
      status: "Completed",
    },
    {
      title: "Paid ₹780.00 to Zomato using Bank Account XXXXXXXX4821",
      time: "2026-11-14T21:15:00+05:30",
      vpa: "zomato@hdfcbank",
      upiRefId: "431891000002",
      status: "Completed",
    },
    {
      title: "Paid ₹640.00 to BookMyShow using Bank Account XXXXXXXX4821",
      time: "2026-11-21T19:45:00+05:30",
      vpa: "bookmyshow@icici",
      upiRefId: "432591000003",
      status: "Completed",
    },
    {
      title: "Paid ₹850.00 to Priya Nair using Bank Account XXXXXXXX4821",
      time: "2026-12-02T15:40:00+05:30",
      vpa: "priya.nair@okicici",
      upiRefId: "433691000004",
      status: "Completed",
    },
    {
      title: "Paid ₹620.00 to Rohit Sharma using Bank Account XXXXXXXX4821",
      time: "2026-12-03T18:55:00+05:30",
      vpa: "rohit.sharma91@ybl",
      upiRefId: "433791000005",
      status: "Completed",
    },
    {
      title: "Paid ₹410.00 to Kiran T using Bank Account XXXXXXXX4821",
      time: "2026-12-04T15:20:00+05:30",
      vpa: "kiran.t@okaxis",
      upiRefId: "433891000006",
      status: "Completed",
    },
    {
      title: "Paid ₹220.00 to Chaayos Cafe using Bank Account XXXXXXXX4821",
      time: "2026-12-04T17:15:00+05:30",
      vpa: "chaayos@hdfcbank",
      upiRefId: "433891000010",
      status: "Completed",
    },
    {
      title: "Paid ₹3,200.00 to Amazon Pay India using Bank Account XXXXXXXX4821",
      time: "2026-12-05T16:45:00+05:30",
      vpa: "amazonpay@apl",
      upiRefId: "433991000011",
      status: "Completed",
    },
    {
      title: "Paid ₹590.00 to Zomato using Bank Account XXXXXXXX4821",
      time: "2026-12-05T21:05:00+05:30",
      vpa: "zomato@hdfcbank",
      upiRefId: "433991000007",
      status: "Completed",
    },
    {
      title: "Paid ₹465.00 to Blinkit using Bank Account XXXXXXXX4821",
      time: "2026-12-06T11:35:00+05:30",
      vpa: "blinkit@icici",
      upiRefId: "434091000008",
      status: "Completed",
    },
    {
      title: "Paid ₹185.00 to Blue Tokai Coffee using Bank Account XXXXXXXX4821",
      time: "2026-12-06T16:25:00+05:30",
      vpa: "bluetokai@okaxis",
      upiRefId: "434091000012",
      status: "Completed",
    },
    {
      title: "Paid ₹920.00 to Swiggy using Bank Account XXXXXXXX4821",
      time: "2026-12-06T20:40:00+05:30",
      vpa: "swiggyupi@axisbank",
      upiRefId: "434091000009",
      status: "Completed",
    },
  ]);

  const extraRes = await ingestRawTransactions(db, {
    content: supplementalGpayJson,
    sourceType: "gpay_takeout",
    filename: "GooglePay_Recent_Dec2026.json",
    sourceName: "Google Pay Takeout (Recent Activity)",
  });

  return {
    seededMappings,
    totalImported:
      hdfcRes.importedTransactions.length +
      gpayRes.importedTransactions.length +
      smsRes.importedTransactions.length +
      extraRes.importedTransactions.length,
    stageBreakdown: {
      regex_rule:
        hdfcRes.stageBreakdown.regex_rule +
        gpayRes.stageBreakdown.regex_rule +
        smsRes.stageBreakdown.regex_rule +
        extraRes.stageBreakdown.regex_rule,
      vpa_mapping:
        hdfcRes.stageBreakdown.vpa_mapping +
        gpayRes.stageBreakdown.vpa_mapping +
        smsRes.stageBreakdown.vpa_mapping +
        extraRes.stageBreakdown.vpa_mapping,
      llm_inferred:
        hdfcRes.stageBreakdown.llm_inferred +
        gpayRes.stageBreakdown.llm_inferred +
        smsRes.stageBreakdown.llm_inferred +
        extraRes.stageBreakdown.llm_inferred,
      uncategorized:
        hdfcRes.stageBreakdown.uncategorized +
        gpayRes.stageBreakdown.uncategorized +
        smsRes.stageBreakdown.uncategorized +
        extraRes.stageBreakdown.uncategorized,
    },
  };
}
