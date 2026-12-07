import { describe, it, expect } from "vitest";
import {
  computeDedupeHash,
  extractUpiRefId,
  extractVpa,
  parseAmountToPaise,
  parseBankSmsAlerts,
  parseBankStatementCsv,
  parseGpayTakeout,
  parseIndianDateTime,
  parseTransactionsInput,
} from "@/lib/parsers";
import {
  SAMPLE_BANK_SMS_ALERTS,
  SAMPLE_GPAY_TAKEOUT_HTML,
  SAMPLE_GPAY_TAKEOUT_JSON,
  SAMPLE_HDFC_CSV,
} from "@/lib/sample-inputs";

describe("Stage 2 Entity Extractors (VPA, UPI Ref, Indian Dates & Amounts)", () => {
  it("extracts valid Indian UPI VPAs and ignores email addresses", () => {
    expect(extractVpa("Paid to ramesh.chai@okaxis on 15/11/26")).toBe(
      "ramesh.chai@okaxis"
    );
    expect(extractVpa("Sent to q84920173@ybl.")).toBe("q84920173@ybl");
    expect(extractVpa("UPI-SWIGGY-SWIGGYUPI@AXISBANK-UTIB0000100-431298765432")).toBe(
      "swiggyupi@axisbank"
    );
    expect(extractVpa("Contact support@hdfcbank.com for help")).toBeNull();
    expect(extractVpa("Email john.doe@gmail.com or care@icicibank.co.in")).toBeNull();
  });

  it("extracts 12-digit UPI Ref IDs and ignores 1800 toll-free helpline numbers", () => {
    expect(
      extractUpiRefId(
        "Sent Rs.30.00 From HDFC Bank A/C *4821 To ramesh@okaxis Ref 431912345678 Not You? Call 18002586161"
      )
    ).toBe("431912345678");
    expect(
      extractUpiRefId(
        "ICICI Bank Acct XX9012 debited for Rs 1,499.00; AMAZON PAY credited. UPI:432211009988. Call 18002662"
      )
    ).toBe("432211009988");
    expect(extractUpiRefId("Call 180012345678 for customer care")).toBeNull();
  });

  it("parses Indian date formats and converts UTC timestamps to IST", () => {
    const d1 = parseIndianDateTime("15/11/26", "09:04:12");
    expect(d1?.transactionDate).toBe("2026-11-15");
    expect(d1?.transactionTimestamp).toBe("2026-11-15T09:04:12+05:30");
    expect(d1?.timeOfDayMinutes).toBe(544);
    expect(d1?.dayOfWeek).toBe(0); // Sunday

    const d2 = parseIndianDateTime("19Nov26");
    expect(d2?.transactionDate).toBe("2026-11-19");

    // 2026-11-15T03:34:00Z = 09:04:00 IST (+05:30)
    const dUtc = parseIndianDateTime("2026-11-15T03:34:00.000Z");
    expect(dUtc?.transactionDate).toBe("2026-11-15");
    expect(dUtc?.transactionTimestamp).toBe("2026-11-15T09:04:00+05:30");
    expect(dUtc?.timeOfDayMinutes).toBe(544);

    const gpayHtmlDt = parseIndianDateTime("Dec 4, 2026, 9:05:14 AM GMT+05:30");
    expect(gpayHtmlDt?.transactionDate).toBe("2026-12-04");
    expect(gpayHtmlDt?.transactionTimestamp).toBe("2026-12-04T09:05:14+05:30");
  });

  it("parses Indian Rupee amounts into exact integer paise", () => {
    expect(parseAmountToPaise("₹1,25,000.50")?.amountPaise).toBe(12500050);
    expect(parseAmountToPaise("Rs. 30.00")?.amountPaise).toBe(3000);
    expect(parseAmountToPaise("INR 1,499")?.amountPaise).toBe(149900);
    expect(parseAmountToPaise("-250.75")).toEqual({
      amountPaise: 25075,
      isNegative: true,
    });
    expect(parseAmountToPaise("-")).toBeNull();
  });
});

