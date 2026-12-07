import type { ExpenseCategory } from "@/lib/categories";
import type { DetectiveInput, DetectiveResult } from "./types";

interface MerchantRule {
  id: string;
  label: string;
  category: ExpenseCategory;
  subCategory: string;
  vpaPattern?: RegExp;
  merchantPattern?: RegExp;
  confidence?: number;
}

/**
 * Stage 1: Deterministic regex rules for known Indian commercial merchants,
 * platforms, billers, transit operators, and brokerages.
 * Intentionally excludes ambiguous personal-name VPAs so Stage 2 (vpa_mappings)
 * and Stage 3 (LLM Expense Detective) handle unlabeled/personal transfers.
 */
const MERCHANT_RULES: MerchantRule[] = [
  // Quick Commerce & Groceries (match Swiggy Instamart before Swiggy Food)
  {
    id: "instamart",
    label: "Swiggy Instamart",
    category: "Groceries & Essentials",
    subCategory: "Quick Commerce",
    vpaPattern: /instamart|swiggyim/i,
    merchantPattern: /\b(?:swiggy\s*instamart|instamart)\b/i,
    confidence: 0.98,
  },
  {
    id: "blinkit",
    label: "Blinkit",
    category: "Groceries & Essentials",
    subCategory: "Quick Commerce",
    vpaPattern: /blinkit|grofers/i,
    merchantPattern: /\b(?:blinkit|grofers)\b/i,
    confidence: 0.98,
  },
  {
    id: "zepto",
    label: "Zepto",
    category: "Groceries & Essentials",
    subCategory: "Quick Commerce",
    vpaPattern: /\bzepto|kiranakart/i,
    merchantPattern: /\b(?:zepto|kiranakart)\b/i,
    confidence: 0.98,
  },
  {
    id: "bigbasket",
    label: "BigBasket",
    category: "Groceries & Essentials",
    subCategory: "Online Grocery",
    vpaPattern: /bigbasket|bbnow|supermarketgrocery/i,
    merchantPattern: /\b(?:big\s*basket|bb\s*now)\b/i,
    confidence: 0.98,
  },
  {
    id: "dmart_supermarket",
    label: "Supermarket / DMart",
    category: "Groceries & Essentials",
    subCategory: "Supermarket",
    vpaPattern: /dmart|avenuesupermarts|reliancesmart|countrydelight|milkbasket|licious|freshtohome|motherdairy/i,
    merchantPattern: /\b(?:d\s*mart|avenue\s*supermarts|reliance\s*(?:fresh|smart)|country\s*delight|milkbasket|licious|freshtohome|mother\s*dairy|nature'?s\s*basket|spencer'?s|more\s*megastore)\b/i,
    confidence: 0.96,
  },

  // Food Delivery, Restaurants & Branded Cafes
  {
    id: "zomato",
    label: "Zomato",
    category: "Food & Dining",
    subCategory: "Food Delivery",
    vpaPattern: /zomato/i,
    merchantPattern: /\bzomato\b/i,
    confidence: 0.99,
  },
  {
    id: "swiggy",
    label: "Swiggy",
    category: "Food & Dining",
    subCategory: "Food Delivery",
    vpaPattern: /swiggy|bundl/i,
    merchantPattern: /\b(?:swiggy|bundl\s*technologies)\b/i,
    confidence: 0.98,
  },
  {
    id: "branded_cafes",
    label: "Branded Cafe",
    category: "Morning Tea/Snacks",
    subCategory: "Cafe & Coffee",
    vpaPattern: /starbucks|bluetokai|thirdwave|chaayos|chaipoint|cafecoffeeday/i,
    merchantPattern: /\b(?:starbucks|blue\s*tokai|third\s*wave\s*coffee|chaayos|chai\s*point|cafe\s*coffee\s*day)\b/i,
    confidence: 0.96,
  },
  {
    id: "qsr_dining",
    label: "Restaurants & QSR",
    category: "Food & Dining",
    subCategory: "Dining / QSR",
    vpaPattern: /dominos|jubilant|mcdonalds|kfc|burgerking|pizzahut|subway|eatclub|box8|behrouz|rebelfoods|haldiram|bikanervala|dineout|eazydiner/i,
    merchantPattern: /\b(?:domino'?s|jubilant\s*food|mcdonald'?s|\bkfc\b|burger\s*king|pizza\s*hut|subway|eatclub|box8|behrouz|faasos|rebel\s*foods|haldiram|bikanervala|barbeque\s*nation|dineout|eazydiner|wow\s*momo)\b/i,
    confidence: 0.96,
  },

  // Commute & Transport
  {
    id: "ride_hailing",
    label: "Cab / Ride Hailing",
    category: "Commute & Transport",
    subCategory: "Cab / Auto App",
    vpaPattern: /\buber|olacabs|olamoney|rapido|nammayatri|blusmart|merucabs/i,
    merchantPattern: /\b(?:uber|ola\s*cabs?|ani\s*technologies|rapido|namma\s*yatri|blu\s*smart|meru\s*cabs?)\b/i,
    confidence: 0.98,
  },
  {
    id: "metro_transit",
    label: "Metro Rail",
    category: "Commute & Transport",
    subCategory: "Metro",
    vpaPattern: /dmrc|bmrcl|mahametro|delhimetro|nammametro|mumbaimetro|chennaimetro|hyderabadmetro/i,
    merchantPattern: /\b(?:dmrc|bmrcl|delhi\s*metro|namma\s*metro|mumbai\s*metro|maha\s*metro|hyderabad\s*metro|metro\s*rail)\b/i,
    confidence: 0.98,
  },
  {
    id: "fuel_fastag",
    label: "Fuel & FASTag",
    category: "Commute & Transport",
    subCategory: "Fuel & Tolls",
    vpaPattern: /iocl|indianoil|bpcl|hpcl|shellindia|fastag|nhai|ihmcl|parkplus/i,
    merchantPattern: /\b(?:indian\s*oil|\biocl\b|bharat\s*petroleum|\bbpcl\b|hindustan\s*petroleum|\bhpcl\b|shell\s*petrol|hp\s*petrol|fastag|nhai|ihmcl|park\+|petrol\s*pump)\b/i,
    confidence: 0.96,
  },

  // Bills & Utilities
  {
    id: "telecom_broadband",
    label: "Telecom & Broadband",
    category: "Bills & Utilities",
    subCategory: "Mobile & Internet",
    vpaPattern: /airtel|jio|reliancejio|vodafone|vi\.?bill|bsnl|actfibernet|hathway|tataplay|tatasky/i,
    merchantPattern: /\b(?:bharti\s*airtel|airtel|reliance\s*jio|\bjio\s*(?:fiber|prepaid|postpaid|recharge)\b|vodafone|\bvi\s*recharge\b|bsnl|act\s*fibernet|hathway|tata\s*play|excitel)\b/i,
    confidence: 0.97,
  },
  {
    id: "electricity_gas",
    label: "Electricity & Gas",
    category: "Bills & Utilities",
    subCategory: "Electricity & Gas",
    vpaPattern: /bescom|tatapower|adanielec|bses|msedcl|mseb|cesc|igl|mgl|indane|bharatgas|hpgas|bbps|bharatbillpay/i,
    merchantPattern: /\b(?:bescom|tata\s*power|adani\s*electricity|bses|msedcl|mseb|cesc|indraprastha\s*gas|mahanagar\s*gas|indane\s*gas|bharat\s*gas|hp\s*gas|bbps|bharat\s*bill\s*pay|electricity\s*bill)\b/i,
    confidence: 0.97,
  },
  {
    id: "cred_home_services",
    label: "CRED / Home Services",
    category: "Bills & Utilities",
    subCategory: "Bill Pay & Services",
    vpaPattern: /cred\.?club|urbancompany|urbanclap/i,
    merchantPattern: /\b(?:cred\s*(?:club|billpay|pay)|urban\s*company|urbanclap)\b/i,
    confidence: 0.95,
  },

  // Entertainment & Subscriptions (match Amazon Prime before Amazon Shopping!)
  {
    id: "ott_streaming",
    label: "OTT & Subscriptions",
    category: "Entertainment & Subscriptions",
    subCategory: "Streaming & SaaS",
    vpaPattern: /netflix|spotify|amazonprime|hotstar|jiocinema|sonyliv|zee5|youtube|openai|chatgpt|googleone|applemusic/i,
    merchantPattern: /\b(?:netflix|spotify|amazon\s*prime|disney\+?\s*hotstar|hotstar|jiocinema|sonyliv|zee5|youtube\s*premium|openai|chatgpt|google\s*one|apple\s*music)\b/i,
    confidence: 0.98,
  },
  {
    id: "movies_events",
    label: "Movies & Events",
    category: "Entertainment & Subscriptions",
    subCategory: "Movies & Tickets",
    vpaPattern: /bookmyshow|bigtree|pvrcinemas|inoxmovies|district\.?in|steampowered|playstation/i,
    merchantPattern: /\b(?:bookmyshow|bigtree\s*entertainment|pvr\s*(?:inox|cinemas?)|inox\s*leisure|steam\s*games|playstation)\b/i,
    confidence: 0.97,
  },

  // Shopping & Retail
  {
    id: "ecommerce_shopping",
    label: "E-Commerce Shopping",
    category: "Shopping & Retail",
    subCategory: "Online Retail",
    vpaPattern: /amazon|amzn|flipkart|myntra|ajio|nykaa|meesho|tatacliq|lenskart|firstcry|decathlon|croma|ikea/i,
    merchantPattern: /\b(?:amazon(?:\s*pay|\s*seller|\s*india)?|flipkart|myntra|ajio|nykaa|meesho|tata\s*cliq|lenskart|firstcry|decathlon|croma|reliance\s*digital|ikea|zudio|westside|uniqlo|h&m|zara|apple\s*store)\b/i,
    confidence: 0.96,
  },

  // Health & Wellness
  {
    id: "pharmacy_health",
    label: "Pharmacy & Health",
    category: "Health & Wellness",
    subCategory: "Pharmacy & Diagnostics",
    vpaPattern: /pharmeasy|tata1mg|1mg|apollopharmacy|apollohosp|netmeds|medplus|practo|cultfit|curefit|lalpath|thyrocare|healthifyme/i,
    merchantPattern: /\b(?:pharmeasy|tata\s*1mg|\b1mg\b|apollo\s*(?:pharmacy|hospitals?|clinic)|netmeds|medplus|practo|cult\.?fit|cure\.?fit|dr\s*lal\s*pathlabs?|thyrocare|healthifyme|metropolis\s*health)\b/i,
    confidence: 0.97,
  },

  // Travel & Hospitality
  {
    id: "travel_booking",
    label: "Travel & Ticketing",
    category: "Travel & Hospitality",
    subCategory: "Trains, Flights & Hotels",
    vpaPattern: /irctc|makemytrip|goibibo|cleartrip|easemytrip|indigo|airindia|akasaair|vistara|redbus|abhibus|oyorooms|airbnb|agoda/i,
    merchantPattern: /\b(?:irctc|makemytrip|goibibo|cleartrip|easemytrip|indigo\s*air|interglobe\s*aviation|air\s*india|akasa\s*air|vistara|redbus|abhibus|oyo\s*rooms?|airbnb|agoda|booking\.com)\b/i,
    confidence: 0.98,
  },

  // Investments & Savings
  {
    id: "investments",
    label: "Investments & Brokerage",
    category: "Investments & Savings",
    subCategory: "Mutual Funds & Stocks",
    vpaPattern: /zerodha|groww|upstox|kuvera|paytmmoney|smallcase|indmoney|angelone|iccl|bsestar|nseclearing/i,
    merchantPattern: /\b(?:zerodha|groww|upstox|kuvera|paytm\s*money|smallcase|indmoney|angel\s*one|indian\s*clearing|iccl|bse\s*star|mutual\s*fund|sip\s*payment)\b/i,
    confidence: 0.98,
  },

  // Education
  {
    id: "education",
    label: "Education & Courses",
    category: "Education & Learning",
    subCategory: "Courses & Books",
    vpaPattern: /udemy|coursera|unacademy|upgrad|scaler|byjus|audible|kindle/i,
    merchantPattern: /\b(?:udemy|coursera|unacademy|upgrad|scaler|byju'?s|audible|kindle|crossword\s*books?)\b/i,
    confidence: 0.96,
  },
];

export function matchDeterministicRule(tx: DetectiveInput): DetectiveResult | null {
  const vpa = (tx.vpa ?? "").toLowerCase();
  const merchant = tx.merchantName ?? "";
  const haystack = `${merchant} ${tx.rawText}`;

  // Handle clear incoming credits first (salary, refund, cashback, interest)
  if (tx.direction === "credit") {
    if (/\b(salary|payroll|stipend)\b/i.test(haystack)) {
      return {
        category: "Income & Refunds",
        subCategory: "Salary",
        stage: "regex_rule",
        confidence: 0.99,
        reasoningBadge: "Matched rule: Salary / Payroll credit",
        inferredByModel: null,
      };
    }
    if (/\b(refund|cashback|reward|reversal|interest\s*cr|dividend)\b/i.test(haystack)) {
      return {
        category: "Income & Refunds",
        subCategory: "Refund / Cashback",
        stage: "regex_rule",
        confidence: 0.97,
        reasoningBadge: "Matched rule: Refund / Cashback credit",
        inferredByModel: null,
      };
    }
  }

  for (const rule of MERCHANT_RULES) {
    const vpaMatched = Boolean(vpa && rule.vpaPattern && rule.vpaPattern.test(vpa));
    const merchantMatched = Boolean(
      rule.merchantPattern &&
        (rule.merchantPattern.test(merchant) || rule.merchantPattern.test(tx.rawText))
    );

    if (vpaMatched || merchantMatched) {
      const via = vpaMatched ? `merchant VPA (${tx.vpa})` : `merchant name (${rule.label})`;
      return {
        category: rule.category,
        subCategory: rule.subCategory,
        stage: "regex_rule",
        confidence: rule.confidence ?? 0.96,
        reasoningBadge: `Matched rule: ${rule.label} via ${via}`,
        inferredByModel: null,
      };
    }
  }

  return null;
}
