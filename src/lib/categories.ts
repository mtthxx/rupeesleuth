export const EXPENSE_CATEGORIES = [
  "Food & Dining",
  "Morning Tea/Snacks",
  "Groceries & Essentials",
  "Commute & Transport",
  "Bills & Utilities",
  "Rent & Housing",
  "Shopping & Retail",
  "Entertainment & Subscriptions",
  "Health & Wellness",
  "Travel & Hospitality",
  "Personal Transfers",
  "Education & Learning",
  "Investments & Savings",
  "Income & Refunds",
  "Uncategorized",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface CategoryMeta {
  name: ExpenseCategory;
  shortLabel: string;
  color: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  description: string;
}

export const GRAYSCALE_CHART_DARK = [
  "#FAFAFA",
  "#D4D4D8",
  "#A1A1AA",
  "#71717A",
  "#52525B",
  "#3F3F46",
  "#27272A",
] as const;

export const GRAYSCALE_CHART_LIGHT = [
  "#09090B",
  "#27272A",
  "#52525B",
  "#71717A",
  "#A1A1AA",
  "#D4D4D8",
  "#E4E4E7",
] as const;

export function getGrayscaleChartColor(index: number, isDark: boolean): string {
  const palette = isDark ? GRAYSCALE_CHART_DARK : GRAYSCALE_CHART_LIGHT;
  return palette[index % palette.length];
}

const MONO_BG = "bg-[#F4F4F5] dark:bg-[#18181B]";
const MONO_TEXT = "text-[#52525B] dark:text-[#A1A1AA]";
const MONO_BORDER = "border-[#E4E4E7] dark:border-[#27272A]";

export const CATEGORY_META: Record<ExpenseCategory, CategoryMeta> = {
  "Food & Dining": {
    name: "Food & Dining",
    shortLabel: "Food",
    color: "#FAFAFA",
    bgClass: MONO_BG,
    textClass: MONO_TEXT,
    borderClass: MONO_BORDER,
    description: "Restaurants, food delivery (Swiggy, Zomato), cafes, office lunches",
  },
  "Morning Tea/Snacks": {
    name: "Morning Tea/Snacks",
    shortLabel: "Tea/Snacks",
    color: "#D4D4D8",
    bgClass: MONO_BG,
    textClass: MONO_TEXT,
    borderClass: MONO_BORDER,
    description: "Daily chai tapri, filter coffee, bakery, quick street snacks",
  },
  "Groceries & Essentials": {
    name: "Groceries & Essentials",
    shortLabel: "Groceries",
    color: "#A1A1AA",
    bgClass: MONO_BG,
    textClass: MONO_TEXT,
    borderClass: MONO_BORDER,
    description: "Blinkit, Zepto, Instamart, local kirana, vegetables, daily milk",
  },
  "Commute & Transport": {
    name: "Commute & Transport",
    shortLabel: "Commute",
    color: "#71717A",
    bgClass: MONO_BG,
    textClass: MONO_TEXT,
    borderClass: MONO_BORDER,
    description: "Uber, Ola, Rapido, auto-rickshaws, metro, fuel, FASTag",
  },
  "Bills & Utilities": {
    name: "Bills & Utilities",
    shortLabel: "Bills",
    color: "#52525B",
    bgClass: MONO_BG,
    textClass: MONO_TEXT,
    borderClass: MONO_BORDER,
    description: "Electricity, broadband, mobile recharge, piped gas, water",
  },
  "Rent & Housing": {
    name: "Rent & Housing",
    shortLabel: "Housing",
    color: "#3F3F46",
    bgClass: MONO_BG,
    textClass: MONO_TEXT,
    borderClass: MONO_BORDER,
    description: "House rent, society maintenance, domestic help, cook, repairs",
  },
  "Shopping & Retail": {
    name: "Shopping & Retail",
    shortLabel: "Shopping",
    color: "#D4D4D8",
    bgClass: MONO_BG,
    textClass: MONO_TEXT,
    borderClass: MONO_BORDER,
    description: "Amazon, Flipkart, Myntra, electronics, apparel, home goods",
  },
  "Entertainment & Subscriptions": {
    name: "Entertainment & Subscriptions",
    shortLabel: "Entertainment",
    color: "#A1A1AA",
    bgClass: MONO_BG,
    textClass: MONO_TEXT,
    borderClass: MONO_BORDER,
    description: "Netflix, Spotify, Hotstar, movies, BookMyShow, gaming, SaaS",
  },
  "Health & Wellness": {
    name: "Health & Wellness",
    shortLabel: "Health",
    color: "#71717A",
    bgClass: MONO_BG,
    textClass: MONO_TEXT,
    borderClass: MONO_BORDER,
    description: "Pharmacies, 1mg, Apollo, clinics, diagnostics, gym, Cult.fit",
  },
  "Travel & Hospitality": {
    name: "Travel & Hospitality",
    shortLabel: "Travel",
    color: "#52525B",
    bgClass: MONO_BG,
    textClass: MONO_TEXT,
    borderClass: MONO_BORDER,
    description: "IRCTC, flights, buses, hotels, MakeMyTrip, Airbnb",
  },
  "Personal Transfers": {
    name: "Personal Transfers",
    shortLabel: "Transfers",
    color: "#71717A",
    bgClass: MONO_BG,
    textClass: MONO_TEXT,
    borderClass: MONO_BORDER,
    description: "Friends, family, split bills, P2P transfers",
  },
  "Education & Learning": {
    name: "Education & Learning",
    shortLabel: "Education",
    color: "#A1A1AA",
    bgClass: MONO_BG,
    textClass: MONO_TEXT,
    borderClass: MONO_BORDER,
    description: "Courses, books, stationery, coaching, certifications",
  },
  "Investments & Savings": {
    name: "Investments & Savings",
    shortLabel: "Investments",
    color: "#52525B",
    bgClass: MONO_BG,
    textClass: MONO_TEXT,
    borderClass: MONO_BORDER,
    description: "Zerodha, Groww, SIPs, mutual funds, stocks, gold",
  },
  "Income & Refunds": {
    name: "Income & Refunds",
    shortLabel: "Income",
    color: "#3F3F46",
    bgClass: MONO_BG,
    textClass: MONO_TEXT,
    borderClass: MONO_BORDER,
    description: "Salary, cashbacks, merchant refunds, incoming credits",
  },
  Uncategorized: {
    name: "Uncategorized",
    shortLabel: "Uncategorized",
    color: "#71717A",
    bgClass: MONO_BG,
    textClass: MONO_TEXT,
    borderClass: MONO_BORDER,
    description: "Needs review or classification",
  },
};

export function isValidCategory(value: string): value is ExpenseCategory {
  return (EXPENSE_CATEGORIES as readonly string[]).includes(value);
}

export function normalizeCategory(value: string | null | undefined): ExpenseCategory {
  if (!value) return "Uncategorized";
  const trimmed = value.trim();
  if (isValidCategory(trimmed)) return trimmed;

  const lower = trimmed.toLowerCase();
  const matched = EXPENSE_CATEGORIES.find((c) => c.toLowerCase() === lower);
  if (matched) return matched;

  // Fuzzy alias resolution for LLM outputs
  if (lower.includes("tea") || lower.includes("chai") || lower.includes("snack") || lower.includes("coffee")) {
    return "Morning Tea/Snacks";
  }
  if (lower.includes("food") || lower.includes("dining") || lower.includes("lunch") || lower.includes("dinner") || lower.includes("restaurant")) {
    return "Food & Dining";
  }
  if (lower.includes("grocer") || lower.includes("kirana") || lower.includes("milk") || lower.includes("dairy") || lower.includes("vegetable") || lower.includes("sabzi")) {
    return "Groceries & Essentials";
  }
  if (lower.includes("commute") || lower.includes("transport") || lower.includes("auto") || lower.includes("cab") || lower.includes("metro") || lower.includes("fuel") || lower.includes("petrol")) {
    return "Commute & Transport";
  }
  if (lower.includes("bill") || lower.includes("utilit") || lower.includes("recharge") || lower.includes("electric") || lower.includes("broadband")) {
    return "Bills & Utilities";
  }
  if (lower.includes("rent") || lower.includes("housing") || lower.includes("maid") || lower.includes("cook") || lower.includes("domestic") || lower.includes("maintenance")) {
    return "Rent & Housing";
  }
  if (lower.includes("shop") || lower.includes("retail") || lower.includes("cloth") || lower.includes("apparel")) {
    return "Shopping & Retail";
  }
  if (lower.includes("entertain") || lower.includes("subscrip") || lower.includes("movie") || lower.includes("ott") || lower.includes("music")) {
    return "Entertainment & Subscriptions";
  }
  if (lower.includes("health") || lower.includes("medic") || lower.includes("pharma") || lower.includes("gym") || lower.includes("fitness")) {
    return "Health & Wellness";
  }
  if (lower.includes("travel") || lower.includes("flight") || lower.includes("train") || lower.includes("hotel")) {
    return "Travel & Hospitality";
  }
  if (lower.includes("invest") || lower.includes("sip") || lower.includes("mutual") || lower.includes("stock")) {
    return "Investments & Savings";
  }
  if (lower.includes("edu") || lower.includes("book") || lower.includes("course")) {
    return "Education & Learning";
  }
  if (lower.includes("income") || lower.includes("salary") || lower.includes("refund") || lower.includes("cashback")) {
    return "Income & Refunds";
  }
  if (lower.includes("transfer") || lower.includes("p2p") || lower.includes("friend") || lower.includes("family")) {
    return "Personal Transfers";
  }

  return "Uncategorized";
}

export function formatINR(amountPaise: number): string {
  const rupees = amountPaise / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: amountPaise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}
