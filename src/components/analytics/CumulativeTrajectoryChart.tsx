"use client";

import React from "react";
import { useReducedMotion } from "framer-motion";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity } from "lucide-react";
import type { MonthlyForecastReport, TrajectoryPoint } from "@/lib/analytics/forecast";
import { formatINR } from "@/lib/categories";
import { SpotlightCard } from "../motion/MotionPrimitives";
import { formatCompactINR } from "../types";
import { useTheme } from "../ThemeProvider";

interface CumulativeTrajectoryChartProps {
  forecast: MonthlyForecastReport;
}

interface ChartDatum {
  day: number;
  dateLabel: string;
  actualRupees: number | null;
  forecastRupees: number | null;
  bestCaseRupees: number | null;
  bandBaseRupees: number | null;
  bandSpreadRupees: number | null;
  prevMonthRupees: number;
  budgetRupees: number;
  upcomingBills: string[];
  raw: TrajectoryPoint;
}

function CustomTrajectoryTooltip({
  active,
  payload,
  targetMonthLabel,
  previousMonthLabel,
}: {
  active?: boolean;
  payload?: Array<{ payload: ChartDatum }>;
  targetMonthLabel: string;
  previousMonthLabel: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const d = payload[0].payload;

  return (
    <div className="min-w-[220px] rounded-lg border border-[#E4E4E7] bg-white p-3 text-xs dark:border-[#27272A] dark:bg-[#111113]">
      <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
        {d.dateLabel} (Day {d.day})
      </div>

      <div className="mt-2 space-y-1.5 tabular-nums">
        {d.raw.actualCumulativePaise !== null && (
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[#52525B] dark:text-[#A1A1AA]">
              <span className="h-2 w-2 rounded-full bg-[#09090B] dark:bg-[#FAFAFA]" />
              {targetMonthLabel} Actual
            </span>
            <span className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
              {formatINR(d.raw.actualCumulativePaise)}
            </span>
          </div>
        )}

        {d.raw.forecastExpectedPaise !== null && d.raw.actualCumulativePaise === null && (
          <>
            <div className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-[#52525B] dark:text-[#A1A1AA]">
                <span className="h-2 w-2 rounded-full bg-[#2563EB] dark:bg-[#60A5FA]" />
                Expected Forecast
              </span>
              <span className="font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                {formatINR(d.raw.forecastExpectedPaise)}
              </span>
            </div>
            {d.raw.forecastBestCasePaise !== null && (
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-[#71717A]">
                  <span className="h-2 w-2 rounded-full bg-[#71717A]" />
                  Best-Case
                </span>
                <span className="font-medium text-[#52525B] dark:text-[#A1A1AA]">
                  {formatINR(d.raw.forecastBestCasePaise)}
                </span>
              </div>
            )}
          </>
        )}

        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-[#71717A]">
            <span className="h-2 w-2 rounded-full bg-[#A1A1AA] dark:bg-[#52525B]" />
            {previousMonthLabel} Actual
          </span>
          <span className="font-medium text-[#52525B] dark:text-[#A1A1AA]">
            {formatINR(d.raw.prevMonthCumulativePaise)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[#E4E4E7] pt-1.5 dark:border-[#27272A]">
          <span className="text-[#71717A]">Target Budget</span>
          <span className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
            {formatINR(d.raw.budgetLinePaise)}
          </span>
        </div>
      </div>

      {d.upcomingBills.length > 0 && (
        <div className="mt-2 flex items-center gap-1.5 rounded-md border border-[#E4E4E7] bg-[#F4F4F5] px-2 py-1 text-[11px] text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#D97706] dark:bg-[#FBBF24]" />
          <span>
            Scheduled bill{d.upcomingBills.length > 1 ? "s" : ""}:{" "}
            <strong className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
              {d.upcomingBills.join(", ")}
            </strong>
          </span>
        </div>
      )}
    </div>
  );
}

export function CumulativeTrajectoryChart({
  forecast,
}: CumulativeTrajectoryChartProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const prefersReducedMotion = useReducedMotion();
  const animEnabled = !prefersReducedMotion;

  const chartData: ChartDatum[] = forecast.trajectory.map((pt) => {
    const best =
      pt.forecastBestCasePaise !== null
        ? Math.round(pt.forecastBestCasePaise / 100)
        : null;
    const upper =
      pt.forecastUpperBoundPaise !== null
        ? Math.round(pt.forecastUpperBoundPaise / 100)
        : null;

    return {
      day: pt.day,
      dateLabel: pt.dateLabel,
      actualRupees:
        pt.actualCumulativePaise !== null
          ? Math.round(pt.actualCumulativePaise / 100)
          : null,
      forecastRupees:
        pt.forecastExpectedPaise !== null
          ? Math.round(pt.forecastExpectedPaise / 100)
          : null,
      bestCaseRupees: best,
      bandBaseRupees: best,
      bandSpreadRupees:
        best !== null && upper !== null ? Math.max(0, upper - best) : null,
      prevMonthRupees: Math.round(pt.prevMonthCumulativePaise / 100),
      budgetRupees: Math.round(pt.budgetLinePaise / 100),
      upcomingBills: pt.upcomingBills,
      raw: pt,
    };
  });

  const budgetRupees = Math.round(forecast.monthlyBudgetPaise / 100);
  const gridColor = isDark ? "#27272A" : "#E4E4E7";
  const axisColor = "#71717A";
  const actualColor = isDark ? "#FAFAFA" : "#09090B";
  const forecastAccent = isDark ? "#60A5FA" : "#2563EB";
  const prevMonthColor = isDark ? "#52525B" : "#A1A1AA";
  const bandFill = isDark ? "#3F3F46" : "#D4D4D8";

  return (
    <SpotlightCard as="section" className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Spend Trajectory
          </div>
          <h2 className="mt-1 flex items-center gap-2 text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
            <Activity className="h-4 w-4 text-[#71717A]" />
            Cumulative Daily Spend Trajectory
          </h2>
          <p className="mt-0.5 text-xs text-[#71717A]">
            {forecast.targetMonthLabel} actual + forecasted curve vs.{" "}
            {forecast.previousMonthLabel} and monthly budget target
            {forecast.budgetCrossDay
              ? ` · projected to cross budget on Day ${forecast.budgetCrossDay}`
              : " · projected to stay under budget"}
          </p>
        </div>

        {/* Clean Legend */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#71717A]">
          <span className="inline-flex items-center gap-1.5 text-[#09090B] dark:text-[#FAFAFA]">
            <span className="h-2 w-2 rounded-full bg-[#09090B] dark:bg-[#FAFAFA]" />
            Actual ({forecast.targetMonthLabel})
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#2563EB] dark:text-[#60A5FA]">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-[#2563EB] dark:border-[#60A5FA]" />
            Forecast
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dotted border-[#71717A]" />
            Best-Case
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-[#A1A1AA] dark:bg-[#52525B]" />
            {forecast.previousMonthLabel}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t border-dashed border-[#71717A]" />
            Budget
          </span>
        </div>
      </div>

      <div className="mt-6 h-[310px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            margin={{ top: 12, right: 16, left: 4, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
            <XAxis
              dataKey="day"
              tick={{ fill: axisColor, fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: gridColor }}
              tickFormatter={(d) =>
                d === 1 || d % 5 === 0 || d === forecast.totalDaysInMonth ? `${d}` : ""
              }
            />
            <YAxis
              tick={{ fill: axisColor, fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={56}
              tickFormatter={(v) => formatCompactINR(v * 100)}
            />
            <Tooltip
              content={
                <CustomTrajectoryTooltip
                  targetMonthLabel={forecast.targetMonthLabel}
                  previousMonthLabel={forecast.previousMonthLabel}
                />
              }
            />

            {/* Target Budget Horizontal Line */}
            <ReferenceLine
              y={budgetRupees}
              stroke="#71717A"
              strokeDasharray="4 4"
              strokeWidth={1.25}
              label={{
                value: `Budget ${formatCompactINR(forecast.monthlyBudgetPaise)}`,
                position: "insideTopRight",
                fill: "#71717A",
                fontSize: 11,
                fontWeight: 500,
              }}
            />

            {/* Active As-Of Day Vertical Line */}
            {forecast.daysRemaining > 0 && (
              <ReferenceLine
                x={forecast.asOfDay}
                stroke={isDark ? "#3F3F46" : "#D4D4D8"}
                strokeDasharray="3 3"
                label={{
                  value: `Day ${forecast.asOfDay}`,
                  position: "top",
                  fill: axisColor,
                  fontSize: 10,
                }}
              />
            )}

            {/* Flat Monochrome Confidence Band */}
            <Area
              type="monotone"
              dataKey="bandBaseRupees"
              stackId="confBand"
              stroke="none"
              fill="transparent"
              isAnimationActive={false}
              connectNulls={false}
            />
            <Area
              type="monotone"
              dataKey="bandSpreadRupees"
              stackId="confBand"
              stroke="none"
              fill={bandFill}
              fillOpacity={isDark ? 0.25 : 0.2}
              isAnimationActive={animEnabled}
              animationDuration={280}
              animationEasing="ease-out"
              connectNulls={false}
            />

            {/* Previous Month Cumulative Curve */}
            <Line
              type="monotone"
              dataKey="prevMonthRupees"
              stroke={prevMonthColor}
              strokeWidth={1.75}
              dot={false}
              isAnimationActive={animEnabled}
              animationDuration={280}
              animationEasing="ease-out"
              name={forecast.previousMonthLabel}
            />

            {/* Current Month Actual Curve */}
            <Area
              type="monotone"
              dataKey="actualRupees"
              stroke={actualColor}
              strokeWidth={2.25}
              fill={actualColor}
              fillOpacity={0.05}
              dot={{ r: 2, fill: actualColor, strokeWidth: 0 }}
              activeDot={{ r: 4.5, fill: actualColor }}
              isAnimationActive={animEnabled}
              animationDuration={280}
              animationEasing="ease-out"
              connectNulls={false}
            />

            {/* Best-Case Forecast Curve */}
            <Line
              type="monotone"
              dataKey="bestCaseRupees"
              stroke="#71717A"
              strokeWidth={1.5}
              strokeDasharray="2 4"
              dot={false}
              isAnimationActive={animEnabled}
              animationDuration={280}
              animationEasing="ease-out"
              connectNulls={false}
            />

            {/* Expected Forecast Curve — Sole #60A5FA / #2563EB Accent */}
            <Line
              type="monotone"
              dataKey="forecastRupees"
              stroke={forecastAccent}
              strokeWidth={2.5}
              strokeDasharray="6 4"
              dot={false}
              activeDot={{ r: 5, fill: forecastAccent }}
              isAnimationActive={animEnabled}
              animationDuration={280}
              animationEasing="ease-out"
              connectNulls={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </SpotlightCard>
  );
}
