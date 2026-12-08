// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DockApp } from "../shared/contracts";
import { AppTile } from "../client/components/AppTile";

const app: DockApp = {
  id: "app-1",
  technicalName: "home-assistant",
  displayName: "Home Assistant",
  image: "ghcr.io/home-assistant/home-assistant",
  icon: null,
  status: "online",
  localUrl: "http://home-assistant.local",
  localUrlOverride: null,
  externalUrl: null,
  externalUrlOverride: null,
  visible: true,
  personalProject: false,
  widgetEnabled: false,
  widgetSize: "standard",
  widgetShowSummary: true,
  widgetShowMetrics: true,
  widgetShowInfrastructure: true,
  widgetShowProgress: true,
  widgetShowSparkline: true,
  widgetChartMetric: "auto",
  widgetChartType: "line",
  widgetChartSamples: 20,
  widgetShowLegend: true,
  widgetMetricStyles: {},
  widgetStatLimit: 6,
  widgetOrder: 0,
  widgetMetricOrder: [],
  widgetHiddenMetrics: [],
  widgetPrimaryMetric: null,
  widgetCustomLabel: null,
  widgetWarningMetric: "cpu",
  widgetWarningDirection: "above",
  widgetWarningThreshold: null,
  widgetRefreshIntervalMs: 30_000,
  categoryId: null,
  sortOrder: 0,
  detectionSource: "test",
  lastChecked: null,
  discoveredAt: null,
  isNew: false,
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("app status inventory timestamp", () => {
  it("shows the age of an old inventory snapshot and keeps the app status label", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-23T10:00:00.000Z"));

    render(
      <AppTile
        app={{ ...app, lastChecked: "2026-09-23T06:00:00.000Z" }}
        externalAccess={false}
        showStatus
        index={0}
        categoryName="Automatisering"
      />,
    );

    expect(screen.getByText("Online")).toBeInTheDocument();
    const timestamp = screen.getByText(/Verouderd/);
    expect(timestamp).toHaveAttribute("datetime", "2026-09-23T06:00:00.000Z");
    expect(timestamp.parentElement).toHaveAttribute(
      "title",
      expect.stringContaining("4 uur geleden"),
    );
  });

  it("shows when the inventory check time is unavailable without changing offline status", () => {
    render(
      <AppTile
        app={{ ...app, status: "offline", lastChecked: null }}
        externalAccess={false}
        showStatus
        index={0}
        categoryName="Automatisering"
      />,
    );

    expect(screen.getByText("Offline")).toBeInTheDocument();
    expect(screen.getByText(/Tijd onbekend/)).toBeInTheDocument();
    expect(
      screen.getByTitle(
        "Tijdstip van de laatste inventarisstatus is onbekend.",
      ),
    ).toBeInTheDocument();
  });
});