describe("Multi-Bank CSV Statement Parser", () => {
  it("parses HDFC CSV statement skipping metadata preamble and extracting UPI fields", () => {
    const res = parseBankStatementCsv(SAMPLE_HDFC_CSV, "HDFC_Nov2026.csv");
    expect(res.detectedFormat).toBe("HDFC Bank CSV");
    expect(res.bankName).toBe("HDFC Bank");
    expect(res.errors).toHaveLength(0);
    expect(res.transactions.length).toBe(15);

    const salary = res.transactions[0];
    expect(salary.direction).toBe("credit");
    expect(salary.amountPaise).toBe(9500000);
    expect(salary.transactionDate).toBe("2026-11-01");

    const rent = res.transactions[1];
    expect(rent.direction).toBe("debit");
    expect(rent.amountPaise).toBe(2200000);
    expect(rent.vpa).toBe("rajesh.verma62@okhdfcbank");
    expect(rent.merchantName).toBe("Rajesh Verma");
    expect(rent.upiRefId).toBe("430510293847");

    const blinkit = res.transactions.find((t) => t.vpa === "blinkit@icici");
    expect(blinkit?.amountPaise).toBe(74250);
    expect(blinkit?.upiRefId).toBe("432299001122");
  });

  it("parses ICICI, SBI, Axis, and Kotak CSV narration formats accurately", () => {
    const iciciCsv = `S No.,Value Date,Transaction Date,Cheque Number,Transaction Remarks,Withdrawal Amount (INR ),Deposit Amount (INR ),Balance (INR )
1,18/11/2026,18/11/2026,-,UPI/431823456789/Payment from Ph/zomato@hdfcbank/HDFC Bank,520.00,0.00,45000.00`;

    const icici = parseBankStatementCsv(iciciCsv, "ICICI.csv");
    expect(icici.detectedFormat).toBe("ICICI Bank CSV");
    expect(icici.transactions).toHaveLength(1);
    expect(icici.transactions[0].vpa).toBe("zomato@hdfcbank");
    expect(icici.transactions[0].upiRefId).toBe("431823456789");
    expect(icici.transactions[0].amountPaise).toBe(52000);

    const sbiCsv = `Txn Date,Value Date,Description,Ref No./Cheque No.,Debit,Credit,Balance
19-Nov-2026,19-Nov-2026,TO TRANSFER-UPI/DR/432011223344/ANITA SHARMA/SBIN/anita.cook@oksbi/Monthly--,,3500.00,,21000.00`;

    const sbi = parseBankStatementCsv(sbiCsv, "SBI.csv");
    expect(sbi.detectedFormat).toBe("SBI Bank CSV");
    expect(sbi.transactions[0].vpa).toBe("anita.cook@oksbi");
    expect(sbi.transactions[0].merchantName).toBe("Anita Sharma");
    expect(sbi.transactions[0].upiRefId).toBe("432011223344");
    expect(sbi.transactions[0].amountPaise).toBe(350000);

    const axisCsv = `Tran Date,CHQNO,PARTICULARS,DR,CR,BAL,SOL
20-11-2026,,UPI/P2M/432144556677/ZEPTO MARKETPLACE/zepto@icici/Pay,415.00,,18000.00,0012`;

    const axis = parseBankStatementCsv(axisCsv, "Axis.csv");
    expect(axis.detectedFormat).toBe("Axis Bank CSV");
    expect(axis.transactions[0].vpa).toBe("zepto@icici");
    expect(axis.transactions[0].merchantName).toBe("Zepto Marketplace");
    expect(axis.transactions[0].upiRefId).toBe("432144556677");
  });
});

describe("Google Pay Takeout Parser (HTML, JSON, CSV)", () => {
  it("parses Google Pay Takeout HTML and skips failed payments", () => {
    const htmlWithFailed = SAMPLE_GPAY_TAKEOUT_HTML.replace(
      "</body>",
      `<div class="outer-cell">
        <div class="content-cell">Paid ₹999.00 to Failed Merchant using Bank Account XXXXXXXX4821<br>Dec 5, 2026, 9:00:00 PM GMT+05:30</div>
        <div class="content-cell mdl-typography--caption"><b>Details:</b><br>Failed<br>UPI Transaction ID: 433910000101</div>
      </div></body>`
    );

    const res = parseGpayTakeout(htmlWithFailed, "My Activity.html");
    expect(res.detectedFormat).toBe("Google Pay Takeout HTML");
    expect(res.transactions).toHaveLength(2);
    expect(res.skippedRows).toHaveLength(1);

    expect(res.transactions[0].amountPaise).toBe(3000);
    expect(res.transactions[0].vpa).toBe("ramesh.k98@okaxis");
    expect(res.transactions[0].upiRefId).toBe("433810000099");
    expect(res.transactions[0].timeOfDayMinutes).toBe(9 * 60 + 5);
    expect(res.transactions[0].accountLast4).toBe("4821");
  });

  it("parses Google Pay Takeout JSON preserving timestamps and VPAs", () => {
    const res = parseGpayTakeout(SAMPLE_GPAY_TAKEOUT_JSON, "MyActivity.json");
    expect(res.detectedFormat).toBe("Google Pay Takeout JSON");
    expect(res.transactions.length).toBeGreaterThanOrEqual(25);
    expect(res.errors).toHaveLength(0);

    const ramesh = res.transactions.filter((t) => t.vpa === "ramesh.k98@okaxis");
    expect(ramesh).toHaveLength(8);
    expect(ramesh[0].amountPaise).toBe(3000);
    expect(ramesh[0].transactionTimestamp).toBe("2026-11-24T09:04:00+05:30");
  });

  it("parses Google Pay Takeout CSV and skips cancelled items", () => {
    const gpayCsv = `Time,Transaction ID,Description,Product,Payment method,Status,Amount
"Nov 21, 2026, 8:15:00 PM GMT+05:30",432500998877,"Paid ₹540.00 to Zomato",Google Pay,HDFC Bank ****4821,Complete,₹540.00
"Nov 21, 2026, 8:16:00 PM GMT+05:30",432500998878,"Paid ₹540.00 to Zomato",Google Pay,HDFC Bank ****4821,Cancelled,₹540.00`;

    const res = parseTransactionsInput({
      content: gpayCsv,
      sourceType: "auto",
      filename: "Transactions.csv",
    });
    expect(res.sourceType).toBe("gpay_takeout");
    expect(res.transactions).toHaveLength(1);
    expect(res.skippedRows).toHaveLength(1);
    expect(res.transactions[0].amountPaise).toBe(54000);
    expect(res.transactions[0].upiRefId).toBe("432500998877");
  });
});

