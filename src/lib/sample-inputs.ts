export const SAMPLE_HDFC_CSV = `Account Statement - HDFC Bank Ltd
Account Number: XXXXXXXX4821
Period: 01/11/2026 to 06/12/2026

Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance
01/11/26,NEFT CR-ACME TECH INDIA PVT LTD-SALARY NOV2026,0000430500011122,01/11/26,,95000.00,142350.00
01/11/26,UPI-RAJESH VERMA-RAJESH.VERMA62@OKHDFCBANK-HDFC0000240-430510293847-MONTHLY,0000430510293847,01/11/26,22000.00,,120350.00
02/11/26,UPI-SUNITA DEVI-SUNITA.DEVI74@YBL-SBIN0001234-430619283746-PAYMENT,0000430619283746,02/11/26,3500.00,,116850.00
05/11/26,UPI-ZERODHA BROKING-ZERODHA@HDFCBANK-HDFC0000060-430911223344-SIP,0000430911223344,05/11/26,10000.00,,106850.00
08/11/26,UPI-BESCOM ELECTRICITY-BESCOM@OKICICI-ICIC0000002-431255667788-BILLPAY,0000431255667788,08/11/26,1840.00,,105010.00
10/11/26,UPI-NETFLIX ENTERTAINMENT-NETFLIX@HDFCBANK-HDFC0000060-431466778899-SUBSCRIPTION,0000431466778899,10/11/26,649.00,,104361.00
12/11/26,UPI-AIRTEL FIBER-AIRTEL@YBL-AIRP0000001-431677889900-BROADBAND,0000431677889900,12/11/26,999.00,,103362.00
15/11/26,UPI-ZOMATO-ZOMATO@HDFCBANK-HDFC0000240-431988990011-ORDER,0000431988990011,15/11/26,485.00,,102877.00
18/11/26,UPI-BLINKIT-BLINKIT@ICICI-ICIC0000104-432299001122-GROCERY,0000432299001122,18/11/26,742.50,,102134.50
22/11/26,UPI-IRCTC RAIL-IRCTC@SBI-SBIN0000691-432611229988-TICKET,0000432611229988,22/11/26,1465.00,,100669.50
25/11/26,UPI-APOLLO PHARMACY-APOLLOPHARMACY@OKAXIS-UTIB0000100-432933445566-MEDS,0000432933445566,25/11/26,560.00,,100109.50
28/11/26,UPI-AMAZON PAY INDIA-AMAZONPAY@APL-UTIB0000100-433244556677-ORDER,0000433244556677,28/11/26,2399.00,,97710.50
01/12/26,UPI-RAJESH VERMA-RAJESH.VERMA62@OKHDFCBANK-HDFC0000240-433510293847-MONTHLY,0000433510293847,01/12/26,22000.00,,75710.50
02/12/26,UPI-SUNITA DEVI-SUNITA.DEVI74@YBL-SBIN0001234-433619283746-PAYMENT,0000433619283746,02/12/26,3500.00,,72210.50
03/12/26,UPI-SPOTIFY INDIA-SPOTIFY@AXISBANK-UTIB0000100-433755661122-PREMIUM,0000433755661122,03/12/26,119.00,,72091.50
`;

