"use client";

import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, PieChart as PieChartIcon } from "lucide-react";
import {
  CATEGORY_META,
  formatINR,
  getGrayscaleChartColor,
  normalizeCategory,
} from "@/lib/categories";
import { AnimatedCompactINR } from "../motion/AnimatedNumber";
import {
  MOTION_EASE,
  PILL_SPRING,
  SpotlightCard,
} from "../motion/MotionPrimitives";
import { formatCompactINR } from "../types";
import { useTheme } from "../ThemeProvider";

interface CategoryRow {
  category: string;
  totalPaise: number;
  count: number;
}

interface CategoryBreakdownChartProps {
  allTimeCategories: CategoryRow[];
  monthCategories: CategoryRow[];
  targetMonthLabel: string;
  onSelectCategory: (category: string) => void;
}

export function CategoryBreakdownChart({
  allTimeCategories,
  monthCategories,
  targetMonthLabel,
  onSelectCategory,
}: CategoryBreakdownChartProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const prefersReducedMotion = useReducedMotion();
  const animEnabled = !prefersReducedMotion;

  const [chartType, setChartType] = useState<"donut" | "bar">("donut");
  const [scope, setScope] = useState<"month" | "all">("all");
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null);

  const sourceRows =
    scope === "month" && monthCategories.length > 0
      ? monthCategories
      : allTimeCategories;

  const totalPaise = sourceRows.reduce((acc, r) => acc + r.totalPaise, 0);

  const data = sourceRows.map((row, idx) => {
    const meta = CATEGORY_META[normalizeCategory(row.category)];
    const pct =
      totalPaise > 0 ? Math.round((row.totalPaise / totalPaise) * 1000) / 10 : 0;
    return {
      category: row.category,
      shortLabel: meta.shortLabel,
      totalPaise: row.totalPaise,
      rupees: Math.round(row.totalPaise / 100),
      count: row.count,
      pct,
      color: getGrayscaleChartColor(idx, isDark),
    };
  });

  const activeDatum = hoveredCategory
    ? data.find((d) => d.category === hoveredCategory) ?? null
    : null;

  const gridColor = isDark ? "#27272A" : "#E4E4E7";
  const axisColor = "#71717A";

  return (
    <SpotlightCard as="section" className="flex flex-col p-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Category Allocation
          </div>
          <h2 className="mt-1 text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
            Interactive Category Breakdown
          </h2>
          <p className="mt-0.5 text-xs text-[#71717A]">
            Click any category to drill into the ledger
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Scope toggle with shared-element layoutId pill */}
          <div className="inline-flex rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] p-0.5 text-[11px] dark:border-[#27272A] dark:bg-[#09090B]">
            {[
              { id: "month" as const, label: targetMonthLabel },
              { id: "all" as const, label: "All Time" },
            ].map((opt) => {
              const active = scope === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScope(opt.id)}
                  className={`relative rounded-md px-2.5 py-1 font-medium transition-colors ${
                    active
                      ? "text-[#09090B] dark:text-[#FAFAFA]"
                      : "text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="category-scope-pill"
                      transition={PILL_SPRING}
                      className="absolute inset-0 rounded-md border border-[#E4E4E7] bg-white dark:border-[#27272A] dark:bg-[#18181B]"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Donut / Bar Toggle with shared-element layoutId pill */}
          <div className="inline-flex rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] p-0.5 dark:border-[#27272A] dark:bg-[#09090B]">
            {[
              { id: "donut" as const, label: "Donut chart view", Icon: PieChartIcon },
              { id: "bar" as const, label: "Bar chart view", Icon: BarChart3 },
            ].map(({ id, label, Icon }) => {
              const active = chartType === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setChartType(id)}
                  aria-label={label}
                  className={`relative rounded-md p-1.5 transition-colors ${
                    active
                      ? "text-[#09090B] dark:text-[#FAFAFA]"
                      : "text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="category-chart-pill"
                      transition={PILL_SPRING}
                      className="absolute inset-0 rounded-md border border-[#E4E4E7] bg-white dark:border-[#27272A] dark:bg-[#18181B]"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-14 text-sm text-[#71717A]">
          No expense data for this range.
        </div>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          {chartType === "donut" ? (
            <motion.div
              key="donut"
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.18, ease: MOTION_EASE }}
              className="mt-5 grid flex-1 grid-cols-1 items-center gap-4 sm:grid-cols-12"
            >
              <div className="relative h-[240px] sm:col-span-6">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data}
                      dataKey="rupees"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={64}
                      outerRadius={96}
                      paddingAngle={2}
                      stroke={isDark ? "#111113" : "#FFFFFF"}
                      strokeWidth={2}
                      isAnimationActive={animEnabled}
                      animationDuration={260}
                      animationEasing="ease-out"
                      onMouseEnter={(_, idx) =>
                        setHoveredCategory(data[idx]?.category ?? null)
                      }
                      onMouseLeave={() => setHoveredCategory(null)}
                      onClick={(_, idx) => {
                        const item = data[idx];
                        if (item) onSelectCategory(item.category);
                      }}
                      style={{ cursor: "pointer" }}
                    >
                      {data.map((entry) => (
                        <Cell
                          key={entry.category}
                          fill={entry.color}
                          fillOpacity={
                            !hoveredCategory || hoveredCategory === entry.category
                              ? 1
                              : 0.3
                          }
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(
                        val: unknown,
                        _name: unknown,
                        props: { payload?: (typeof data)[number] }
                      ) => {
                        const row = props?.payload;
                        if (!row) return [String(val), ""];
                        return [
                          `${formatINR(row.totalPaise)} (${row.pct}% · ${row.count} txns)`,
                          row.category,
                        ];
                      }}
                      contentStyle={{
                        backgroundColor: isDark ? "#111113" : "#FFFFFF",
                        borderColor: isDark ? "#27272A" : "#E4E4E7",
                        borderRadius: "8px",
                        boxShadow: "none",
                        fontSize: "12px",
                        color: isDark ? "#FAFAFA" : "#09090B",
                      }}
                      itemStyle={{
                        color: isDark ? "#FAFAFA" : "#09090B",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>

                {/* Center Donut Metric */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                  <span className="max-w-[110px] truncate text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                    {activeDatum
                      ? activeDatum.shortLabel
                      : scope === "month"
                        ? targetMonthLabel
                        : "Total Outflow"}
                  </span>
                  <span className="mt-0.5 text-lg font-semibold text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                    <AnimatedCompactINR
                      paise={activeDatum ? activeDatum.totalPaise : totalPaise}
                    />
                  </span>
                  {activeDatum && (
                    <span className="text-[11px] font-medium text-[#71717A] tabular-nums">
                      {activeDatum.pct}%
                    </span>
                  )}
                </div>
              </div>

              {/* Interactive Legend List */}
              <div className="max-h-[250px] space-y-1 overflow-y-auto pr-1 sm:col-span-6">
                {data.map((item) => (
                  <button
                    key={item.category}
                    type="button"
                    onMouseEnter={() => setHoveredCategory(item.category)}
                    onMouseLeave={() => setHoveredCategory(null)}
                    onClick={() => onSelectCategory(item.category)}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                      hoveredCategory === item.category
                        ? "bg-[#F4F4F5] dark:bg-[#18181B]"
                        : "hover:bg-[#F4F4F5] dark:hover:bg-[#18181B]"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full border border-[#E4E4E7] dark:border-[#27272A]"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate font-medium text-[#09090B] dark:text-[#FAFAFA]">
                        {item.category}
                      </span>
                    </span>
                    <span className="ml-2 shrink-0 font-medium text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                      {formatINR(item.totalPaise)}{" "}
                      <span className="font-normal text-[#71717A]">({item.pct}%)</span>
                    </span>
                  </button>
                ))}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="bar"
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.18, ease: MOTION_EASE }}
              className="mt-5 h-[260px] w-full"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.slice(0, 8)}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 6, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={gridColor}
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    tick={{ fill: axisColor, fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => formatCompactINR(v * 100)}
                  />
                  <YAxis
                    type="category"
                    dataKey="shortLabel"
                    tick={{ fill: axisColor, fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    width={82}
                  />
                  <Tooltip
                    cursor={{
                      fill: isDark
                        ? "rgba(255,255,255,0.04)"
                        : "rgba(9,9,11,0.04)",
                    }}
                    formatter={(
                      _val: unknown,
                      _name: unknown,
                      props: { payload?: (typeof data)[number] }
                    ) => {
                      const row = props?.payload;
                      if (!row) return ["", ""];
                      return [
                        `${formatINR(row.totalPaise)} (${row.pct}% · ${row.count} txns)`,
                        row.category,
                      ];
                    }}
                    contentStyle={{
                      backgroundColor: isDark ? "#111113" : "#FFFFFF",
                      borderColor: isDark ? "#27272A" : "#E4E4E7",
                      borderRadius: "8px",
                      boxShadow: "none",
                      fontSize: "12px",
                      color: isDark ? "#FAFAFA" : "#09090B",
                    }}
                    itemStyle={{
                      color: isDark ? "#FAFAFA" : "#09090B",
                    }}
                  />
                  <Bar
                    dataKey="rupees"
                    radius={[0, 6, 6, 0]}
                    maxBarSize={22}
                    isAnimationActive={animEnabled}
                    animationDuration={260}
                    animationEasing="ease-out"
                    style={{ cursor: "pointer" }}
                    onClick={(_, idx) => {
                      const item = data[idx];
                      if (item) onSelectCategory(item.category);
                    }}
                  >
                    {data.slice(0, 8).map((entry) => (
                      <Cell key={entry.category} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </SpotlightCard>
  );
}
