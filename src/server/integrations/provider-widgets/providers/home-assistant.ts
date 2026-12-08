import type {
  DockApp,
  ProviderKind,
  ProviderWidget,
} from "../../../../shared/contracts.js";
import type { ProviderConfig } from "../types.js";
import { now, providerUrl, fields, fetchJson, fetchOk } from "../shared.js";

export function configureHomeAssistantProvider(
  app: DockApp,
  kind: ProviderKind,
): ProviderConfig | null {
  if (kind === "homeAssistant") {
    const url = providerUrl(app, "HOME_ASSISTANT_URL");
    const token = process.env.HOME_ASSISTANT_TOKEN;
    return {
      kind,
      label: "Home Assistant",
      url,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      requiredEnvironment: ["HOME_ASSISTANT_URL"],
      credentialFields: fields([
        "HOME_ASSISTANT_URL",
        "HOME_ASSISTANT_TOKEN",
      ]).map((field) => ({
        ...field,
        required: field.key === "HOME_ASSISTANT_URL",
      })),
      configured: Boolean(url),
    };
  }
  return null;
}

export async function readHomeAssistantWidget(
  config: ProviderConfig,
): Promise<ProviderWidget | null> {
  const base = config.url as string;
  if (config.kind === "homeAssistant") {
    if (!config.headers.Authorization) {
      await fetchOk(base, {});
      return {
        kind: config.kind,
        label: config.label,
        summary: "Home Assistant is bereikbaar",
        stats: [
          { label: "Status", value: "Online", tone: "positive" },
          { label: "Entiteiten", value: "Token optioneel" },
        ],
        updatedAt: now(),
        freshness: "fresh",
      };
    }
    const states = await fetchJson<
      Array<{ entity_id?: string; state?: string }>
    >(`${base}/api/states`, config.headers);
    const unavailable = states.filter((item) =>
      ["unavailable", "unknown"].includes(item.state ?? ""),
    ).length;
    const automations = states.filter((item) =>
      item.entity_id?.startsWith("automation."),
    ).length;
    const lightsOn = states.filter(
      (item) => item.entity_id?.startsWith("light.") && item.state === "on",
    ).length;
    return {
      kind: config.kind,
      label: config.label,
      summary: `${states.length - unavailable} entities responding`,
      stats: [
        { label: "Automations", value: String(automations) },
        {
          label: "Lights on",
          value: String(lightsOn),
          tone: lightsOn ? "positive" : "default",
        },
        {
          label: "Unavailable",
          value: String(unavailable),
          tone: unavailable ? "warning" : "positive",
        },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }
  return null;
}
