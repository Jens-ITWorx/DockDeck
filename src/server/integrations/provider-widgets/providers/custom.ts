import type {
  DockApp,
  ProviderKind,
  ProviderWidget,
} from "../../../../shared/contracts.js";
import type { ProviderConfig } from "../types.js";
import { now, cleanUrl, fields, fetchJson } from "../shared.js";
import { providerDetails } from "../catalog.js";

export function configureCustomMetricsProvider(
  app: DockApp,
  kind: ProviderKind,
): ProviderConfig | null {
  const customPrefixes: Partial<Record<ProviderKind, string>> = {
    deluge: "DELUGE",
    qbittorrent: "QBITTORRENT",
    jdownloader: "JDOWNLOADER",
    tdarr: "TDARR",
    bazarr: "BAZARR",
  };

  const customPrefix = customPrefixes[kind];

  if (customPrefix) {
    const urlKey = `${customPrefix}_METRICS_URL`;
    const tokenKey = `${customPrefix}_METRICS_TOKEN`;
    const url = cleanUrl(process.env[urlKey]);
    const token = process.env[tokenKey];
    return {
      kind,
      label: providerDetails[kind].label,
      url,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      requiredEnvironment: [urlKey],
      credentialFields: fields([urlKey, tokenKey]),
      configured: Boolean(url),
      customMetrics: true,
    };
  }
  return null;
}

export async function readCustomWidget(
  config: ProviderConfig,
): Promise<ProviderWidget | null> {
  const base = config.url as string;
  const data = await fetchJson<{
    summary?: unknown;
    stats?: Array<{ label?: unknown; value?: unknown; tone?: unknown }>;
  }>(base, config.headers);

  const stats = (data.stats ?? []).slice(0, 12).flatMap((stat) => {
    if (typeof stat.label !== "string") return [];
    if (!["string", "number"].includes(typeof stat.value)) return [];
    const tone = ["default", "positive", "warning"].includes(String(stat.tone))
      ? (stat.tone as "default" | "positive" | "warning")
      : undefined;
    return [
      {
        label: stat.label.slice(0, 40),
        value: String(stat.value).slice(0, 40),
        ...(tone ? { tone } : {}),
      },
    ];
  });

  if (!stats.length) throw new Error("Metrics bridge returned no stats");

  return {
    kind: config.kind,
    label: config.label,
    summary:
      typeof data.summary === "string"
        ? data.summary.slice(0, 120)
        : `${config.label} metrics are available`,
    stats,
    updatedAt: now(),
    freshness: "fresh",
  };
}
