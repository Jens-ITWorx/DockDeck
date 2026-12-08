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
  bytes,
  fields,
  fetchJson,
} from "../shared.js";

export function configureProductivityProvider(
  app: DockApp,
  kind: ProviderKind,
): ProviderConfig | null {
  if (kind === "gitea") {
    const url = providerUrl(app, "GITEA_WIDGET_URL");
    const token = process.env.GITEA_WIDGET_TOKEN;
    return {
      kind,
      label: "Gitea",
      url,
      headers: token ? { Authorization: `token ${token}` } : {},
      requiredEnvironment: ["GITEA_WIDGET_URL", "GITEA_WIDGET_TOKEN"],
      credentialFields: fields(["GITEA_WIDGET_URL", "GITEA_WIDGET_TOKEN"]),
      configured: Boolean(url && token),
    };
  }

  if (kind === "nextcloud") {
    const url = providerUrl(app, "NEXTCLOUD_URL");
    const username = process.env.NEXTCLOUD_USERNAME;
    const password = process.env.NEXTCLOUD_APP_PASSWORD;
    return {
      kind,
      label: "Nextcloud",
      url,
      headers:
        username && password
          ? {
              Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`,
              "OCS-APIRequest": "true",
            }
          : {},
      requiredEnvironment: [
        "NEXTCLOUD_URL",
        "NEXTCLOUD_USERNAME",
        "NEXTCLOUD_APP_PASSWORD",
      ],
      credentialFields: fields([
        "NEXTCLOUD_URL",
        "NEXTCLOUD_USERNAME",
        "NEXTCLOUD_APP_PASSWORD",
      ]),
      configured: Boolean(url && username && password),
    };
  }

  if (kind === "paperless") {
    const url = providerUrl(app, "PAPERLESS_URL");
    const token = process.env.PAPERLESS_TOKEN;
    return {
      kind,
      label: "Paperless-ngx",
      url,
      headers: token ? { Authorization: `Token ${token}` } : {},
      requiredEnvironment: ["PAPERLESS_URL", "PAPERLESS_TOKEN"],
      credentialFields: fields(["PAPERLESS_URL", "PAPERLESS_TOKEN"]),
      configured: Boolean(url && token),
    };
  }
  return null;
}

export async function readProductivityWidget(
  config: ProviderConfig,
): Promise<ProviderWidget | null> {
  const base = config.url as string;
  if (config.kind === "gitea") {
    const repositories = await fetchJson<
      Array<{ stars_count?: number; open_issues_count?: number }>
    >(`${base}/api/v1/user/repos?limit=50`, config.headers);
    const stars = repositories.reduce(
      (total, repository) => total + number(repository.stars_count),
      0,
    );
    const issues = repositories.reduce(
      (total, repository) => total + number(repository.open_issues_count),
      0,
    );
    return {
      kind: config.kind,
      label: config.label,
      summary: `${repositories.length} repositories in your workspace`,
      stats: [
        { label: "Repositories", value: String(repositories.length) },
        {
          label: "Open issues",
          value: String(issues),
          tone: issues ? "warning" : "positive",
        },
        { label: "Stars", value: String(stars) },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }

  if (config.kind === "nextcloud") {
    const [status, capabilities] = await Promise.all([
      fetchJson<JsonObject>(`${base}/status.php`, {}),
      fetchJson<JsonObject>(
        `${base}/ocs/v1.php/cloud/capabilities?format=json`,
        config.headers,
      ),
    ]);
    const version =
      typeof status.versionstring === "string" ? status.versionstring : "—";
    const installed = status.installed === true;
    const data = capabilities.ocs && (capabilities.ocs as JsonObject).data;
    const capabilityCount =
      data && typeof data === "object"
        ? Object.keys(data as JsonObject).length
        : 0;
    return {
      kind: config.kind,
      label: config.label,
      summary: installed
        ? "Nextcloud is installed and responding"
        : "Nextcloud setup incomplete",
      stats: [
        {
          label: "Status",
          value: installed ? "Online" : "Setup",
          tone: installed ? "positive" : "warning",
        },
        { label: "Version", value: version },
        { label: "Capabilities", value: String(capabilityCount) },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }

  if (config.kind === "paperless") {
    const data = await fetchJson<JsonObject>(
      `${base}/api/statistics/`,
      config.headers,
    );
    const documents = number(data.document_count);
    const inbox = number(data.inbox_count);
    return {
      kind: config.kind,
      label: config.label,
      summary: `${compact(documents)} documents organized`,
      stats: [
        { label: "Documents", value: compact(documents) },
        {
          label: "Inbox",
          value: compact(inbox),
          tone: inbox ? "warning" : "positive",
        },
        {
          label: "Archive size",
          value: bytes(number(data.document_file_size)),
        },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }
  return null;
}
