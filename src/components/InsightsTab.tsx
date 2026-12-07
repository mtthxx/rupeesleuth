"use client";

import React, { useState } from "react";
import type { InsightAlert } from "@/lib/analytics/insights";
import { StaggerContainer, StaggerItem } from "./motion/MotionPrimitives";
import { AnomalyLeakAlerts } from "./analytics/AnomalyLeakAlerts";
import { SubscriptionsBillsWidget } from "./analytics/SubscriptionsBillsWidget";
import { WhatIfSimulator } from "./analytics/WhatIfSimulator";
import type { AnalyticsDTO } from "./types";

interface InsightsTabProps {
  analytics: AnalyticsDTO;
  onAlertAction: (alert: InsightAlert) => void;
  onFilterByVpa: (vpa: string) => void;
}

export function InsightsTab({
  analytics,
  onAlertAction,
  onFilterByVpa,
}: InsightsTabProps) {
  const [disabledSubscriptionKeys, setDisabledSubscriptionKeys] = useState<string[]>([]);
  const [categoryReductionsPct, setCategoryReductionsPct] = useState<
    Record<string, number>
  >({});

  function toggleSubscription(entityKey: string) {
    setDisabledSubscriptionKeys((prev) =>
      prev.includes(entityKey)
        ? prev.filter((k) => k !== entityKey)
        : [...prev, entityKey]
    );
  }

  function handleChangeCategoryReduction(category: string, pct: number) {
    setCategoryReductionsPct((prev) => ({
      ...prev,
      [category]: pct,
    }));
  }

  function handleApplyPreset(preset: "subscriptions" | "dining_snacks" | "reset") {
    if (preset === "reset") {
      setDisabledSubscriptionKeys([]);
      setCategoryReductionsPct({});
      return;
    }
    if (preset === "subscriptions") {
      const subKeys = analytics.recurring.items
        .filter((i) => i.kind === "subscription")
        .map((i) => i.entityKey);
      setDisabledSubscriptionKeys(subKeys);
      return;
    }
    if (preset === "dining_snacks") {
      setCategoryReductionsPct((prev) => ({
        ...prev,
        "Food & Dining": 30,
        "Morning Tea/Snacks": 30,
      }));
    }
  }

  function handleSimulateDisableFromWidget(entityKey: string) {
    setDisabledSubscriptionKeys((prev) =>
      prev.includes(entityKey) ? prev : [...prev, entityKey]
    );
    document
      .getElementById("what-if-simulator")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <StaggerContainer className="space-y-6">
      <StaggerItem>
        <AnomalyLeakAlerts
          alerts={analytics.alerts}
          onAlertAction={(alert) => {
            if (alert.actionTarget === "simulator") {
              document
                .getElementById("what-if-simulator")
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
            } else {
              onAlertAction(alert);
            }
          }}
        />
      </StaggerItem>

      <StaggerItem>
        <SubscriptionsBillsWidget
          recurring={analytics.recurring}
          onSimulateDisable={handleSimulateDisableFromWidget}
          onFilterByVpa={onFilterByVpa}
        />
      </StaggerItem>

      <StaggerItem>
        <WhatIfSimulator
          forecast={analytics.forecast}
          subscriptions={analytics.recurring.items}
          disabledSubscriptionKeys={disabledSubscriptionKeys}
          categoryReductionsPct={categoryReductionsPct}
          onToggleSubscription={toggleSubscription}
          onChangeCategoryReduction={handleChangeCategoryReduction}
          onApplyPreset={handleApplyPreset}
        />
      </StaggerItem>
    </StaggerContainer>
  );
}
