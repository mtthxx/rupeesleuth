import { z } from "zod";
import { EXPENSE_CATEGORIES, normalizeCategory } from "@/lib/categories";
import type { BehavioralPattern, LlmClassificationOutput, LlmClassifierFn } from "./types";

const llmResponseSchema = z.object({
  category: z.string(),
  subCategory: z.string().nullable().optional(),
  confidence: z.number().min(0).max(1),
  reasoningBadge: z.string().min(5).max(180),
});

function formatRupeesCompact(val: number): string {
  const rounded = Math.round(val);
  return `₹${new Intl.NumberFormat("en-IN").format(rounded)}`;
}

function frequencyLabel(freq: BehavioralPattern["frequency"]): string {
  switch (freq) {
    case "daily":
      return "daily";
    case "weekday_daily":
      return "weekday";
    case "several_per_week":
      return "frequent";
    case "weekly":
      return "weekly";
    case "biweekly":
      return "bi-weekly";
    case "monthly":
      return "monthly";
    case "occasional":
      return "recurring";
    case "one_time":
      return "one-time";
  }
}

export function buildDetectivePrompt(pattern: BehavioralPattern): string {
  return `You are Expense Detective, an Indian personal finance classifier specializing in unlabeled or personal-name UPI transfers.
Analyze the following behavioral signals and infer the single most likely expense category.

Allowed categories (pick EXACTLY one):
${EXPENSE_CATEGORIES.map((c) => `- ${c}`).join("\n")}

Transaction behavioral profile:
- VPA / UPI ID: ${pattern.vpa ?? "unknown"}
- Extracted Name: ${pattern.merchantName ?? "unknown"}
- Direction: ${pattern.direction}
- Current Amount: ₹${pattern.amountRupees}
- Average Amount: ₹${pattern.avgAmountRupees} (range ₹${pattern.minAmountRupees}–₹${pattern.maxAmountRupees}, consistent=${pattern.isConsistentAmount})
- Day of Week: ${pattern.dayOfWeekName} (weekendRatio=${pattern.weekendRatio})
- Day of Month: ${pattern.dayOfMonth}
- Time of Day: ${pattern.timeOfDayLabel ?? "unknown"} (typical=${pattern.typicalTimeLabel ?? "unknown"}, bucket=${pattern.timeBucket})
- Payment Frequency: ${pattern.frequency} (occurrences=${pattern.occurrenceCount}, medianIntervalDays=${pattern.medianIntervalDays ?? "N/A"})
- Contextual Hints: ${pattern.narrationHint ?? "none"}

Return ONLY valid JSON with keys:
{
  "category": "<one of the allowed categories>",
  "subCategory": "<concise 2-4 word label like 'Morning Chai/Snacks', 'Domestic Help', 'Auto Commute'>",
  "confidence": <number between 0.35 and 0.95>,
  "reasoningBadge": "Inferred: <Short Label> based on <₹amount> <frequency> <time/day> pattern"
}`;
}

async function callGeminiClassifier(
  pattern: BehavioralPattern,
  apiKey: string
): Promise<LlmClassificationOutput> {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: buildDetectivePrompt(pattern) }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    }),
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(`Gemini API HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Empty Gemini response");

  const parsed = llmResponseSchema.parse(JSON.parse(text));
  return {
    category: normalizeCategory(parsed.category),
    subCategory: parsed.subCategory ?? null,
    confidence: Math.round(parsed.confidence * 100) / 100,
    reasoningBadge: parsed.reasoningBadge,
    model,
  };
}

async function callOpenAiClassifier(
  pattern: BehavioralPattern,
  apiKey: string
): Promise<LlmClassificationOutput> {
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: "You are Expense Detective. Always output strict JSON.",
        },
        { role: "user", content: buildDetectivePrompt(pattern) },
      ],
    }),
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(`OpenAI API HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error("Empty OpenAI response");

  const parsed = llmResponseSchema.parse(JSON.parse(text));
  return {
    category: normalizeCategory(parsed.category),
    subCategory: parsed.subCategory ?? null,
    confidence: Math.round(parsed.confidence * 100) / 100,
    reasoningBadge: parsed.reasoningBadge,
    model,
  };
}