export const SAMPLE_GPAY_TAKEOUT_JSON = JSON.stringify(
  [
    // Daily 9 AM ₹30 tea pattern (unknown personal VPA -> Stage 3 Expense Detective!)
    {
      title: "Paid ₹30.00 to Ramesh Kumar using Bank Account XXXXXXXX4821",
      time: "2026-11-24T09:04:00+05:30",
      vpa: "ramesh.k98@okaxis",
      upiRefId: "432810000001",
      status: "Completed",
    },
    {
      title: "Paid ₹30.00 to Ramesh Kumar using Bank Account XXXXXXXX4821",
      time: "2026-11-25T09:08:00+05:30",
      vpa: "ramesh.k98@okaxis",
      upiRefId: "432910000002",
      status: "Completed",
    },
    {
      title: "Paid ₹30.00 to Ramesh Kumar using Bank Account XXXXXXXX4821",
      time: "2026-11-26T09:02:00+05:30",
      vpa: "ramesh.k98@okaxis",
      upiRefId: "433010000003",
      status: "Completed",
    },
    {
      title: "Paid ₹30.00 to Ramesh Kumar using Bank Account XXXXXXXX4821",
      time: "2026-11-27T09:11:00+05:30",
      vpa: "ramesh.k98@okaxis",
      upiRefId: "433110000004",
      status: "Completed",
    },
    {
      title: "Paid ₹30.00 to Ramesh Kumar using Bank Account XXXXXXXX4821",
      time: "2026-11-28T09:05:00+05:30",
      vpa: "ramesh.k98@okaxis",
      upiRefId: "433210000005",
      status: "Completed",
    },
    {
      title: "Paid ₹30.00 to Ramesh Kumar using Bank Account XXXXXXXX4821",
      time: "2026-12-01T09:06:00+05:30",
      vpa: "ramesh.k98@okaxis",
      upiRefId: "433510000006",
      status: "Completed",
    },
    {
      title: "Paid ₹30.00 to Ramesh Kumar using Bank Account XXXXXXXX4821",
      time: "2026-12-02T09:03:00+05:30",
      vpa: "ramesh.k98@okaxis",
      upiRefId: "433610000007",
      status: "Completed",
    },
    {
      title: "Paid ₹30.00 to Ramesh Kumar using Bank Account XXXXXXXX4821",
      time: "2026-12-03T09:09:00+05:30",
      vpa: "ramesh.k98@okaxis",
      upiRefId: "433710000008",
      status: "Completed",
    },

    // Early morning 6:45 AM ₹64 daily milk pattern (personal VPA -> Stage 3!)
    {
      title: "Paid ₹64.00 to Mahesh Patel using Bank Account XXXXXXXX4821",
      time: "2026-11-28T06:45:00+05:30",
      vpa: "mahesh.p@ybl",
      upiRefId: "433220000001",
      status: "Completed",
    },
    {
      title: "Paid ₹64.00 to Mahesh Patel using Bank Account XXXXXXXX4821",
      time: "2026-11-29T06:50:00+05:30",
      vpa: "mahesh.p@ybl",
      upiRefId: "433320000002",
      status: "Completed",
    },
    {
      title: "Paid ₹64.00 to Mahesh Patel using Bank Account XXXXXXXX4821",
      time: "2026-11-30T06:42:00+05:30",
      vpa: "mahesh.p@ybl",
      upiRefId: "433420000003",
      status: "Completed",
    },
    {
      title: "Paid ₹64.00 to Mahesh Patel using Bank Account XXXXXXXX4821",
      time: "2026-12-01T06:48:00+05:30",
      vpa: "mahesh.p@ybl",
      upiRefId: "433520000004",
      status: "Completed",
    },
    {
      title: "Paid ₹64.00 to Mahesh Patel using Bank Account XXXXXXXX4821",
      time: "2026-12-02T06:44:00+05:30",
      vpa: "mahesh.p@ybl",
      upiRefId: "433620000005",
      status: "Completed",
    },

    // Weekday 1:15 PM office lunch / tiffin pattern (personal VPA -> Stage 3!)
    {
      title: "Paid ₹140.00 to Devi Prasad using Bank Account XXXXXXXX4821",
      time: "2026-11-25T13:12:00+05:30",
      vpa: "devi.prasad@oksbi",
      upiRefId: "432930000001",
      status: "Completed",
    },
    {
      title: "Paid ₹140.00 to Devi Prasad using Bank Account XXXXXXXX4821",
      time: "2026-11-26T13:18:00+05:30",
      vpa: "devi.prasad@oksbi",
      upiRefId: "433030000002",
      status: "Completed",
    },
    {
      title: "Paid ₹140.00 to Devi Prasad using Bank Account XXXXXXXX4821",
      time: "2026-11-27T13:05:00+05:30",
      vpa: "devi.prasad@oksbi",
      upiRefId: "433130000003",
      status: "Completed",
    },
    {
      title: "Paid ₹150.00 to Devi Prasad using Bank Account XXXXXXXX4821",
      time: "2026-12-01T13:22:00+05:30",
      vpa: "devi.prasad@oksbi",
      upiRefId: "433530000004",
      status: "Completed",
    },

    // Opaque PhonePe QR evening snacks (great for demonstrating user correction + backfill!)
    {
      title: "Paid ₹45.00 to Q84920173 using Bank Account XXXXXXXX4821",
      time: "2026-11-26T17:35:00+05:30",
      vpa: "q84920173@ybl",
      upiRefId: "433040000001",
      status: "Completed",
    },
    {
      title: "Paid ₹45.00 to Q84920173 using Bank Account XXXXXXXX4821",
      time: "2026-11-28T17:40:00+05:30",
      vpa: "q84920173@ybl",
      upiRefId: "433240000002",
      status: "Completed",
    },
    {
      title: "Paid ₹50.00 to Q84920173 using Bank Account XXXXXXXX4821",
      time: "2026-12-02T17:28:00+05:30",
      vpa: "q84920173@ybl",
      upiRefId: "433640000003",
      status: "Completed",
    },

    // Weekend morning local vegetable/kirana vendor (Stage 3)
    {
      title: "Paid ₹340.00 to Mohan Lal using Bank Account XXXXXXXX4821",
      time: "2026-11-15T09:45:00+05:30",
      vpa: "mohan.lal55@okicici",
      upiRefId: "431950000001",
      status: "Completed",
    },
    {
      title: "Paid ₹310.00 to Mohan Lal using Bank Account XXXXXXXX4821",
      time: "2026-11-22T10:10:00+05:30",
      vpa: "mohan.lal55@okicici",
      upiRefId: "432650000002",
      status: "Completed",
    },
    {
      title: "Paid ₹380.00 to Mohan Lal using Bank Account XXXXXXXX4821",
      time: "2026-11-29T09:50:00+05:30",
      vpa: "mohan.lal55@okicici",
      upiRefId: "433350000003",
      status: "Completed",
    },

    // Pre-mapped VPAs (Stage 2 vpa_mappings hits)
    {
      title: "Paid ₹420.00 to Laxmi Store using Bank Account XXXXXXXX4821",
      time: "2026-11-20T19:15:00+05:30",
      vpa: "laxmi.kirana@ybl",
      upiRefId: "432460000001",
      status: "Completed",
    },
    {
      title: "Paid ₹285.00 to Laxmi Store using Bank Account XXXXXXXX4821",
      time: "2026-11-30T20:05:00+05:30",
      vpa: "laxmi.kirana@ybl",
      upiRefId: "433460000002",
      status: "Completed",
    },
    {
      title: "Paid ₹180.00 to Sharma Services using Bank Account XXXXXXXX4821",
      time: "2026-11-23T11:20:00+05:30",
      vpa: "sharma.laundry@okaxis",
      upiRefId: "432760000003",
      status: "Completed",
    },

    // Known merchants via GPay (Stage 1)
    {
      title: "Paid ₹329.00 to Swiggy using Bank Account XXXXXXXX4821",
      time: "2026-12-01T21:14:00+05:30",
      vpa: "swiggyupi@axisbank",
      upiRefId: "433570000001",
      status: "Completed",
    },
    {
      title: "Paid ₹518.00 to Zepto using Bank Account XXXXXXXX4821",
      time: "2026-12-03T19:40:00+05:30",
      vpa: "zepto@axisbank",
      upiRefId: "433770000002",
      status: "Completed",
    },
    {
      title: "Paid ₹60.00 to Delhi Metro Rail using Bank Account XXXXXXXX4821",
      time: "2026-12-02T09:15:00+05:30",
      vpa: "dmrc@sbi",
      upiRefId: "433670000003",
      status: "Completed",
    },
  ],
  null,
  2
);

