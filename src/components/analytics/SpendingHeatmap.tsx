"use client";

import React, { useState } from "react";
import { Clock } from "lucide-react";
import type { HeatmapCell, SpendingHeatmapReport } from "@/lib/analytics/forecast";
import { formatINR } from "@/lib/categories";
import { SpotlightCard } from "../motion/MotionPrimitives";
import { formatCompactINR } from "../types";

interface SpendingHeatmapProps {
  heatmap: SpendingHeatmapReport;
  onSelectSlot?: (dayOfWeek: number, slotId: string, label: string) => void;
}

function cellToneClasses(intensity: number): string {
  if (intensity <= 0) {
    return "bg-[#F4F4F5] text-[#A1A1AA] border-[#E4E4E7] dark:bg-[#18181B] dark:text-[#3F3F46] dark:border-[#27272A]";
  }
  if (intensity < 0.28) {
    return "bg-[#E4E4E7] text-[#52525B] border-[#D4D4D8] dark:bg-[#27272A] dark:text-[#A1A1AA] dark:border-[#3F3F46]";
  }
  if (intensity < 0.52) {
    return "bg-[#D4D4D8] text-[#27272A] border-[#A1A1AA] dark:bg-[#3F3F46] dark:text-[#D4D4D8] dark:border-[#52525B]";
  }
  if (intensity < 0.78) {
    return "bg-[#71717A] text-white border-[#52525B] dark:bg-[#71717A] dark:text-[#09090B] dark:border-[#A1A1AA]";
  }
  return "bg-[#18181B] text-[#FAFAFA] border-[#09090B] dark:bg-[#FAFAFA] dark:text-[#09090B] dark:border-[#FAFAFA]";
}

