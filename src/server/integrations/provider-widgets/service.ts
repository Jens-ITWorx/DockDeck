import type {
  DockApp,
  IntegrationState,
  ProviderWidget,
  WidgetCapability,
  WidgetValueHistoryPoint,
} from "../../../shared/contracts.js";
import { inferServiceKind } from "../../../shared/domain.js";
import { IntegrationEnvironmentStore } from "../../integration-environment.js";
import { mapWithConcurrency } from "../../concurrency.js";
import type { ProviderConfig } from "./types.js";
import {
  appSpecificProfile,
  metricDefinitions,
  numericStatValue,
} from "./profiles.js";
import {
  configFor,
  detectProvider,
  providerDetails,
  readWidget,
} from "./registry.js";
import { now } from "./shared.js";

export class ProviderWidgetService {
  private widgets: Record<string, ProviderWidget> = {};
  private states: IntegrationState[] = [];
  private lastAttempts = new Map<string, number>();
  private stateByName = new Map<string, IntegrationState>();
  private histories = new Map<
    string,
    Record<string, WidgetValueHistoryPoint[]>
  >();

  constructor(
    private readonly environmentStore = new IntegrationEnvironmentStore(),
  ) {}

  getWidgets() {
    return this.widgets;
  }

  getStates() {
    return this.states;
  }

  getCapabilities(apps: DockApp[]): WidgetCapability[] {
    return apps
      .flatMap<WidgetCapability>((app) => {
        const provider = detectProvider(
          `${app.technicalName} ${app.displayName} ${app.image ?? ""}`,
        );
        if (provider) {
          const details = providerDetails[provider];
          return [
            {
              appId: app.id,
              technicalName: app.technicalName,
              label:
                provider === "arr"
                  ? app.displayName.replace(/^binhex-/i, "")
                  : details.label,
              description: details.description,
              features: details.features,
              metrics: metricDefinitions(details.features, details.label),
              source: "provider",
              credentialMode: details.credentialMode,
              recommended: details.recommended,
            },
          ];
        }
        const kind = inferServiceKind(
          `${app.technicalName} ${app.displayName} ${app.image ?? ""}`,
        );
        const tailored: Record<
          ReturnType<typeof inferServiceKind>,
          Pick<WidgetCapability, "description" | "features" | "recommended">
        > = {
          dns: {
            description: "Resolver traffic and resource pressure from Docker.",
            features: ["DNS traffic", "Memory", "Availability"],
            recommended: true,
          },
          media: {
            description:
              "Streaming workload with traffic and transcode pressure.",
            features: ["Load", "Traffic", "Memory"],
            recommended: true,
          },
          photos: {
            description: "Library processing and upload activity from Docker.",
            features: ["Index load", "Uploads", "Memory"],
            recommended: true,
          },
          automation: {
            description:
              "Queue or automation engine activity without control actions.",
            features: ["Event load", "Traffic", "Memory"],
            recommended: true,
          },
          downloads: {
            description: "Live transfer speed and download-engine workload.",
            features: ["Download speed", "Upload speed", "Memory"],
            recommended: true,
          },
          monitoring: {
            description: "A compact health panel backed by Docker telemetry.",
            features: ["CPU", "Ingress", "Memory"],
            recommended: false,
          },
          code: {
            description: "Repository-service health and live request traffic.",
            features: ["CPU", "Ingress", "Memory"],
            recommended: false,
          },
          ai: {
            description:
              "Local inference load, model traffic and memory pressure.",
            features: ["Inference load", "Model traffic", "Memory"],
            recommended: true,
          },
          documents: {
            description: "Document ingestion and archive-worker pressure.",
            features: ["Worker load", "Ingestion", "Memory"],
            recommended: false,
          },
          security: {
            description: "Availability and traffic for a protected service.",
            features: ["Request load", "Secure traffic", "Memory"],
            recommended: false,
          },
          service: {
            description:
              "Availability, workload and optional app-specific GET metrics.",
            features: [
              "Status",
              "CPU",
              "Memory",
              "Ingress",
              "Egress",
              "Processes",
              "Uptime",
            ],
            recommended: false,
          },
        };
        const profile = appSpecificProfile(app);
        const details = profile ?? {
          label: app.displayName,
          ...tailored[kind],
          credentialMode: "optional" as const,
        };
        return [
          {
            appId: app.id,
            technicalName: app.technicalName,
            label: details.label,
            description: details.description,
            features: details.features,
            metrics: metricDefinitions(details.features, details.label),
            recommended: details.recommended || app.widgetEnabled,
            source: "tailored-docker",
            credentialMode: "optional",
          },
        ];
      })
      .sort(
        (left, right) =>
          Number(right.recommended) - Number(left.recommended) ||
          Number(right.source === "provider") -
            Number(left.source === "provider") ||
          left.label.localeCompare(right.label),
      );
  }

