import type {
  DockApp,
  ProviderKind,
  ProviderWidget,
} from "../../../../shared/contracts.js";
import type { ProviderConfig, JsonObject } from "../types.js";
import {
  now,
  providerUrl,
  number,
  compact,
  fields,
  fetchJson,
} from "../shared.js";
import { providerDetails } from "../catalog.js";

export function configureMonitoringProvider(
  app: DockApp,
  kind: ProviderKind,
): ProviderConfig | null {
  if (kind === "grafana") {
    const url = providerUrl(app, "GRAFANA_URL");
    const token = process.env.GRAFANA_TOKEN;
    return {
      kind,
      label: "Grafana",
      url,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      requiredEnvironment: ["GRAFANA_URL", "GRAFANA_TOKEN"],
      credentialFields: fields(["GRAFANA_URL", "GRAFANA_TOKEN"]),
      configured: Boolean(url && token),
    };
  }

  if (kind === "prometheus") {
    const url = providerUrl(app, "PROMETHEUS_URL");
    return {
      kind,
      label: "Prometheus",
      url,
      headers: {},
      requiredEnvironment: ["PROMETHEUS_URL"],
      credentialFields: fields(["PROMETHEUS_URL"]),
      configured: Boolean(url),
    };
  }

  if (kind === "netdata" || kind === "peertube") {
    const key = kind === "netdata" ? "NETDATA_URL" : "PEERTUBE_URL";
    const url = providerUrl(app, key);
    return {
      kind,
      label: providerDetails[kind].label,
      url,
      headers: {},
      requiredEnvironment: [key],
      credentialFields: fields([key]),
      configured: Boolean(url),
    };
  }

  if (kind === "glances") {
    const url = providerUrl(app, "GLANCES_URL");
    return {
      kind,
      label: "Glances",
      url,
      headers: {},
      requiredEnvironment: ["GLANCES_URL"],
      credentialFields: fields(["GLANCES_URL"]),
      configured: Boolean(url),
    };
  }
  return null;
}

export async function readMonitoringWidget(
  config: ProviderConfig,
): Promise<ProviderWidget | null> {
  const base = config.url as string;
  if (config.kind === "netdata") {
    const [alarms, info] = await Promise.all([
      fetchJson<JsonObject>(`${base}/api/v1/alarms`, config.headers),
      fetchJson<JsonObject>(`${base}/api/v1/info`, config.headers),
    ]);
    const alarmValues = Object.values(
      (alarms.alarms as JsonObject | undefined) ?? {},
    );
    const critical = alarmValues.filter(
      (item) => (item as JsonObject).status === "CRITICAL",
    ).length;
    const warning = alarmValues.filter(
      (item) => (item as JsonObject).status === "WARNING",
    ).length;
    return {
      kind: config.kind,
      label: config.label,
      summary:
        critical || warning
          ? `${critical + warning} raised health alerts`
          : "All Netdata health checks are clear",
      stats: [
        {
          label: "Critical",
          value: String(critical),
          tone: critical ? "warning" : "positive",
        },
        {
          label: "Warnings",
          value: String(warning),
          tone: warning ? "warning" : "positive",
        },
        { label: "Charts", value: compact(number(info.charts)) },
        {
          label: "Version",
          value: typeof info.version === "string" ? info.version : "—",
        },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }

  if (config.kind === "grafana") {
    const [health, dashboards, alerts] = await Promise.all([
      fetchJson<JsonObject>(`${base}/api/health`, config.headers),
      fetchJson<JsonObject[]>(
        `${base}/api/search?type=dash-db&limit=100`,
        config.headers,
      ),
      fetchJson<JsonObject[]>(
        `${base}/api/alerts?state=alerting`,
        config.headers,
      ).catch(() => []),
    ]);
    return {
      kind: config.kind,
      label: config.label,
      summary: `${dashboards.length} dashboards ready`,
      stats: [
        { label: "Dashboards", value: String(dashboards.length) },
        {
          label: "Alerting",
          value: String(alerts.length),
          tone: alerts.length ? "warning" : "positive",
        },
        {
          label: "Database",
          value:
            typeof health.database === "string" ? health.database : "unknown",
        },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }

  if (config.kind === "prometheus") {
    const data = await fetchJson<JsonObject>(
      `${base}/api/v1/query?query=${encodeURIComponent("up")}`,
      config.headers,
    );
    const result =
      data.data && Array.isArray((data.data as JsonObject).result)
        ? ((data.data as JsonObject).result as Array<JsonObject>)
        : [];
    const up = result.filter(
      (item) => Array.isArray(item.value) && String(item.value[1]) === "1",
    ).length;
    const down = Math.max(0, result.length - up);
    return {
      kind: config.kind,
      label: config.label,
      summary: `${up} of ${result.length} targets up`,
      stats: [
        { label: "Targets up", value: String(up), tone: "positive" },
        {
          label: "Targets down",
          value: String(down),
          tone: down ? "warning" : "default",
        },
        {
          label: "Health",
          value: data.status === "success" ? "Healthy" : "Degraded",
        },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }

  if (config.kind === "glances") {
    const [cpu, memory, load] = await Promise.all([
      fetchJson<JsonObject>(`${base}/api/4/cpu`, config.headers),
      fetchJson<JsonObject>(`${base}/api/4/mem`, config.headers),
      fetchJson<JsonObject>(`${base}/api/4/load`, config.headers),
    ]);
    const cpuPercent = number(cpu.total);
    const memoryPercent = number(memory.percent);
    return {
      kind: config.kind,
      label: config.label,
      summary: `${Math.round(memoryPercent)}% host memory in use`,
      stats: [
        { label: "CPU", value: `${cpuPercent.toFixed(1)}%` },
        { label: "Memory", value: `${memoryPercent.toFixed(1)}%` },
        { label: "Load 1m", value: number(load.min1).toFixed(2) },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }
  return null;
}
