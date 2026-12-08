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

export function configureArrProvider(
  app: DockApp,
  kind: ProviderKind,
): ProviderConfig | null {
  if (kind === "seerr") {
    const url = providerUrl(app, "SEERR_URL");
    const token = process.env.SEERR_API_KEY;
    return {
      kind,
      label: "Seerr",
      url,
      headers: token ? { "X-Api-Key": token } : {},
      requiredEnvironment: ["SEERR_URL", "SEERR_API_KEY"],
      credentialFields: fields(["SEERR_URL", "SEERR_API_KEY"]),
      configured: Boolean(url && token),
    };
  }

  if (kind === "prowlarr") {
    const url = providerUrl(app, "PROWLARR_URL");
    const token = process.env.PROWLARR_API_KEY;
    return {
      kind,
      label: "Prowlarr",
      url,
      headers: token ? { "X-Api-Key": token } : {},
      requiredEnvironment: ["PROWLARR_URL", "PROWLARR_API_KEY"],
      credentialFields: fields(["PROWLARR_URL", "PROWLARR_API_KEY"]),
      configured: Boolean(url && token),
    };
  }

  const prefix = ["SONARR", "RADARR", "LIDARR"].find((item) =>
    app.technicalName.toUpperCase().includes(item),
  );

  if (!prefix) return null;

  const url = providerUrl(app, `${prefix}_URL`);

  const key = process.env[`${prefix}_API_KEY`];

  return {
    kind,
    label: prefix[0] + prefix.slice(1).toLowerCase(),
    url,
    headers: key ? { "X-Api-Key": key } : {},
    requiredEnvironment: [`${prefix}_URL`, `${prefix}_API_KEY`],
    credentialFields: fields([`${prefix}_URL`, `${prefix}_API_KEY`]),
    configured: Boolean(url && key),
    apiVersion: prefix === "LIDARR" ? "v1" : "v3",
  };
  return null;
}

export async function readArrWidget(
  config: ProviderConfig,
): Promise<ProviderWidget | null> {
  const base = config.url as string;
  if (config.kind === "seerr") {
    const [status, pending, available] = await Promise.all([
      fetchJson<JsonObject>(`${base}/api/v1/status`, config.headers),
      fetchJson<JsonObject>(
        `${base}/api/v1/request?take=1&skip=0&filter=pending`,
        config.headers,
      ),
      fetchJson<JsonObject>(
        `${base}/api/v1/media?take=1&skip=0&filter=available`,
        config.headers,
      ),
    ]);
    const pendingCount = number(
      pending.pageInfo && (pending.pageInfo as JsonObject).results,
    );
    const availableCount = number(
      available.pageInfo && (available.pageInfo as JsonObject).results,
    );
    return {
      kind: config.kind,
      label: config.label,
      summary: pendingCount
        ? `${pendingCount} media requests awaiting review`
        : "Request queue is clear",
      stats: [
        {
          label: "Pending",
          value: String(pendingCount),
          tone: pendingCount ? "warning" : "positive",
        },
        { label: "Available", value: compact(availableCount) },
        {
          label: "Version",
          value: typeof status.version === "string" ? status.version : "—",
        },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }

  if (config.kind === "prowlarr") {
    const [indexers, health, status] = await Promise.all([
      fetchJson<JsonObject[]>(`${base}/api/v1/indexer`, config.headers),
      fetchJson<JsonObject[]>(`${base}/api/v1/health`, config.headers),
      fetchJson<JsonObject>(`${base}/api/v1/system/status`, config.headers),
    ]);
    return {
      kind: config.kind,
      label: config.label,
      summary: health.length
        ? `${health.length} indexer warnings need attention`
        : "All indexers report healthy",
      stats: [
        { label: "Indexers", value: String(indexers.length) },
        {
          label: "Warnings",
          value: String(health.length),
          tone: health.length ? "warning" : "positive",
        },
        {
          label: "Version",
          value: typeof status.version === "string" ? status.version : "—",
        },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }
  const api = `${base}/api/${config.apiVersion}`;

  const [queue, status] = await Promise.all([
    fetchJson<JsonObject>(`${api}/queue/status`, config.headers),
    fetchJson<JsonObject>(`${api}/system/status`, config.headers),
  ]);

  const total = number(queue.totalCount);

  return {
    kind: config.kind,
    label: config.label,
    summary: total
      ? `${total} item${total === 1 ? "" : "s"} in download queue`
      : "Download queue is clear",
    stats: [
      {
        label: "Queued",
        value: String(total),
        tone: total ? "warning" : "positive",
      },
      { label: "Warnings", value: String(number(queue.warningCount)) },
      {
        label: "Version",
        value: typeof status.version === "string" ? status.version : "—",
      },
    ],
    updatedAt: now(),
    freshness: "fresh",
  };
}
