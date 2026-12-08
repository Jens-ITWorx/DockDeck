import { afterEach, describe, expect, it, vi } from "vitest";
import type { DockApp } from "../shared/contracts.js";
import {
  detectProvider,
  ProviderWidgetService,
} from "../server/integrations/provider-widgets.js";

const app = (
  technicalName: string,
  localUrl: string | null = null,
): DockApp => ({
  id: technicalName,
  technicalName,
  displayName: technicalName,
  image: null,
  icon: null,
  status: "online",
  localUrl,
  localUrlOverride: null,
  externalUrl: null,
  externalUrlOverride: null,
  visible: true,
  personalProject: false,
  widgetEnabled: true,
  widgetSize: "standard",
  widgetShowSummary: true,
  widgetShowMetrics: true,
  widgetShowInfrastructure: true,
  widgetShowProgress: true,
  widgetShowSparkline: true,
  widgetChartMetric: "auto",
  widgetChartType: "line",
  widgetChartSamples: 20,
  widgetShowLegend: true,
  widgetMetricStyles: {},
  widgetStatLimit: 6,
  widgetOrder: 0,
  widgetMetricOrder: [],
  widgetHiddenMetrics: [],
  widgetPrimaryMetric: null,
  widgetCustomLabel: null,
  widgetWarningMetric: "cpu",
  widgetWarningDirection: "above",
  widgetWarningThreshold: null,
  widgetRefreshIntervalMs: 30000,
  categoryId: null,
  sortOrder: 0,
  detectionSource: "test",
  lastChecked: null,
  discoveredAt: null,
  isNew: false,
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("provider-aware widgets", () => {
  it("clears an omitted secret when a provider origin changes", () => {
    vi.stubEnv("PLEX_URL", "http://plex.test");
    vi.stubEnv("PLEX_TOKEN", "old-token");
    const service = new ProviderWidgetService();

    service.configure(app("Plex-Media-Server"), {
      PLEX_URL: "https://replacement.test/library",
    });

    expect(process.env.PLEX_URL).toBe("https://replacement.test/library");
    expect(process.env.PLEX_TOKEN).toBe("");
  });

  it("retains a secret for a path-only update on the same provider origin", () => {
    vi.stubEnv("PLEX_URL", "https://plex.test/old");
    vi.stubEnv("PLEX_TOKEN", "old-token");
    const service = new ProviderWidgetService();

    service.configure(app("Plex-Media-Server"), {
      PLEX_URL: "https://plex.test/new",
    });

    expect(process.env.PLEX_TOKEN).toBe("old-token");
  });

  it("clears NPM username and password when the NPM origin changes", () => {
    vi.stubEnv("NPM_URL", "http://npm.test");
    vi.stubEnv("NPM_TOKEN", "old-token");
    vi.stubEnv("NPM_USERNAME", "operator@example.test");
    vi.stubEnv("NPM_PASSWORD", "old-password");
    const service = new ProviderWidgetService();

    service.configure(app("Nginx-Proxy-Manager"), {
      NPM_URL: "https://replacement.test",
    });

    expect(process.env.NPM_TOKEN).toBe("");
    expect(process.env.NPM_USERNAME).toBe("");
    expect(process.env.NPM_PASSWORD).toBe("");
  });

  it("detects supported providers without guessing unrelated services", () => {
    expect(detectProvider("binhex-sonarr")).toBe("arr");
    expect(detectProvider("home-assistant")).toBe("homeAssistant");
    expect(detectProvider("paperless-ngx")).toBe("paperless");
    expect(detectProvider("ollama")).toBe("ollama");
    expect(detectProvider("Glances")).toBe("glances");
    expect(detectProvider("tautulli")).toBe("tautulli");
    expect(detectProvider("mintplexlabs/anythingllm:latest")).toBeNull();
    expect(detectProvider("Immich_PostgreSQL")).toBeNull();
    expect(detectProvider("binhex-plexpass")).toBe("plex");
    expect(detectProvider("Gitea")).toBe("gitea");
    expect(detectProvider("binhex-seerr")).toBe("seerr");
    expect(detectProvider("PortainerCE")).toBe("portainer");
    expect(detectProvider("authentik-worker")).toBeNull();
    expect(detectProvider("tdarr_node")).toBeNull();
  });

  it("keeps an unconfigured provider disabled and names required env vars", async () => {
    const service = new ProviderWidgetService();
    await service.refresh([app("Plex-Media-Server")]);
    expect(service.getWidgets()).toEqual({});
    expect(service.getStates()[0]).toMatchObject({
      state: "disabled",
      requiredEnvironment: ["PLEX_URL", "PLEX_TOKEN"],
    });
  });

  it("converts AdGuard read-only statistics into functional widget data", async () => {
    vi.stubEnv("ADGUARD_URL", "http://adguard.test");
    vi.stubEnv("ADGUARD_USERNAME", "dockdeck");
    vi.stubEnv("ADGUARD_PASSWORD", "secret");
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              num_dns_queries: 200,
              num_blocked_filtering: 50,
              avg_processing_time: 0.012,
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          ),
      ),
    );
    const service = new ProviderWidgetService();
    await service.refresh([app("AdGuard-Home")]);
    expect(service.getWidgets()["AdGuard-Home"]).toMatchObject({
      kind: "adguard",
      summary: "25% of DNS traffic blocked",
    });
    expect(JSON.stringify(service.getStates())).not.toContain("secret");
  });

  it("uses the discovered app URL for zero-config Ollama insights", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        return new Response(
          JSON.stringify(
            url.endsWith("/api/tags")
              ? { models: [{ size: 2 * 1024 ** 3 }, { size: 3 * 1024 ** 3 }] }
              : { models: [{ name: "phi4" }] },
          ),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }),
    );
    const service = new ProviderWidgetService();
    await service.refresh([app("ollama", "http://ollama.test:11434/ui")]);
    expect(service.getWidgets().ollama).toMatchObject({
      kind: "ollama",
      summary: "1 model loaded",
      stats: [
        { label: "Installed", value: "2" },
        { label: "Loaded", value: "1" },
        { label: "Model storage", value: "5.0 GB" },
      ],
    });
    expect(service.getStates()[0]).toMatchObject({
      state: "connected",
      requiredEnvironment: [],
    });
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toBe(
      "http://ollama.test:11434/api/tags",
    );
  });

  it("audits inactive widget providers and preserves their connection state", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const payload = String(input).endsWith("/api/tags")
          ? { models: [] }
          : { models: [] };
        return new Response(JSON.stringify(payload), { status: 200 });
      }),
    );
    const inactive = app("ollama", "http://ollama.test:11434");
    inactive.widgetEnabled = false;
    const service = new ProviderWidgetService();

    await service.refresh([inactive], true);
    expect(service.getStates()).toEqual([
      expect.objectContaining({
        id: "widget-ollama",
        state: "connected",
      }),
    ]);

    await service.refresh([inactive]);
    expect(service.getStates()[0]).toMatchObject({ state: "connected" });
  });

  it("publishes a capability catalog for rich and tailored widgets", () => {
    const service = new ProviderWidgetService();
    const capabilities = service.getCapabilities([
      app("ollama", "http://ollama.test:11434"),
      app("JDownloader2", "http://downloads.test"),
      app("plain-service", "http://plain.test"),
    ]);
    expect(capabilities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          technicalName: "ollama",
          source: "provider",
          credentialMode: "none",
        }),
        expect.objectContaining({
          technicalName: "JDownloader2",
          source: "provider",
          credentialMode: "required",
          features: ["Packages", "Progress", "ETA"],
        }),
      ]),
    );
    expect(
      capabilities.some((item) => item.technicalName === "plain-service"),
    ).toBe(true);
    expect(
      capabilities.find((item) => item.technicalName === "plain-service"),
    ).toMatchObject({
      source: "tailored-docker",
      credentialMode: "optional",
      metrics: expect.arrayContaining([
        expect.objectContaining({ label: "Status", group: "health" }),
      ]),
    });
  });

  it("publishes domain metrics for recognized self-hosted apps", () => {
    const service = new ProviderWidgetService();
    const capabilities = service.getCapabilities([
      app("Komga", "http://komga.test"),
      app("GPU-Hot", "http://gpu.test"),
      app("MeTube", "http://metube.test"),
      app("evidencevault-postgres-1", "http://database.test"),
      app("evidencevault-worker-1", "http://worker.test"),
    ]);
    expect(
      capabilities.find((item) => item.technicalName === "Komga")?.features,
    ).toEqual(expect.arrayContaining(["Series", "Books", "Unread"]));
    expect(
      capabilities.find((item) => item.technicalName === "GPU-Hot")?.features,
    ).toEqual(
      expect.arrayContaining(["GPU temperature", "VRAM used", "Power draw"]),
    );
    expect(
      capabilities.find((item) => item.technicalName === "MeTube")?.features,
    ).toEqual(expect.arrayContaining(["Queued", "Active", "Completed"]));
    expect(
      capabilities.find(
        (item) => item.technicalName === "evidencevault-postgres-1",
      )?.features,
    ).toEqual(expect.arrayContaining(["Connections", "Transactions", "Locks"]));
    expect(
      capabilities.find(
        (item) => item.technicalName === "evidencevault-worker-1",
      )?.features,
    ).toEqual(
      expect.arrayContaining(["Queued jobs", "Processed", "Last completed"]),
    );
  });

  it("publishes dedicated capability profiles for every previously generic live app", () => {
    const names = [
      "blockpilot-autonomous-agent-runtime-1",
      "blockpilot-autonomous-api-1",
      "blockpilot-autonomous-minecraft-sandbox-1",
      "blockpilot-autonomous-viaproxy-1",
      "blockpilot-autonomous-web-1",
      "blockpilot",
      "lumaops",
      "chimera",
      "inspiring_carson",
      "OpenRGB-GUI-Unraid",
      "porkfolio",
    ];
    const capabilities = new ProviderWidgetService().getCapabilities(
      names.map((name) => app(name, `http://${name}.test`)),
    );
    expect(capabilities).toHaveLength(names.length);
    for (const capability of capabilities) {
      expect(capability.features).toHaveLength(6);
      expect(capability.features).not.toEqual([
        "Status",
        "CPU",
        "Memory",
        "Ingress",
        "Egress",
        "Processes",
        "Uptime",
      ]);
      expect(
        capability.metrics.every((metric) => metric.description.length > 40),
      ).toBe(true);
      expect(
        capability.metrics.every(
          (metric) => metric.defaultStyle && metric.unit,
        ),
      ).toBe(true);
    }
  });

  it("normalizes Glances, Tautulli and Paperless read-only responses", async () => {
    vi.stubEnv("TAUTULLI_API_KEY", "opaque-test-value");
    vi.stubEnv("PAPERLESS_TOKEN", "opaque-test-value");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        const payload = url.includes("/api/4/cpu")
          ? { total: 12.4 }
          : url.includes("/api/4/mem")
            ? { percent: 44.5 }
            : url.includes("/api/4/load")
              ? { min1: 1.25 }
              : url.includes("cmd=get_activity")
                ? {
                    response: {
                      result: "success",
                      data: {
                        stream_count: "2",
                        stream_count_transcode: "1",
                        total_bandwidth: "4200",
                      },
                    },
                  }
                : {
                    document_count: 1200,
                    inbox_count: 3,
                    document_file_size: 4 * 1024 ** 3,
                  };
        return new Response(JSON.stringify(payload), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );
    const service = new ProviderWidgetService();
    await service.refresh([
      app("Glances", "http://glances.test:61208"),
      app("tautulli", "http://tautulli.test:8181"),
      app("paperless-ngx", "http://paperless.test:8000"),
    ]);
    expect(service.getWidgets().Glances).toMatchObject({
      summary: "45% host memory in use",
      stats: expect.arrayContaining([
        expect.objectContaining({ label: "Load 1m", value: "1.25" }),
      ]),
    });
    expect(service.getWidgets().tautulli).toMatchObject({
      summary: "2 active Plex streams",
      stats: expect.arrayContaining([
        expect.objectContaining({ label: "Transcodes", value: "1" }),
      ]),
    });
    expect(service.getWidgets()["paperless-ngx"]).toMatchObject({
      summary: "1.2K documents organized",
      stats: expect.arrayContaining([
        expect.objectContaining({ label: "Inbox", value: "3" }),
      ]),
    });
  });

  it("uses Lidarr API v1 while keeping Sonarr and Radarr on v3", async () => {
    vi.stubEnv("LIDARR_URL", "http://lidarr.test:8686");
    vi.stubEnv("LIDARR_API_KEY", "opaque-test-value");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        return new Response(
          JSON.stringify(
            url.endsWith("/queue/status")
              ? { totalCount: 0 }
              : { version: "2.0.0" },
          ),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }),
    );

    const service = new ProviderWidgetService();
    await service.refresh([app("lidarr", "http://lidarr.test:8686")]);

    expect(service.getStates()[0]).toMatchObject({ state: "connected" });
    expect(vi.mocked(fetch).mock.calls.map(([input]) => String(input))).toEqual(
      [
        "http://lidarr.test:8686/api/v1/queue/status",
        "http://lidarr.test:8686/api/v1/system/status",
      ],
    );
  });

  it("accepts app-specific GET-only bridge metrics for restricted providers", async () => {
    vi.stubEnv("JDOWNLOADER_METRICS_URL", "http://metrics.test/jdownloader");
    vi.stubEnv("JDOWNLOADER_METRICS_TOKEN", "opaque-test-value");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
        expect(init?.method).toBe("GET");
        expect(init?.headers).toMatchObject({
          Authorization: "Bearer opaque-test-value",
        });
        return new Response(
          JSON.stringify({
            summary: "2 packages downloading",
            stats: [
              { label: "Packages", value: 2, tone: "positive" },
              { label: "Progress", value: "61%" },
              { label: "ETA", value: "18 min" },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }),
    );
    const service = new ProviderWidgetService();
    await service.refresh([app("JDownloader2", "http://downloads.test")]);
    expect(service.getWidgets().JDownloader2).toMatchObject({
      kind: "jdownloader",
      summary: "2 packages downloading",
      freshness: "fresh",
      stats: [
        { label: "Packages", value: "2", tone: "positive" },
        { label: "Progress", value: "61%" },
        { label: "ETA", value: "18 min" },
      ],
    });
  });

  it("keeps numeric app API history in memory for configurable charts", async () => {
    vi.stubEnv("CUSTOM_WIDGET_CHIMERA_URL", "http://metrics.test/chimera");
    let processed = 40;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        processed += 2;
        return new Response(
          JSON.stringify({
            summary: "Processing is healthy",
            stats: [
              { label: "Processed items", value: processed },
              { label: "Last run", value: "just now" },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }),
    );
    const target = app("chimera", "http://chimera.test");
    target.widgetRefreshIntervalMs = 0;
    const service = new ProviderWidgetService();
    await service.refresh([target]);
    await service.refresh([target]);
    expect(service.getWidgets().chimera).toMatchObject({
      stats: expect.arrayContaining([
        expect.objectContaining({
          label: "Processed items",
          numericValue: 44,
        }),
      ]),
      history: {
        "Processed items": [
          expect.objectContaining({ value: 42 }),
          expect.objectContaining({ value: 44 }),
        ],
      },
    });
    expect(service.getWidgets().chimera.history?.["Last run"]).toBeUndefined();
  });
});