export function SpendingHeatmap({
  heatmap,
  onSelectSlot,
}: SpendingHeatmapProps) {
  const [hoveredCell, setHoveredCell] = useState<HeatmapCell | null>(null);

  const cellLookup = new Map<string, HeatmapCell>();
  for (const c of heatmap.cells) {
    cellLookup.set(`${c.dayOrder}:${c.slotId}`, c);
  }

  const activeCell = hoveredCell ?? heatmap.peakSpendCell;

  return (
    <SpotlightCard as="section" className="flex flex-col p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Behavioral Cadence
          </div>
          <h2 className="mt-1 flex items-center gap-2 text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
            <Clock className="h-4 w-4 text-[#71717A]" />
            Day-of-Week &amp; Time-of-Day Spending Heatmap
          </h2>
          <p className="mt-0.5 text-xs text-[#71717A]">
            Reveals peak UPI spending habits across{" "}
            <strong className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
              {heatmap.timedTransactionCount}
            </strong>{" "}
            timestamped transactions
            {heatmap.untimedTransactionCount > 0
              ? ` (${heatmap.untimedTransactionCount} date-only CSV rows excluded)`
              : ""}
          </p>
        </div>

        {/* Monochrome Heat legend */}
        <div className="flex items-center gap-1 text-[10px] text-[#71717A]">
          <span>Low</span>
          <span className="h-3 w-3 rounded border border-[#E4E4E7] bg-[#F4F4F5] dark:border-[#27272A] dark:bg-[#18181B]" />
          <span className="h-3 w-3 rounded bg-[#E4E4E7] dark:bg-[#27272A]" />
          <span className="h-3 w-3 rounded bg-[#D4D4D8] dark:bg-[#3F3F46]" />
          <span className="h-3 w-3 rounded bg-[#71717A]" />
          <span className="h-3 w-3 rounded bg-[#18181B] dark:bg-[#FAFAFA]" />
          <span>Peak</span>
        </div>
      </div>

      {/* Peak Habit Callout Pills */}
      {(heatmap.peakSpendCell || heatmap.mostFrequentCell) && (
        <div className="mt-4 flex flex-wrap gap-2 text-[11px]">
          {heatmap.peakSpendCell && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2.5 py-1 font-medium text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#09090B] dark:bg-[#FAFAFA]" />
              Peak Spend:{" "}
              <strong className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
                {heatmap.peakSpendCell.dayLabel} {heatmap.peakSpendCell.slotLabel}
              </strong>{" "}
              ({formatINR(heatmap.peakSpendCell.totalPaise)})
            </div>
          )}
          {heatmap.mostFrequentCell && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2.5 py-1 font-medium text-[#52525B] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#71717A]" />
              Most Frequent:{" "}
              <strong className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
                {heatmap.mostFrequentCell.dayLabel} {heatmap.mostFrequentCell.slotLabel}
              </strong>{" "}
              ({heatmap.mostFrequentCell.count} txns)
            </div>
          )}
        </div>
      )}

      {/* Matrix */}
      <div className="mt-4 overflow-x-auto">
        <div className="min-w-[420px]">
          {/* Column headers */}
          <div className="grid grid-cols-[44px_repeat(6,minmax(0,1fr))] gap-1.5 pb-1.5 text-center text-[10px] font-medium uppercase tracking-wider text-[#71717A]">
            <div />
            {heatmap.slots.map((slot) => (
              <div key={slot.id} title={slot.rangeLabel}>
                {slot.shortLabel}
              </div>
            ))}
          </div>

          {/* 7 Day Rows */}
          <div className="space-y-1.5">
            {heatmap.days.map((day) => (
              <div
                key={day.dayOrder}
                className="grid grid-cols-[44px_repeat(6,minmax(0,1fr))] items-center gap-1.5"
              >
                <div className="text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                  {day.label}
                </div>
                {heatmap.slots.map((slot) => {
                  const cell = cellLookup.get(`${day.dayOrder}:${slot.id}`);
                  const intensity = cell?.intensity ?? 0;
                  const count = cell?.count ?? 0;
                  const total = cell?.totalPaise ?? 0;
                  const isSelected =
                    hoveredCell?.dayOrder === day.dayOrder &&
                    hoveredCell?.slotId === slot.id;

                  return (
                    <button
                      key={slot.id}
                      type="button"
                      disabled={count === 0}
                      onMouseEnter={() => cell && count > 0 && setHoveredCell(cell)}
                      onMouseLeave={() => setHoveredCell(null)}
                      onClick={() => {
                        if (cell && count > 0 && onSelectSlot) {
                          onSelectSlot(
                            cell.dayOfWeek,
                            cell.slotId,
                            `${cell.dayLabel} · ${slot.shortLabel}`
                          );
                        }
                      }}
                      className={`group flex h-9 flex-col items-center justify-center rounded-md border text-[10px] font-medium tabular-nums transition duration-150 ${cellToneClasses(
                        intensity
                      )} ${
                        count > 0
                          ? "cursor-pointer hover:border-[#09090B] dark:hover:border-[#FAFAFA]"
                          : "cursor-default"
                      } ${isSelected ? "ring-1 ring-[#09090B] dark:ring-[#FAFAFA]" : ""}`}
                      title={
                        count > 0
                          ? `${day.label} ${slot.rangeLabel}: ${formatINR(total)} across ${count} txn(s)`
                          : `${day.label} ${slot.rangeLabel}: No spend`
                      }
                    >
                      {count > 0 ? (
                        <>
                          <span className="leading-tight">{formatCompactINR(total)}</span>
                          <span className="text-[9px] font-normal opacity-80 leading-tight">
                            {count}×
                          </span>
                        </>
                      ) : (
                        <span>·</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Live Cell Inspector Footer */}
      <div className="mt-4 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3.5 py-2.5 text-xs dark:border-[#27272A] dark:bg-[#18181B]">
        {activeCell && activeCell.count > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                {activeCell.dayLabel} · {activeCell.slotLabel}
              </span>
              <span className="ml-2 text-[#71717A]">
                Top:{" "}
                <strong className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
                  {activeCell.topCategory}
                </strong>
                {activeCell.topMerchant ? ` (${activeCell.topMerchant})` : ""}
              </span>
            </div>
            <div className="font-medium text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
              {formatINR(activeCell.totalPaise)} · {activeCell.count} txn
              {activeCell.count === 1 ? "" : "s"} (avg {formatINR(activeCell.avgPaise)})
            </div>
          </div>
        ) : (
          <span className="text-[#71717A]">
            Hover or click any highlighted time slot to inspect spending habits.
          </span>
        )}
      </div>
    </SpotlightCard>
  );
}