describe("Raw Indian Bank Debit SMS Parser", () => {
  it("parses bulk multi-bank SMS alerts cleanly without leaking balance or helpline numbers", () => {
    const extraSms = `${SAMPLE_BANK_SMS_ALERTS}

ICICI Bank Acct XX9012 debited for Rs 1,499.00 on 18-Nov-26; AMAZON PAY INDIA credited. UPI:432211009988. Call 18002662 for dispute.

Your OTP for HDFC Bank transaction of Rs.500 is 839201. Do not share with anyone.

Sent Rs.12000.00 from Kotak Bank AC X7712 to rajesh.landlord@okhdfcbank on 01-11-26 at 10:05 AM. UPI Ref 430512349876.`;

    const res = parseBankSmsAlerts(extraSms);
    expect(res.errors).toHaveLength(0);
    expect(res.skippedRows).toHaveLength(1); // OTP skipped
    expect(res.transactions).toHaveLength(9);

    // Axis SMS: must extract Rs.1250 (NOT Avl Bal 68,420.50) and clean merchant/VPA
    const axisTx = res.transactions.find((t) => t.upiRefId === "433880000006");
    expect(axisTx).toBeDefined();
    expect(axisTx?.amountPaise).toBe(125000);
    expect(axisTx?.vpa).toBe("arjun.kapoor@okaxis");
    expect(axisTx?.merchantName).toBe("Arjun Kapoor");
    expect(axisTx?.bankName).toBe("Axis Bank");
    expect(axisTx?.timeOfDayMinutes).toBe(22 * 60 + 15);

    // ICICI SMS: says "AMAZON PAY INDIA credited" inside a debit alert — must still be DEBIT!
    const iciciTx = res.transactions.find((t) => t.upiRefId === "432211009988");
    expect(iciciTx?.direction).toBe("debit");
    expect(iciciTx?.amountPaise).toBe(149900);
    expect(iciciTx?.merchantName).toBe("Amazon Pay India");
    expect(iciciTx?.accountLast4).toBe("9012");

    // SBI SMS: compact date "02Dec26" and "trf to UBER INDIA SYSTEMS"
    const sbiTx = res.transactions.find((t) => t.upiRefId === "433680000005");
    expect(sbiTx?.transactionDate).toBe("2026-12-02");
    expect(sbiTx?.amountPaise).toBe(24500);
    expect(sbiTx?.merchantName).toBe("Uber");
    expect(sbiTx?.bankName).toBe("SBI");

    // Kotak SMS: 12-hour "at 10:05 AM"
    const kotakTx = res.transactions.find((t) => t.upiRefId === "430512349876");
    expect(kotakTx?.amountPaise).toBe(1200000);
    expect(kotakTx?.vpa).toBe("rajesh.landlord@okhdfcbank");
    expect(kotakTx?.timeOfDayMinutes).toBe(10 * 60 + 5);
  });

  it("generates identical dedupeHash across CSV and SMS when 12-digit UPI Ref matches", () => {
    const csvHash = computeDedupeHash({
      upiRefId: "431988990011",
      transactionDate: "2026-11-15",
      direction: "debit",
      amountPaise: 48500,
      vpa: "zomato@hdfcbank",
      merchantName: "Zomato",
      rawText: "HDFC CSV row",
    });

    const smsHash = computeDedupeHash({
      upiRefId: "431988990011",
      transactionDate: "2026-11-15",
      direction: "debit",
      amountPaise: 48500,
      vpa: null,
      merchantName: "ZOMATO ORDER",
      rawText: "Different SMS prose",
    });

    expect(csvHash).toBe(smsHash);
  });
});
