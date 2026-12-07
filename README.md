# RupeeSleuth

**A local-first personal expense tracker built for Indian UPI and bank statements.**

[![Next.js](https://img.shields.io/badge/Next.js-15-09090B?style=flat-square)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-2563EB?style=flat-square)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-18181B?style=flat-square)](https://tailwindcss.com/)
[![SQLite](https://img.shields.io/badge/SQLite-Drizzle_ORM-18181B?style=flat-square)](https://orm.drizzle.team/)
[![Tests](https://img.shields.io/badge/Tests-27_Passing-059669?style=flat-square)](https://vitest.dev/)

RupeeSleuth helps you make sense of messy Indian bank statements, Google Pay exports, and debit SMS alerts. It runs completely on your own computer using SQLite, automatically figures out what unlabeled personal UPI payments were for (like your daily chai stall or local kirana store), and forecasts where your monthly spending is headed.

![RupeeSleuth Dashboard](docs/screenshots/dashboard-dark.png)

---

## Why I Built This

Most Indian UPI transactions show up as cryptic personal IDs like `ramesh.k98@okaxis` or `sunita.devi@ybl` instead of clear shop names. Manually sorting hundreds of small payments every month is tedious.

RupeeSleuth fixes this by:
1. **Importing directly from Indian sources** — bank statement CSVs, Google Pay Takeout files, and raw debit SMS alerts.
2. **Guessing unknown UPI payments smartly** — using patterns like payment amount, time of day, and how often you pay that person (for example, *₹30 every weekday at 9 AM → Morning Tea/Snacks*).
3. **Learning from a single click** — whenever you fix or confirm a label, it remembers that UPI ID forever and automatically updates all past transactions from the same person.

---

## Key Features

### 1. Multi-Source Data Import
- **Bank CSV Statements**: Works with HDFC, ICICI, SBI, Axis, Kotak, and generic CSV exports (automatically skips bank header lines).
- **Google Pay Takeout**: Supports `My Activity.html`, `MyActivity.json` (converts UTC to IST), and `Transactions.csv`, while ignoring failed payments.
- **Bank Debit SMS Alerts**: Paste one or many bank SMS messages at once; automatically ignores OTPs and balance-check texts.
- **Smart Duplicate Handling**: Matches duplicate entries across CSV, GPay, and SMS using the 12-digit UPI Reference ID (UTR) and fills in missing timestamps or UPI IDs.

### 2. Three-Step "Expense Detective" Categorizer
Every transaction is automatically categorized in three steps:
1. **Known Merchant Rules**: Instant matching for common Indian brands (Swiggy, Zomato, Blinkit, Zepto, Uber, DMRC, Airtel, BESCOM, Netflix, Amazon, IRCTC, Zerodha, etc.).
2. **Your Saved UPI Rules**: Checks your custom `vpa_mappings` list first so anything you've labeled before is tagged right away.
3. **Smart Pattern & AI Guessing**: Looks at the amount, day of week, time of day, and repeat frequency to guess unknown personal UPI transfers. Works offline out of the box, or optionally with **Gemini** / **OpenAI** if you add an API key. Each guess comes with a confidence score and a short explanation.

### 3. Monthly Spending Forecast & Charts
- **Monthly Forecast Card**: Separates fixed monthly bills (rent, broadband, subscriptions) from daily variable spending, then estimates your end-of-month total using a 14-day weighted average. Includes a Best-Case vs. Expected range and a visual burn-rate gauge.
- **Daily Spend Trajectory Chart**: Compares this month's actual and projected spending against last month and your monthly budget target.
- **Category Breakdown**: Interactive Donut and Bar chart—click any category to jump straight to its transactions.
- **Day & Time Heatmap**: Shows which days of the week and times of day you spend the most.

### 4. Insights, Subscriptions & "What-If" Simulator
- **Subscriptions & Bills Widget**: Automatically spots repeating monthly payments (28–31 day cycles) and shows their combined monthly and yearly cost.
- **Anomaly & Leak Alerts**: Highlights hidden habits and spikes (like a jump in weekly chai/snack micro-spends or an unusually large weekend purchase).
- **Split Bill (50%) & Exclude Toggle**: Mark shared group bills as **Split 50%** or friend/family transfers as **Excluded (0%)** so they don't skew your monthly budget forecast.
- **What-If Budget Simulator**: Drag sliders to cut spending in specific categories or switch off subscriptions to see how much you would save per month and per year.

### 5. Clean, Focused Interface
- Crisp Dark and Light themes inspired by Linear and Mercury, with subtle Framer Motion transitions, animated numbers, and zero visual clutter.

---

## How It Works

```mermaid
flowchart LR
    A["Bank CSV / GPay / SMS"] --> B["Parser & Cleanup"]
    B --> C["Duplicate Check (UTR)"]
    C --> D["1. Known Brand Rules"]
    D -->|Not matched| E["2. Saved UPI Rules"]
    E -->|Unknown UPI ID| F["3. Pattern & AI Guess"]
    D & E & F --> G[("Local SQLite DB")]
    G --> H["Forecast, Charts & Insights"]
    H --> I["Web Dashboard & What-If Simulator"]
    I -->|1-Click Fix| J["Save Rule & Update Past Txns"]
    J --> G
```

---

## Tech Stack

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Recharts, Framer Motion, Lucide Icons
- **Backend & Storage**: Next.js API Routes, SQLite (`better-sqlite3`), Drizzle ORM, Zod
- **Parsing**: `csv-parse`, `cheerio`
- **Testing**: Vitest (27 unit, integration, and end-to-end tests)

---

## Getting Started

### Requirements
- Node.js 20+ and npm

### Run Locally

```bash
# 1. Clone the repository
git clone https://github.com/mtthxx/rupeesleuth.git
cd rupeesleuth

# 2. Install packages
npm install

# 3. (Optional) Load sample Indian UPI data to explore the dashboard
npm run db:seed

# 4. Start the app
npm run dev
```

Then open **http://localhost:3000** in your browser.

### Optional: Connect Gemini or OpenAI
By default, RupeeSleuth works completely offline using its built-in pattern engine. If you want to use a live AI model for unknown UPI IDs, copy `.env.example` to `.env.local` and add your key:

```bash
cp .env.example .env.local
```

```env
GEMINI_API_KEY=your_key_here
# or
OPENAI_API_KEY=your_key_here
```

---

## Starting Fresh with Your Own Data

If you tried the sample data and want to clear it before importing your real statements:

```bash
# Stop the server first, then delete the local database files:
rm -f data/expense-tracker.db data/expense-tracker.db-wal data/expense-tracker.db-shm

# Start the app again (an empty database is created automatically):
npm run dev
```

Then open the **Ingest CSV / GPay / SMS** tab in the app to upload your own files.

---

## Project Structure

```text
├── docs/screenshots/          # App screenshots
├── drizzle/                   # Database migrations
├── src/
│   ├── app/
│   │   ├── api/               # REST API routes (ingest, transactions, analytics, settings, etc.)
│   │   └── page.tsx           # Main entry page
│   ├── components/
│   │   ├── analytics/         # Forecast card, charts, heatmap, alerts, subscriptions, simulator
│   │   ├── motion/            # Animated numbers, transitions, subtle particle background
│   │   └── *.tsx              # Dashboard, Insights, Ledger, Ingest, VPA Mappings, Edit Modal
│   ├── db/                    # Database schema, SQLite connection, seed script
│   └── lib/
│       ├── analytics/         # Forecasting & insights calculations
│       ├── detective/         # 3-stage categorization engine
│       ├── parsers/           # CSV, Google Pay Takeout, and SMS parsers
│       └── services/          # Import, backfill, and settings helpers
└── tests/                     # Automated test suite (27 tests across 5 files)
```

---

## Running Tests & Checks

```bash
npm run typecheck   # TypeScript check
npm test            # Run all 27 Vitest tests
npm run build       # Verify production build
```

---

## Privacy

- All your transactions stay on your own computer in `data/expense-tracker.db`.
- `.gitignore` excludes all local database files (`data/*.db*`) and `.env*` files so your financial data and API keys are never pushed to GitHub.
- Nothing is sent to external servers unless you explicitly configure a Gemini or OpenAI key.

---

## License

MIT License — see [LICENSE](LICENSE) for details.
