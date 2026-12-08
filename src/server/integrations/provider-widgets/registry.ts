import type {
  DockApp,
  ProviderKind,
  ProviderWidget,
} from "../../../shared/contracts.js";
import type { ProviderConfig } from "./types.js";
import { providerDetails } from "./catalog.js";
import { detectProvider } from "./detection.js";
import { readMediaWidget } from "./providers/media.js";
import { readMonitoringWidget } from "./providers/monitoring.js";
import { readNetworkWidget } from "./providers/network.js";
import { readProductivityWidget } from "./providers/productivity.js";
import { readHomeAssistantWidget } from "./providers/home-assistant.js";
import { readOllamaWidget } from "./providers/ollama.js";
import { readArrWidget } from "./providers/arr.js";
import { readCustomWidget } from "./providers/custom.js";
import { configureCustomMetricsProvider } from "./providers/custom.js";
import { configureProductivityProvider } from "./providers/productivity.js";
import { configureMediaProvider } from "./providers/media.js";
import { configureMonitoringProvider } from "./providers/monitoring.js";
import { configureNetworkProvider } from "./providers/network.js";
import { configureHomeAssistantProvider } from "./providers/home-assistant.js";
import { configureOllamaProvider } from "./providers/ollama.js";
import { configureArrProvider } from "./providers/arr.js";
import { cleanUrl } from "./shared.js";

export { detectProvider, providerDetails };

function configureCustomApp(app: DockApp): ProviderConfig {
  const prefix = `CUSTOM_WIDGET_${app.technicalName
    .replace(/[^a-z0-9]/gi, "_")
    .toUpperCase()
    .slice(0, 48)}`;

  const urlKey = `${prefix}_URL`;

  const tokenKey = `${prefix}_TOKEN`;

  const url = cleanUrl(process.env[urlKey]);

  const token = process.env[tokenKey];

  return {
    kind: "custom",
    label: app.displayName,
    url,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    requiredEnvironment: [urlKey],
    credentialFields: [
      {
        key: urlKey,
        label: "GET metrics URL",
        type: "url",
        placeholder: "http://app:port/api/dockdeck-metrics",
        required: true,
      },
      {
        key: tokenKey,
        label: "Bearer token (optional)",
        type: "password",
        placeholder: "Optional read-only token",
        required: false,
      },
    ],
    configured: Boolean(url),
    customMetrics: true,
  };
}

type ProviderWidgetDefinition = {
  configure: (app: DockApp, kind: ProviderKind) => ProviderConfig | null;
  read: (config: ProviderConfig) => Promise<ProviderWidget | null>;
};

export const providerWidgetRegistry: Record<
  ProviderKind,
  ProviderWidgetDefinition
> = {
  adguard: {
    configure: configureNetworkProvider,
    read: readNetworkWidget,
  },
  plex: { configure: configureMediaProvider, read: readMediaWidget },
  immich: { configure: configureMediaProvider, read: readMediaWidget },
  homeAssistant: {
    configure: configureHomeAssistantProvider,
    read: readHomeAssistantWidget,
  },
  arr: { configure: configureArrProvider, read: readArrWidget },
  ollama: { configure: configureOllamaProvider, read: readOllamaWidget },
  glances: {
    configure: configureMonitoringProvider,
    read: readMonitoringWidget,
  },
  tautulli: { configure: configureMediaProvider, read: readMediaWidget },
  paperless: {
    configure: configureProductivityProvider,
    read: readProductivityWidget,
  },
  gitea: {
    configure: configureProductivityProvider,
    read: readProductivityWidget,
  },
  jellyfin: { configure: configureMediaProvider, read: readMediaWidget },
  seerr: { configure: configureArrProvider, read: readArrWidget },
  prowlarr: { configure: configureArrProvider, read: readArrWidget },
  authentik: { configure: configureNetworkProvider, read: readNetworkWidget },
  npm: { configure: configureNetworkProvider, read: readNetworkWidget },
  portainer: { configure: configureNetworkProvider, read: readNetworkWidget },
  grafana: {
    configure: configureMonitoringProvider,
    read: readMonitoringWidget,
  },
  prometheus: {
    configure: configureMonitoringProvider,
    read: readMonitoringWidget,
  },
  deluge: {
    configure: configureCustomMetricsProvider,
    read: readCustomWidget,
  },
  qbittorrent: {
    configure: configureCustomMetricsProvider,
    read: readCustomWidget,
  },
  jdownloader: {
    configure: configureCustomMetricsProvider,
    read: readCustomWidget,
  },
  tdarr: {
    configure: configureCustomMetricsProvider,
    read: readCustomWidget,
  },
  bazarr: {
    configure: configureCustomMetricsProvider,
    read: readCustomWidget,
  },
  vaultwarden: {
    configure: configureNetworkProvider,
    read: readNetworkWidget,
  },
  nextcloud: {
    configure: configureProductivityProvider,
    read: readProductivityWidget,
  },
  audiobookshelf: {
    configure: configureMediaProvider,
    read: readMediaWidget,
  },
  netdata: {
    configure: configureMonitoringProvider,
    read: readMonitoringWidget,
  },
  peertube: {
    configure: configureMonitoringProvider,
    read: readMediaWidget,
  },
  custom: {
    configure: configureCustomMetricsProvider,
    read: readCustomWidget,
  },
};

export function configFor(app: DockApp): ProviderConfig | null {
  const kind = detectProvider(`${app.technicalName} ${app.image ?? ""}`);
  if (!kind) return configureCustomApp(app);
  return providerWidgetRegistry[kind].configure(app, kind);
}

export async function readWidget(
  config: ProviderConfig,
): Promise<ProviderWidget> {
  const widget = await providerWidgetRegistry[config.kind].read(config);
  if (!widget) throw new Error("This app has no provider widget reader");
  return widget;
}