  private withHistory(
    technicalName: string,
    widget: ProviderWidget,
  ): ProviderWidget {
    const history = { ...(this.histories.get(technicalName) ?? {}) };
    const stats = widget.stats.map((stat) => {
      const numericValue = numericStatValue(stat.label, stat.value);
      if (numericValue === null) return stat;
      history[stat.label] = [
        ...(history[stat.label] ?? []),
        { sampledAt: widget.updatedAt, value: numericValue },
      ].slice(-60);
      return { ...stat, numericValue };
    });
    this.histories.set(technicalName, history);
    return { ...widget, stats, history };
  }

  configure(app: DockApp, values: Record<string, string>) {
    const config = configFor(app);
    if (!config)
      throw new Error("This app has no configurable provider widget");
    const allowed = new Set(config.credentialFields.map((field) => field.key));
    for (const [key, value] of Object.entries(values)) {
      if (!allowed.has(key)) throw new Error("Unexpected credential field");
      if (key.endsWith("_URL") && value) {
        const url = new URL(value);
        if (!["http:", "https:"].includes(url.protocol))
          throw new Error("Provider URL must use HTTP(S)");
      }
    }
    const changedUrl = Object.entries(values).some(([key, value]) => {
      if (!key.endsWith("_URL")) return false;
      const oldValue = process.env[key];
      const canonicalOrigin = (candidate: string | undefined) => {
        if (!candidate) return "";
        try {
          return new URL(candidate).origin;
        } catch {
          return candidate.trim();
        }
      };
      return canonicalOrigin(oldValue) !== canonicalOrigin(value);
    });
    if (changedUrl) {
      const omittedSecrets = [...allowed].filter(
        (key) => !key.endsWith("_URL") && !(key in values),
      );
      if ("NPM_URL" in values)
        omittedSecrets.push("NPM_USERNAME", "NPM_PASSWORD");
      this.environmentStore.clear(omittedSecrets);
    }
    this.environmentStore.set(values);
  }

  async refresh(apps: DockApp[], includeInactive = false) {
    const knownNames = new Set(apps.map((app) => app.technicalName));
    const supported = apps
      .filter((app) => includeInactive || app.widgetEnabled)
      .map((app) => ({ app, config: configFor(app) }))
      .filter((item): item is { app: DockApp; config: ProviderConfig } =>
        Boolean(item.config),
      );
    const entries = await mapWithConcurrency(
      supported,
      6,
      async ({ app, config }) => {
        const missingEnvironment = config.requiredEnvironment.filter((key) =>
          key.endsWith("_URL") ? !config.url : !process.env[key],
        );
        if (!config.configured)
          return {
            app,
            config,
            widget: null,
            state: "disabled" as const,
            message: `Add ${missingEnvironment.join(" + ")} for live ${config.label} data`,
            requiredEnvironment: missingEnvironment,
          };
        const lastAttempt = this.lastAttempts.get(app.technicalName) ?? 0;
        const elapsed = Date.now() - lastAttempt;
        const cachedWidget = this.widgets[app.technicalName];
        const cachedState = this.stateByName.get(app.technicalName);
        if (cachedState && elapsed < app.widgetRefreshIntervalMs) {
          return {
            app,
            config,
            widget: cachedWidget
              ? {
                  ...cachedWidget,
                  freshness:
                    elapsed > app.widgetRefreshIntervalMs * 2
                      ? ("stale" as const)
                      : ("fresh" as const),
                }
              : null,
            state: cachedState.state,
            message: cachedState.message,
            requiredEnvironment: cachedState.requiredEnvironment ?? [],
          };
        }
        this.lastAttempts.set(app.technicalName, Date.now());
        try {
          return {
            app,
            config,
            widget: this.withHistory(
              app.technicalName,
              await readWidget(config),
            ),
            state: "connected" as const,
            message: `Live read-only ${config.label} metrics active`,
            requiredEnvironment: [],
          };
        } catch {
          return {
            app,
            config,
            widget: cachedWidget
              ? { ...cachedWidget, freshness: "stale" as const }
              : null,
            state: "degraded" as const,
            message: `${config.label} API is not reachable with the configured credential`,
            requiredEnvironment: [],
          };
        }
      },
    );
    const nextWidgets = Object.fromEntries(
      Object.entries(this.widgets).filter(([name]) => knownNames.has(name)),
    ) as Record<string, ProviderWidget>;
    const nextStates = new Map(
      [...this.stateByName.entries()].filter(([name]) => knownNames.has(name)),
    );
    for (const entry of entries) {
      if (entry.widget) nextWidgets[entry.app.technicalName] = entry.widget;
      else delete nextWidgets[entry.app.technicalName];
      nextStates.set(entry.app.technicalName, {
        id: `widget-${entry.app.technicalName}`,
        label: `${entry.config.label} widget`,
        state: entry.state,
        message: entry.message,
        checkedAt: now(),
        requiredEnvironment: entry.requiredEnvironment,
        credentialFields: entry.config.credentialFields,
      });
    }
    this.widgets = nextWidgets;
    this.stateByName = nextStates;
    this.states = apps.flatMap((app) => {
      const state = nextStates.get(app.technicalName);
      return state ? [state] : [];
    });
  }
}
