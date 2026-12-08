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
  bytes,
  fields,
  fetchJson,
} from "../shared.js";

export function configureOllamaProvider(
  app: DockApp,
  kind: ProviderKind,
): ProviderConfig | null {
  if (kind === "ollama") {
    const url = providerUrl(app, "OLLAMA_URL");
    return {
      kind,
      label: "Ollama",
      url,
      headers: {},
      requiredEnvironment: ["OLLAMA_URL"],
      credentialFields: fields(["OLLAMA_URL"]),
      configured: Boolean(url),
    };
  }
  return null;
}

export async function readOllamaWidget(
  config: ProviderConfig,
): Promise<ProviderWidget | null> {
  const base = config.url as string;
  if (config.kind === "ollama") {
    const [tags, running] = await Promise.all([
      fetchJson<{ models?: Array<{ size?: number }> }>(
        `${base}/api/tags`,
        config.headers,
      ),
      fetchJson<{ models?: JsonObject[] }>(`${base}/api/ps`, config.headers),
    ]);
    const models = tags.models ?? [];
    const loaded = running.models ?? [];
    const storage = models.reduce(
      (total, model) => total + number(model.size),
      0,
    );
    return {
      kind: config.kind,
      label: config.label,
      summary: loaded.length
        ? `${loaded.length} model${loaded.length === 1 ? "" : "s"} loaded`
        : "No model currently loaded",
      stats: [
        { label: "Installed", value: String(models.length) },
        {
          label: "Loaded",
          value: String(loaded.length),
          tone: loaded.length ? "positive" : "default",
        },
        { label: "Model storage", value: bytes(storage) },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }
  return null;
}
