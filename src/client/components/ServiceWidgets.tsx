import { Activity, Check, RefreshCw, Settings2 } from "lucide-react";
import { useState } from "react";
import type { DashboardPayload, WidgetSize } from "../../shared/contracts";
import { api } from "../api";
import { ServiceWidget } from "./ServiceWidget";
import { ServerWidget } from "./ServerWidget";
import { WidgetEditToolbar } from "./WidgetEditToolbar";

interface ServiceWidgetsProps {
  data: DashboardPayload;
  syncing: boolean;
  onSync: () => Promise<void>;
}

export function ServiceWidgets({ data, syncing, onSync }: ServiceWidgetsProps) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const apps = data.apps
    .filter((app) => app.widgetEnabled)
    .sort(
      (left, right) =>
        left.widgetOrder - right.widgetOrder ||
        left.displayName.localeCompare(right.displayName),
    );
  const showServer = data.preferences.showServerWidget;
  if (apps.length === 0 && !showServer) return null;
  const items: Array<
    | {
        kind: "server";
        id: "server";
        order: number;
        size: WidgetSize;
        label: string;
      }
    | {
        kind: "app";
        id: string;
        order: number;
        size: WidgetSize;
        label: string;
      }
  > = [
    ...(showServer
      ? [
          {
            kind: "server" as const,
            id: "server" as const,
            order: data.preferences.serverWidgetOrder,
            size: data.preferences.serverWidgetSize,
            label: "Unraid server",
          },
        ]
      : []),
    ...apps.map((app) => ({
      kind: "app" as const,
      id: app.id,
      order: app.widgetOrder,
      size: app.widgetSize,
      label: app.displayName,
    })),
  ].sort(
    (left, right) =>
      left.order - right.order || left.label.localeCompare(right.label),
  );

  const perform = async (action: () => Promise<unknown>) => {
    setSaving(true);
    try {
      await action();
      await onSync();
      setEditError(null);
    } catch (error) {
      setEditError(
        error instanceof Error
          ? error.message
          : "De indelingswijziging kon niet worden opgeslagen",
      );
    } finally {
      setSaving(false);
    }
  };

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (!items[target]) return;
    const reordered = [...items];
    [reordered[index], reordered[target]] = [
      reordered[target]!,
      reordered[index]!,
    ];
    void perform(() =>
      api.updateWidgetLayout({
        items: reordered.map((item, position) => ({
          id: item.id,
          kind: item.kind,
          order: position * 10,
        })),
      }),
    );
  };

  return (
    <section className="widgets-section" aria-labelledby="widgets-heading">
      <header>
        <div>
          <p className="section-kicker">LIVE UIT JE DOCKER-OMGEVING</p>
          <h2 id="widgets-heading">
            <Activity size={18} /> Servicepanelen
          </h2>
        </div>
        <div className="widgets-actions">
          <button
            className={editing ? "widgets-edit active" : "widgets-edit"}
            onClick={() => setEditing((value) => !value)}
            aria-pressed={editing}
          >
            {editing ? <Check size={13} /> : <Settings2 size={13} />}
            {editing ? "Klaar" : "Indeling bewerken"}
          </button>
          <button
            className="widgets-refresh"
            onClick={() => void onSync()}
            disabled={syncing}
          >
            <RefreshCw size={13} className={syncing ? "spin" : ""} />
            {syncing
              ? "Vernieuwen"
              : items.length === 1
                ? "1 livepaneel"
                : `${items.length} livepanelen`}
          </button>
        </div>
      </header>
      {editError && (
        <p className="widget-edit-error" role="alert">
          {editError}
        </p>
      )}
      <div className={editing ? "widgets-grid editing" : "widgets-grid"}>
        {items.map((item, index) => {
          const app =
            item.kind === "app"
              ? apps.find((candidate) => candidate.id === item.id)
              : undefined;
          return (
            <div
              className={`widget-shell widget-size-${item.size}`}
              data-widget-size={item.size}
              key={`${item.kind}-${item.id}`}
            >
              {editing && (
                <WidgetEditToolbar
                  label={item.label}
                  size={item.size}
                  first={index === 0}
                  last={index === items.length - 1}
                  disabled={saving || syncing}
                  onMove={(direction) => move(index, direction)}
                  onSizeChange={(size) =>
                    void perform(() =>
                      item.kind === "server"
                        ? api.updatePreferences({ serverWidgetSize: size })
                        : api.updateApp(item.id, { widgetSize: size }),
                    )
                  }
                  onHide={() =>
                    void perform(() =>
                      item.kind === "server"
                        ? api.updatePreferences({ showServerWidget: false })
                        : api.updateApp(item.id, { widgetEnabled: false }),
                    )
                  }
                />
              )}
              {item.kind === "server" ? (
                <ServerWidget
                  metric={data.serverWidget}
                  size={data.preferences.serverWidgetSize}
                  showStats={data.preferences.serverWidgetShowStats}
                  showDetails={data.preferences.serverWidgetShowDetails}
                  showProgress={data.preferences.serverWidgetShowProgress}
                  showNative={data.preferences.serverWidgetShowNative}
                  showChart={data.preferences.serverWidgetShowChart}
                  chartMetric={data.preferences.serverWidgetChartMetric}
                  chartType={data.preferences.serverWidgetChartType}
                  chartSamples={data.preferences.serverWidgetChartSamples}
                  showLegend={data.preferences.serverWidgetShowLegend}
                  hiddenMetrics={data.preferences.serverWidgetHiddenMetrics}
                  metricOrder={data.preferences.serverWidgetMetricOrder}
                  statLimit={data.preferences.serverWidgetStatLimit}
                />
              ) : app ? (
                <ServiceWidget
                  app={app}
                  metric={data.widgetMetrics[app.technicalName]}
                  capability={data.widgetCapabilities.find(
                    (capability) => capability.appId === app.id,
                  )}
                  providerState={data.integrations.find(
                    (integration) =>
                      integration.id === `widget-${app.technicalName}`,
                  )}
                  externalAccess={data.preferences.externalAccess}
                  index={index}
                />
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
