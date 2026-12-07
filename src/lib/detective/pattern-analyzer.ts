import type {
  BehavioralPattern,
  DetectiveInput,
  PaymentFrequency,
  TimeBucket,
} from "./types";

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export interface HistoricalPeer {
  amountPaise: number;
  transactionDate: string; // YYYY-MM-DD
  timeOfDayMinutes: number | null;
  dayOfWeek: number;
}

export function classifyTimeBucket(minutes: number | null): TimeBucket {
  if (minutes === null || minutes === undefined) return "unknown";
  if (minutes >= 300 && minutes < 480) return "early_morning"; // 5:00 AM - 7:59 AM
  if (minutes >= 480 && minutes < 675) return "morning"; // 8:00 AM - 11:14 AM
  if (minutes >= 675 && minutes < 915) return "lunch"; // 11:15 AM - 3:14 PM
  if (minutes >= 915 && minutes < 1005) return "afternoon"; // 3:15 PM - 4:44 PM
  if (minutes >= 1005 && minutes < 1170) return "evening"; // 4:45 PM - 7:29 PM
  if (minutes >= 1170 && minutes < 1380) return "dinner"; // 7:30 PM - 10:59 PM
  return "late_night"; // 11:00 PM - 4:59 AM
}

export function formatTimeLabel(minutes: number | null, compactHour = false): string | null {
  if (minutes === null || minutes === undefined) return null;
  const clamped = ((Math.round(minutes) % 1440) + 1440) % 1440;
  let hour24 = Math.floor(clamped / 60);
  let min = clamped % 60;

  // For clean badges like "9 AM pattern" when transactions cluster around 8:55-9:12 AM
  if (compactHour) {
    if (min <= 14) {
      min = 0;
    } else if (min >= 46) {
      min = 0;
      hour24 = (hour24 + 1) % 24;
    }
  }

  const meridiem = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  if (min === 0) {
    return `${hour12} ${meridiem}`;
  }
  return `${hour12}:${String(min).padStart(2, "0")} ${meridiem}`;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function daysBetween(dateA: string, dateB: string): number {
  const [y1, m1, d1] = dateA.split("-").map(Number);
  const [y2, m2, d2] = dateB.split("-").map(Number);
  const msA = Date.UTC(y1, m1 - 1, d1);
  const msB = Date.UTC(y2, m2 - 1, d2);
  return Math.round(Math.abs(msB - msA) / (24 * 60 * 60 * 1000));
}

function extractNarrationHint(rawText: string, vpa: string | null): string | null {
  const combined = `${vpa ?? ""} ${rawText}`.toLowerCase();
  const hints: string[] = [];
  const keywords = [
    "chai",
    "tea",
    "coffee",
    "tapri",
    "snack",
    "bakery",
    "samosa",
    "milk",
    "dairy",
    "doodh",
    "sabzi",
    "veg",
    "fruit",
    "kirana",
    "store",
    "mart",
    "provision",
    "maid",
    "cook",
    "didi",
    "househelp",
    "cleaning",
    "rent",
    "landlord",
    "flat",
    "maintenance",
    "society",
    "auto",
    "rickshaw",
    "cab",
    "driver",
    "parking",
    "petrol",
    "lunch",
    "tiffin",
    "mess",
    "canteen",
    "dabba",
    "kitchen",
    "dhaba",
    "biryani",
    "laundry",
    "iron",
    "press",
    "salon",
    "barber",
    "haircut",
    "gym",
    "yoga",
    "doctor",
    "clinic",
    "medical",
    "pharma",
    "chemist",
    "water",
    "bisleri",
    "can",
    "newspaper",
    "flower",
    "pooja",
    "split",
    "dinner",
    "trip",
  ];
  for (const kw of keywords) {
    if (new RegExp(`(?:^|[^a-z])${kw}(?:$|[^a-z])|${kw}`, "i").test(combined)) {
      // Avoid matching "can" inside "cancelled" or "tea" inside "steal"
      if (["can", "tea", "veg", "cab", "gym", "flat", "iron", "cook", "mess"].includes(kw)) {
        if (!new RegExp(`(?:^|[^a-z0-9])${kw}(?:$|[^a-z0-9])`, "i").test(combined)) {
          continue;
        }
      }
      hints.push(kw);
    }
  }
  return hints.length > 0 ? [...new Set(hints)].slice(0, 4).join(", ") : null;
}

export function analyzeBehavioralPattern(
  tx: DetectiveInput,
  peers: HistoricalPeer[]
): BehavioralPattern {
  const all: HistoricalPeer[] = [
    ...peers,
    {
      amountPaise: tx.amountPaise,
      transactionDate: tx.transactionDate,
      timeOfDayMinutes: tx.timeOfDayMinutes,
      dayOfWeek: tx.dayOfWeek,
    },
  ];

  // Deduplicate exact same date+amount+time entries in case tx is already included in peers
  const seen = new Set<string>();
  const uniquePeers: HistoricalPeer[] = [];
  for (const p of all) {
    const key = `${p.transactionDate}|${p.amountPaise}|${p.timeOfDayMinutes ?? "na"}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniquePeers.push(p);
    }
  }

  const amountsRupees = uniquePeers.map((p) => p.amountPaise / 100);
  const sum = amountsRupees.reduce((acc, v) => acc + v, 0);
  const avgAmountRupees = Math.round((sum / amountsRupees.length) * 100) / 100;
  const minAmountRupees = Math.min(...amountsRupees);
  const maxAmountRupees = Math.max(...amountsRupees);

  const variance =
    amountsRupees.reduce((acc, v) => acc + (v - avgAmountRupees) ** 2, 0) /
    amountsRupees.length;
  const stdDev = Math.sqrt(variance);
  const isConsistentAmount =
    uniquePeers.length === 1 ||
    stdDev / Math.max(avgAmountRupees, 1) <= 0.28 ||
    maxAmountRupees - minAmountRupees <= 25;

  // Date intervals across unique dates
  const uniqueDates = [...new Set(uniquePeers.map((p) => p.transactionDate))].sort();
  const intervals: number[] = [];
  for (let i = 1; i < uniqueDates.length; i++) {
    const gap = daysBetween(uniqueDates[i - 1], uniqueDates[i]);
    if (gap > 0) intervals.push(gap);
  }
  const medianIntervalDays = intervals.length > 0 ? median(intervals) : null;

  const weekendCount = uniquePeers.filter(
    (p) => p.dayOfWeek === 0 || p.dayOfWeek === 6
  ).length;
  const weekendRatio = Math.round((weekendCount / uniquePeers.length) * 100) / 100;

  let frequency: PaymentFrequency = "one_time";
  if (uniquePeers.length >= 2) {
    if (medianIntervalDays !== null) {
      if (uniquePeers.length >= 4 && medianIntervalDays <= 1.5 && weekendRatio >= 0.1) {
        frequency = "daily";
      } else if (uniquePeers.length >= 3 && medianIntervalDays <= 2.2 && weekendRatio < 0.15) {
        frequency = "weekday_daily";
      } else if (uniquePeers.length >= 3 && medianIntervalDays <= 3.5) {
        frequency = "several_per_week";
      } else if (medianIntervalDays >= 5 && medianIntervalDays <= 9) {
        frequency = "weekly";
      } else if (medianIntervalDays >= 10 && medianIntervalDays <= 18) {
        frequency = "biweekly";
      } else if (medianIntervalDays >= 24 && medianIntervalDays <= 36) {
        frequency = "monthly";
      } else {
        frequency = "occasional";
      }
    } else {
      frequency = "occasional";
    }
  }

  const knownTimes = uniquePeers
    .map((p) => p.timeOfDayMinutes)
    .filter((t): t is number => t !== null && t !== undefined);

  // Detect bimodal morning + evening commute pattern (avoids averaging 8:40 AM & 6:25 PM into 1:30 PM!)
  const morningCommuteCount = knownTimes.filter((m) => m >= 450 && m <= 630).length; // 7:30 AM - 10:30 AM
  const eveningCommuteCount = knownTimes.filter((m) => m >= 1020 && m <= 1230).length; // 5:00 PM - 8:30 PM
  const isBimodalCommute =
    knownTimes.length >= 2 &&
    morningCommuteCount >= 1 &&
    eveningCommuteCount >= 1 &&
    (morningCommuteCount + eveningCommuteCount) / knownTimes.length >= 0.75;

  const typicalMinutes =
    knownTimes.length > 0 ? Math.round(median(knownTimes)) : tx.timeOfDayMinutes;
  const timeBucket: TimeBucket = isBimodalCommute
    ? "commute"
    : classifyTimeBucket(typicalMinutes);
  const typicalTimeLabel = isBimodalCommute
    ? "morning & evening commute"
    : formatTimeLabel(typicalMinutes, true);

  const dayOfMonth = parseInt(tx.transactionDate.split("-")[2] ?? "1", 10);

  return {
    vpa: tx.vpa,
    merchantName: tx.merchantName,
    direction: tx.direction,
    amountRupees: Math.round(tx.amountPaise) / 100,
    avgAmountRupees,
    minAmountRupees,
    maxAmountRupees,
    isConsistentAmount,
    dayOfWeek: tx.dayOfWeek,
    dayOfWeekName: DAY_NAMES[tx.dayOfWeek] ?? "Unknown",
    dayOfMonth,
    timeOfDayMinutes: tx.timeOfDayMinutes,
    timeOfDayLabel: formatTimeLabel(tx.timeOfDayMinutes, false),
    typicalTimeLabel,
    timeBucket,
    frequency,
    occurrenceCount: uniquePeers.length,
    medianIntervalDays,
    weekendRatio,
    narrationHint: extractNarrationHint(tx.rawText, tx.vpa),
  };
}
