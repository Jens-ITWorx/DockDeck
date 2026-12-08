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
  fetchOk,
} from "../shared.js";

export function configureNetworkProvider(
  app: DockApp,
  kind: ProviderKind,
): ProviderConfig | null {
  if (kind === "authentik") {
    const url = providerUrl(app, "AUTHENTIK_URL");
    const token = process.env.AUTHENTIK_TOKEN;
    return {
      kind,
      label: "Authentik",
      url,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      requiredEnvironment: ["AUTHENTIK_URL"],
      credentialFields: fields(["AUTHENTIK_URL", "AUTHENTIK_TOKEN"]).map(
        (field) => ({ ...field, required: field.key === "AUTHENTIK_URL" }),
      ),
      configured: Boolean(url),
    };
  }

  if (kind === "npm") {
    const url = providerUrl(app, "NPM_URL");
    const token = process.env.NPM_TOKEN;
    return {
      kind,
      label: "Nginx Proxy Manager",
      url,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      requiredEnvironment: ["NPM_URL"],
      credentialFields: fields(["NPM_URL", "NPM_TOKEN"]).map((field) => ({
        ...field,
        required: field.key === "NPM_URL",
      })),
      configured: Boolean(url),
    };
  }

  if (kind === "vaultwarden") {
    const url = providerUrl(app, "VAULTWARDEN_URL");
    return {
      kind,
      label: "Vaultwarden",
      url,
      headers: {},
      requiredEnvironment: ["VAULTWARDEN_URL"],
      credentialFields: fields(["VAULTWARDEN_URL"]),
      configured: Boolean(url),
    };
  }

  if (kind === "portainer") {
    const url = providerUrl(app, "PORTAINER_URL");
    const token = process.env.PORTAINER_API_KEY;
    return {
      kind,
      label: "Portainer",
      url,
      headers: token ? { "X-API-Key": token } : {},
      requiredEnvironment: ["PORTAINER_URL", "PORTAINER_API_KEY"],
      credentialFields: fields(["PORTAINER_URL", "PORTAINER_API_KEY"]),
      configured: Boolean(url && token),
    };
  }

  if (kind === "adguard") {
    const url = providerUrl(app, "ADGUARD_URL");
    const username = process.env.ADGUARD_USERNAME;
    const password = process.env.ADGUARD_PASSWORD;
    return {
      kind,
      label: "AdGuard Home",
      url,
      headers:
        username && password
          ? {
              Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`,
            }
          : {},
      requiredEnvironment: [
        "ADGUARD_URL",
        "ADGUARD_USERNAME",
        "ADGUARD_PASSWORD",
      ],
      credentialFields: fields([
        "ADGUARD_URL",
        "ADGUARD_USERNAME",
        "ADGUARD_PASSWORD",
      ]),
      configured: Boolean(url && username && password),
    };
  }
  return null;
}

export async function readNetworkWidget(
  config: ProviderConfig,
): Promise<ProviderWidget | null> {
  const base = config.url as string;
  if (config.kind === "vaultwarden") {
    await fetchJson<JsonObject>(`${base}/alive`, {});
    return {
      kind: config.kind,
      label: config.label,
      summary: "Vaultwarden is bereikbaar",
      stats: [
        { label: "Status", value: "Alive", tone: "positive" },
        { label: "Endpoint", value: "Read-only" },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }

  if (config.kind === "authentik") {
    if (!config.headers.Authorization) {
      await fetchOk(`${base}/-/health/ready/`, {});
      return {
        kind: config.kind,
        label: config.label,
        summary: "Authentik is klaar en bereikbaar",
        stats: [
          { label: "Status", value: "Ready", tone: "positive" },
          { label: "API-detail", value: "Token optioneel" },
        ],
        updatedAt: now(),
        freshness: "fresh",
      };
    }
    const [applications, users, events] = await Promise.all([
      fetchJson<JsonObject>(
        `${base}/api/v3/core/applications/?page_size=1`,
        config.headers,
      ),
      fetchJson<JsonObject>(
        `${base}/api/v3/core/users/?page_size=1`,
        config.headers,
      ),
      fetchJson<JsonObject>(
        `${base}/api/v3/events/events/?page_size=1&ordering=-created`,
        config.headers,
      ),
    ]);
    const count = (payload: JsonObject) =>
      number(payload.pagination && (payload.pagination as JsonObject).count);
    return {
      kind: config.kind,
      label: config.label,
      summary: `${count(applications)} applications protected`,
      stats: [
        { label: "Applications", value: compact(count(applications)) },
        { label: "Users", value: compact(count(users)) },
        { label: "Events", value: compact(count(events)) },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }

  if (config.kind === "npm") {
    if (!config.headers.Authorization) {
      await fetchOk(base, {});
      return {
        kind: config.kind,
        label: config.label,
        summary: "Nginx Proxy Manager is bereikbaar",
        stats: [
          { label: "Status", value: "Online", tone: "positive" },
          { label: "API-detail", value: "Token optioneel" },
        ],
        updatedAt: now(),
        freshness: "fresh",
      };
    }
    const [proxies, redirects, dead] = await Promise.all([
      fetchJson<JsonObject[]>(`${base}/api/nginx/proxy-hosts`, config.headers),
      fetchJson<JsonObject[]>(
        `${base}/api/nginx/redirection-hosts`,
        config.headers,
      ),
      fetchJson<JsonObject[]>(`${base}/api/nginx/dead-hosts`, config.headers),
    ]);
    return {
      kind: config.kind,
      label: config.label,
      summary: `${proxies.length} proxy hosts published`,
      stats: [
        {
          label: "Proxy hosts",
          value: String(proxies.length),
          tone: "positive",
        },
        { label: "Redirects", value: String(redirects.length) },
        {
          label: "Dead hosts",
          value: String(dead.length),
          tone: dead.length ? "warning" : "default",
        },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }

  if (config.kind === "portainer") {
    const endpoints = await fetchJson<Array<JsonObject>>(
      `${base}/api/endpoints`,
      config.headers,
    );
    const online = endpoints.filter(
      (endpoint) => number(endpoint.Status) === 1,
    ).length;
    const containers = endpoints.reduce((total, endpoint) => {
      const snapshots = Array.isArray(endpoint.Snapshots)
        ? endpoint.Snapshots
        : [];
      return (
        total +
        snapshots.reduce(
          (sum, snapshot) =>
            sum +
            number(
              (snapshot as JsonObject).DockerSnapshotRaw &&
                ((snapshot as JsonObject).DockerSnapshotRaw as JsonObject)
                  .Containers,
            ),
          0,
        )
      );
    }, 0);
    return {
      kind: config.kind,
      label: config.label,
      summary: `${online} of ${endpoints.length} endpoints online`,
      stats: [
        { label: "Endpoints", value: String(endpoints.length) },
        {
          label: "Online",
          value: String(online),
          tone: online === endpoints.length ? "positive" : "warning",
        },
        { label: "Containers", value: compact(containers) },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }

  if (config.kind === "adguard") {
    const data = await fetchJson<JsonObject>(
      `${base}/control/stats`,
      config.headers,
    );
    const queries = number(data.num_dns_queries);
    const blocked = number(data.num_blocked_filtering);
    const blockedPercent =
      queries > 0 ? Math.round((blocked / queries) * 100) : 0;
    return {
      kind: config.kind,
      label: config.label,
      summary: `${blockedPercent}% of DNS traffic blocked`,
      stats: [
        { label: "Queries", value: compact(queries) },
        { label: "Blocked", value: compact(blocked), tone: "positive" },
        {
          label: "Avg response",
          value: `${Math.round(number(data.avg_processing_time) * 1000)} ms`,
        },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }
  return null;
}
