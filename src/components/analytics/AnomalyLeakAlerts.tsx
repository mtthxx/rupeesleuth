"use client";

import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  Flame,
  Info,
  Scissors,
  TrendingUp,
} from "lucide-react";
import type { InsightAlert } from "@/lib/analytics/insights";
import {
  SpotlightCard,
  StaggerContainer,
  StaggerItem,
} from "../motion/MotionPrimitives";

interface AnomalyLeakAlertsProps {
  alerts: InsightAlert[];
  compact?: boolean;
  onAlertAction: (alert: InsightAlert) => void;
}

function severityMeta(severity: InsightAlert["severity"]) {
  switch (severity) {
    case "critical":
      return {
        dot: "bg-[#DC2626] dark:bg-[#F87171]",
        metricText: "text-[#DC2626] dark:text-[#F87171]",
      };
    case "warning":
      return {
        dot: "bg-[#D97706] dark:bg-[#FBBF24]",
        metricText: "text-[#D97706] dark:text-[#FBBF24]",
      };
    case "tip":
      return {
        dot: "bg-[#059669] dark:bg-[#34D399]",
        metricText: "text-[#059669] dark:text-[#34D399]",
      };
    default:
      return {
        dot: "bg-[#71717A]",
        metricText: "text-[#52525B] dark:text-[#A1A1AA]",
      };
  }
}

function alertIcon(type: InsightAlert["type"]) {
  switch (type) {
    case "micro_spend_leak":
      return Flame;
    case "spending_spike":
      return AlertTriangle;
    case "category_surge":
      return TrendingUp;
    case "split_suggestion":
      return Scissors;
    case "recurring_load":
      return BellRing;
    default:
      return Info;
  }
}

export function AnomalyLeakAlerts({
  alerts,
  compact = false,
  onAlertAction,
}: AnomalyLeakAlertsProps) {
  if (alerts.length === 0) {
    return (
      <SpotlightCard as="section" className="p-6 text-xs">
        <div className="flex items-center gap-2 font-semibold text-[#09090B] dark:text-[#FAFAFA]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#059669] dark:bg-[#34D399]" />
          No Spending Anomalies or Micro-Spend Leaks Detected
        </div>
        <p className="mt-1.5 text-[#71717A]">
          Your recent UPI spending pace is steady and within historical baselines.
        </p>
      </SpotlightCard>
    );
  }

  const visibleAlerts = compact ? alerts.slice(0, 3) : alerts;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BellRing className="h-3.5 w-3.5 text-[#71717A]" />
          <h2 className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Anomaly &amp; Leak Alerts
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2 py-0.5 text-[11px] font-medium text-[#52525B] tabular-nums dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#D97706] dark:bg-[#FBBF24]" />
            {alerts.length} active
          </span>
        </div>
        <span className="text-xs text-[#71717A]">
          Auto-scanned for micro-spend leaks, unusual spikes, and forecast skew
        </span>
      </div>

      <StaggerContainer
        className={`grid grid-cols-1 gap-4 ${
          compact ? "md:grid-cols-3" : "md:grid-cols-2 xl:grid-cols-3"
        }`}
      >
        {visibleAlerts.map((alert) => {
          const meta = severityMeta(alert.severity);
          const Icon = alertIcon(alert.type);

          return (
            <StaggerItem key={alert.id} className="h-full">
              <SpotlightCard
                data-testid={`insight-alert-${alert.type}`}
                className="flex h-full flex-col justify-between p-6"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dot}`} />
                      <Icon className="h-3.5 w-3.5 shrink-0 text-[#71717A]" />
                      <span className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                        {alert.title}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums dark:border-[#27272A] dark:bg-[#18181B] ${meta.metricText}`}
                    >
                      {alert.metricBadge}
                    </span>
                  </div>

                  <p className="mt-3 text-sm font-semibold leading-snug text-[#09090B] dark:text-[#FAFAFA]">
                    {alert.headline}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#71717A]">
                    {alert.detail}
                  </p>
                </div>

                <div className="mt-4 border-t border-[#E4E4E7] pt-3 dark:border-[#27272A]">
                  <button
                    type="button"
                    onClick={() => onAlertAction(alert)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#09090B] transition-colors hover:text-[#52525B] dark:text-[#FAFAFA] dark:hover:text-[#A1A1AA]"
                  >
                    {alert.actionLabel}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </SpotlightCard>
            </StaggerItem>
          );
        })}
      </StaggerContainer>
    </section>
  );
}