export const SAMPLE_BANK_SMS_ALERTS = `Rs.95.00 debited from a/c **4821 on 25-11-26 08:42:10 to VPA vikram.s@paytm (UPI Ref No 432980000001).

Rs.105.00 debited from a/c **4821 on 26-11-26 18:22:05 to VPA vikram.s@paytm (UPI Ref No 433080000002).

Rs.90.00 debited from a/c **4821 on 27-11-26 08:38:45 to VPA vikram.s@paytm (UPI Ref No 433180000003).

Rs.110.00 debited from a/c **4821 on 01-12-26 18:30:12 to VPA vikram.s@paytm (UPI Ref No 433580000004).

Dear UPI user A/C X5432 debited by 245.0 on date 02Dec26 08:50:00 trf to UBER INDIA SYSTEMS Refno 433680000005. If not u? call-1800111109 -SBI

INR 1,250.00 debited from A/c no. XX4821 on 04-12-2026 22:15:00 IST. Info: UPI/P2P/433880000006/arjun.kapoor@okaxis/Dinner. Avl Bal: INR 68,420.50 - Axis Bank

Sent Rs.380.00 From HDFC Bank A/C *4821 To thirdwavecoffee@okicici On 05/12/26 16:15:00 Ref 433980000007 Not You? Call 18002586161`;

export const SAMPLE_GPAY_TAKEOUT_HTML = `<!DOCTYPE html>
<html>
<body>
  <div class="outer-cell mdl-cell mdl-cell--12-col mdl-shadow--2dp">
    <div class="header-cell mdl-cell mdl-cell--12-col"><p class="mdl-typography--title">Google Pay</p></div>
    <div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1">
      Paid ₹30.00 to Ramesh Kumar using Bank Account XXXXXXXX4821<br>
      Dec 4, 2026, 9:05:14 AM GMT+05:30<br>
    </div>
    <div class="content-cell mdl-cell mdl-cell--12-col mdl-typography--caption">
      <b>Details:</b><br>
      Completed<br>
      UPI Transaction ID: 433810000099<br>
      VPA: ramesh.k98@okaxis
    </div>
  </div>
  <div class="outer-cell mdl-cell mdl-cell--12-col mdl-shadow--2dp">
    <div class="header-cell mdl-cell mdl-cell--12-col"><p class="mdl-typography--title">Google Pay</p></div>
    <div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1">
      Paid ₹645.00 to Zomato using Bank Account XXXXXXXX4821<br>
      Dec 5, 2026, 8:42:00 PM GMT+05:30<br>
    </div>
    <div class="content-cell mdl-cell mdl-cell--12-col mdl-typography--caption">
      <b>Details:</b><br>
      Completed<br>
      UPI Transaction ID: 433910000100<br>
      VPA: zomato@hdfcbank
    </div>
  </div>
</body>
</html>`;