/**
 * Deterministic behavioral pattern classifier used when no external LLM key is
 * configured or as a reliable fallback. Evaluates VPA semantic clues, amount band,
 * time of day, day of week, day of month, and payment frequency.
 */
export async function heuristicBehavioralClassifier(
  pattern: BehavioralPattern
): Promise<LlmClassificationOutput> {
  const amt = pattern.avgAmountRupees;
  const amtText = formatRupeesCompact(amt);
  const freqText = frequencyLabel(pattern.frequency);
  const timeText = pattern.typicalTimeLabel ?? pattern.timeOfDayLabel;
  const hints = (pattern.narrationHint ?? "").toLowerCase();
  const isRecurring = pattern.occurrenceCount >= 2;
  const isDailyish =
    pattern.frequency === "daily" ||
    pattern.frequency === "weekday_daily" ||
    pattern.frequency === "several_per_week";

  if (pattern.direction === "credit") {
    return {
      category: "Personal Transfers",
      subCategory: "Incoming P2P Transfer",
      confidence: 0.68,
      reasoningBadge: `Inferred: Incoming Personal Transfer (${amtText} ${freqText} credit from ${pattern.merchantName || pattern.vpa || "contact"})`,
      model: "detective-heuristic-v1",
    };
  }

  // 1. Morning/Evening Tea / Chai / Snacks pattern (e.g. ₹10-₹80 daily/frequent morning or evening)
  const hasChaiHint = /\b(chai|tea|coffee|tapri|snack|bakery|samosa)\b/.test(hints);
  if (
    (hasChaiHint && amt <= 180) ||
    (amt >= 10 &&
      amt <= 80 &&
      isDailyish &&
      (pattern.timeBucket === "morning" ||
        pattern.timeBucket === "evening" ||
        pattern.timeBucket === "afternoon"))
  ) {
    const timeClause = timeText ? `${timeText} ` : "";
    const confidence = hasChaiHint ? 0.92 : isDailyish ? 0.89 : 0.76;
    const isEvening = pattern.timeBucket === "evening" || pattern.timeBucket === "afternoon";
    const label = isEvening ? "Evening Tea/Snacks" : "Morning Tea/Snacks";
    return {
      category: "Morning Tea/Snacks",
      subCategory: isEvening ? "Evening Chai/Snacks" : "Morning Tea/Snacks",
      confidence,
      reasoningBadge: `Inferred: ${label} based on ${amtText} ${freqText} ${timeClause}pattern`,
      model: "detective-heuristic-v1",
    };
  }

  // 2. Early-morning Milk / Dairy / Water Can delivery
  const hasDairyHint = /\b(milk|dairy|doodh|water|bisleri|newspaper)\b/.test(hints);
  if (
    (hasDairyHint && amt <= 350) ||
    (amt >= 25 && amt <= 140 && isDailyish && pattern.timeBucket === "early_morning")
  ) {
    const timeClause = timeText ? `${timeText} ` : "early-morning ";
    return {
      category: "Groceries & Essentials",
      subCategory: hasDairyHint && hints.includes("water") ? "Drinking Water Delivery" : "Daily Milk / Dairy",
      confidence: hasDairyHint ? 0.91 : 0.85,
      reasoningBadge: `Inferred: Daily Milk/Dairy based on ${amtText} ${freqText} ${timeClause}pattern`,
      model: "detective-heuristic-v1",
    };
  }

  // 3. Monthly House Rent & Domestic Help (Maid / Cook / Maintenance) on 1st-10th of month
  const hasRentHint = /\b(rent|landlord|flat|maintenance|society)\b/.test(hints);
  const hasHelpHint = /\b(maid|cook|didi|househelp|cleaning)\b/.test(hints);

  if (hasRentHint || (amt >= 8000 && amt <= 85000 && (pattern.frequency === "monthly" || pattern.dayOfMonth <= 7))) {
    const isStartOfMonth = pattern.dayOfMonth <= 7;
    return {
      category: "Rent & Housing",
      subCategory: "Monthly Rent",
      confidence: hasRentHint ? 0.93 : pattern.frequency === "monthly" ? 0.91 : 0.74,
      reasoningBadge: `Inferred: Monthly Rent based on ${amtText} ${
        pattern.frequency === "monthly" ? "monthly" : "1st-week"
      }${isStartOfMonth ? " start-of-month" : ""} pattern`,
      model: "detective-heuristic-v1",
    };
  }

  if (
    hasHelpHint ||
    (amt >= 1500 &&
      amt <= 7500 &&
      pattern.isConsistentAmount &&
      (pattern.frequency === "monthly" || (isRecurring && pattern.dayOfMonth <= 7)))
  ) {
    return {
      category: "Rent & Housing",
      subCategory: "Domestic Help / Maid",
      confidence: hasHelpHint ? 0.92 : 0.84,
      reasoningBadge: `Inferred: Domestic Help/Maid based on ${amtText} ${freqText} ${
        pattern.dayOfMonth <= 7 ? "1st-week" : "fixed-amount"
      } pattern`,
      model: "detective-heuristic-v1",
    };
  }

  // 4. Local Auto / Commute / Driver / Parking
  const hasCommuteHint = /\b(auto|rickshaw|cab|driver|parking|petrol)\b/.test(hints);
  if (
    hasCommuteHint ||
    (amt >= 35 &&
      amt <= 260 &&
      (pattern.timeBucket === "commute" ||
        ((pattern.frequency === "weekday_daily" || (isDailyish && pattern.weekendRatio < 0.2)) &&
          (pattern.timeBucket === "morning" || pattern.timeBucket === "evening"))))
  ) {
    const timeClause = timeText ? `${timeText} ` : "commute-hour ";
    return {
      category: "Commute & Transport",
      subCategory: "Auto / Local Commute",
      confidence: hasCommuteHint ? 0.9 : pattern.timeBucket === "commute" ? 0.86 : 0.82,
      reasoningBadge: `Inferred: Local Auto/Commute based on ${amtText} ${freqText} ${timeClause}pattern`,
      model: "detective-heuristic-v1",
    };
  }

  // 5. Weekday Office Lunch / Tiffin / Mess / Canteen
  const hasFoodHint = /\b(lunch|tiffin|mess|canteen|dabba|kitchen|dhaba|biryani)\b/.test(hints);
  if (
    hasFoodHint ||
    (amt >= 60 &&
      amt <= 420 &&
      pattern.timeBucket === "lunch" &&
      (isRecurring || pattern.dayOfWeek >= 1 && pattern.dayOfWeek <= 5))
  ) {
    const timeClause = timeText ? `${timeText} ` : "lunch-hour ";
    return {
      category: "Food & Dining",
      subCategory: isRecurring ? "Weekday Lunch / Tiffin" : "Quick Lunch",
      confidence: hasFoodHint ? 0.91 : isRecurring ? 0.83 : 0.68,
      reasoningBadge: `Inferred: Office Lunch/Tiffin based on ${amtText} ${
        isRecurring ? freqText : pattern.dayOfWeekName
      } ${timeClause}pattern`,
      model: "detective-heuristic-v1",
    };
  }

  // 6. Local Kirana / Vegetables / Sabziwala / Fruit Vendor
  const hasGroceryHint = /\b(sabzi|veg|fruit|kirana|store|mart|provision)\b/.test(hints);
  if (
    hasGroceryHint ||
    (amt >= 120 &&
      amt <= 1200 &&
      ((pattern.frequency === "weekly" && pattern.weekendRatio >= 0.5) ||
        (pattern.weekendRatio >= 0.6 &&
          (pattern.timeBucket === "morning" || pattern.timeBucket === "early_morning"))))
  ) {
    const dayClause = pattern.weekendRatio >= 0.5 ? "weekend" : pattern.dayOfWeekName;
    return {
      category: "Groceries & Essentials",
      subCategory: hasGroceryHint ? "Local Kirana / Produce" : "Weekly Groceries",
      confidence: hasGroceryHint ? 0.89 : 0.78,
      reasoningBadge: `Inferred: Local Kirana/Produce based on ${amtText} ${freqText} ${dayClause} pattern`,
      model: "detective-heuristic-v1",
    };
  }

  // 7. Health / Pharmacy / Clinic / Gym hints
  if (/\b(doctor|clinic|medical|pharma|chemist|gym|yoga)\b/.test(hints)) {
    return {
      category: "Health & Wellness",
      subCategory: /\b(gym|yoga)\b/.test(hints) ? "Fitness" : "Medical / Pharmacy",
      confidence: 0.87,
      reasoningBadge: `Inferred: Health & Wellness based on ${amtText} payment and "${pattern.narrationHint}" signal`,
      model: "detective-heuristic-v1",
    };
  }

  // 8. Laundry / Salon / Personal Care / Misc household services
  if (/\b(laundry|iron|press|salon|barber|haircut)\b/.test(hints)) {
    return {
      category: "Bills & Utilities",
      subCategory: /\b(laundry|iron|press)\b/.test(hints) ? "Laundry & Ironing" : "Personal Care",
      confidence: 0.84,
      reasoningBadge: `Inferred: Household Service based on ${amtText} ${freqText} "${pattern.narrationHint}" signal`,
      model: "detective-heuristic-v1",
    };
  }

  // 9. Small one-off morning/evening spot purchase (₹15-₹90)
  if (amt >= 15 && amt <= 90 && (pattern.timeBucket === "morning" || pattern.timeBucket === "evening")) {
    const timeClause = timeText ? `${timeText} ` : "";
    return {
      category: "Morning Tea/Snacks",
      subCategory: "Quick Snacks / Tea",
      confidence: 0.66,
      reasoningBadge: `Inferred: Tea/Snacks based on small ${amtText} ${timeClause}${pattern.dayOfWeekName} UPI payment`,
      model: "detective-heuristic-v1",
    };
  }

  // 10. Weekend dinner / outing with restaurant-like amounts (₹400-₹2500 at dinner)
  if (
    amt >= 350 &&
    amt <= 2800 &&
    pattern.timeBucket === "dinner" &&
    (pattern.dayOfWeek === 5 || pattern.dayOfWeek === 6 || pattern.dayOfWeek === 0)
  ) {
    return {
      category: "Food & Dining",
      subCategory: "Weekend Dinner / Outing",
      confidence: 0.64,
      reasoningBadge: `Inferred: Weekend Dining based on ${amtText} ${pattern.dayOfWeekName} ${timeText ?? "evening"} payment`,
      model: "detective-heuristic-v1",
    };
  }

  // 11. Default fallback: Personal P2P Transfer (low-medium confidence, encouraging user verification)
  const timeClause = timeText ? ` at ${timeText}` : "";
  return {
    category: "Personal Transfers",
    subCategory: /\b(split|trip)\b/.test(hints) ? "Bill Split" : "P2P Transfer",
    confidence: isRecurring ? 0.62 : 0.54,
    reasoningBadge: `Inferred: Personal Transfer based on ${freqText} ${amtText} ${pattern.dayOfWeekName}${timeClause} P2P pattern`,
    model: "detective-heuristic-v1",
  };
}

/**
 * Default Stage 3 classifier: tries Gemini if GEMINI_API_KEY is set,
 * then OpenAI if OPENAI_API_KEY is set, falling back safely to the built-in
 * behavioral pattern detective engine.
 */
export const defaultLlmClassifier: LlmClassifierFn = async (
  pattern: BehavioralPattern
): Promise<LlmClassificationOutput> => {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    try {
      return await callGeminiClassifier(pattern, geminiKey);
    } catch (err) {
      console.warn("[ExpenseDetective] Gemini API failed, falling back to behavioral engine:", err);
    }
  }

  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  if (openAiKey) {
    try {
      return await callOpenAiClassifier(pattern, openAiKey);
    } catch (err) {
      console.warn("[ExpenseDetective] OpenAI API failed, falling back to behavioral engine:", err);
    }
  }

  return heuristicBehavioralClassifier(pattern);
};
