import { afterEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildApp } from "../server/app.js";
import { DockDeckRepository, type DiscoveredApp } from "../server/database.js";
import type { DiscoveryService } from "../server/integrations/discovery.js";

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
  vi.unstubAllGlobals();
  for (const key of [
    "PLEX_URL",
    "PLEX_TOKEN",
    "CUSTOM_WIDGET_PLAIN_SERVICE_URL",
    "CUSTOM_WIDGET_PLAIN_SERVICE_TOKEN",
    "UNRAID_ICONS_PATH",
  ])
    delete process.env[key];
});

describe("DockDeck API", () => {
  it("rejects a stale batch selection without changing any apps", async () => {
    const repository = new DockDeckRepository(":memory:");
    repository.syncDiscovered([
      {
        id: "batch-app",
        technicalName: "batch-app",
        displayName: "Batch App",
        image: null,
        icon: null,
        status: "online",
        localUrl: null,
        externalUrl: null,
        detectionSource: "test",
        lastChecked: null,
      },
    ]);
    app = await buildApp({ repository, serveClient: false });
    const [existing] = repository.getApps();
    const response = await app.inject({
      method: "POST",
      url: "/api/apps/review",
      payload: { ids: [existing!.id, "missing"], action: { type: "review" } },
    });
    expect(response.statusCode).toBe(409);
    expect(repository.getApps()[0]).toMatchObject({
      isNew: true,
      visible: false,
    });
  });

  it("reports a source-safe build identity from the health endpoint", async () => {
    app = await buildApp({
      repository: new DockDeckRepository(":memory:"),
      serveClient: false,
    });

    const response = await app.inject({ method: "GET", url: "/api/health" });
    const health = response.json();

    expect(response.statusCode).toBe(200);
    expect(Object.keys(health).sort()).toEqual(
      [
        "status",
        "version",
        "revision",
        "shortRevision",
        "buildDate",
        "integrations",
      ].sort(),
    );
    expect(health.status).toBe("ok");
    expect(health.version).toBe(process.env.npm_package_version ?? "0.1.0");
    expect(health.revision).toMatch(
      /^(?:[a-f0-9]{40}|[a-f0-9]{64}|development)$/,
    );
    expect(health.shortRevision).toBe(
      health.revision === "development" ? "dev" : health.revision.slice(0, 12),
    );
    expect(health.buildDate).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/,
    );
    const canonicalBuildDate = /\.\d{3}Z$/.test(health.buildDate)
      ? health.buildDate
      : health.buildDate.replace(/Z$/, ".000Z");
    expect(new Date(health.buildDate).toISOString()).toBe(canonicalBuildDate);
    expect(health).not.toHaveProperty("source");
    expect(health.integrations).toEqual({
      connected: expect.any(Number),
      degraded: expect.any(Number),
      disabled: expect.any(Number),
    });
  });

  it("keeps integration names and messages out of the unauthenticated health endpoint", async () => {
    app = await buildApp({
      repository: new DockDeckRepository(":memory:"),
      serveClient: false,
    });

    const response = await app.inject({ method: "GET", url: "/api/health" });

    expect(response.statusCode).toBe(200);
    expect(response.body).not.toMatch(/"(?:id|label|message|checkedAt)"/);
  });

  it("audits widget providers without activating their dashboard panels", async () => {
    const repository = new DockDeckRepository(":memory:");
    repository.syncDiscovered([
      {
        id: "ollama",
        technicalName: "ollama",
        displayName: "Ollama",
        image: "ollama/ollama:latest",
        icon: null,
        status: "online",
        localUrl: "http://ollama.test:11434",
        externalUrl: null,
        detectionSource: "test",
        lastChecked: "2026-07-26T00:00:00.000Z",
      },
    ]);
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ models: [] }), { status: 200 }),
      ),
    );
    app = await buildApp({ repository, serveClient: false });

    const audit = await app.inject({
      method: "POST",
      url: "/api/widgets/audit",
    });

    expect(audit.statusCode).toBe(200);
    expect(audit.json().integrations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "widget-ollama", state: "connected" }),
      ]),
    );
    expect(repository.getApps()[0]?.widgetEnabled).toBe(false);
  });

  it("activates the complete discovered widget inventory in one explicit action", async () => {
    const repository = new DockDeckRepository(":memory:");
    repository.syncDiscovered(
      Array.from({ length: 12 }, (_, index) => ({
        id: `service-${index}`,
        technicalName: `service-${index}`,
        displayName: `Service ${index}`,
        image: `example/service-${index}:latest`,
        icon: null,
        status: "online" as const,
        localUrl: `http://service-${index}.test`,
        externalUrl: null,
        detectionSource: "test",
        lastChecked: "2026-07-26T00:00:00.000Z",
      })),
    );
    app = await buildApp({ repository, serveClient: false });

    const response = await app.inject({
      method: "POST",
      url: "/api/widgets/enable-all",
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().apps).toHaveLength(12);
    expect(repository.getApps().every((item) => item.widgetEnabled)).toBe(true);
    expect(repository.getApps().map((item) => item.widgetOrder)).toEqual(
      Array.from({ length: 12 }, (_, index) => index),
    );
  });

  it("offers an explicit safe category organization action", async () => {
    const repository = new DockDeckRepository(":memory:");
    repository.createCategory({
      name: "Downloads",
      icon: "Download",
      sortOrder: 40,
    });
    repository.syncDiscovered([
      {
        id: "deluge",
        technicalName: "binhex-deluge",
        displayName: "Deluge",
        image: "binhex/arch-deluge:latest",
        icon: null,
        status: "online",
        localUrl: "http://host.local:8112",
        externalUrl: null,
        detectionSource: "test",
        lastChecked: "2026-07-22T00:00:00.000Z",
      },
    ]);
    app = await buildApp({ repository, serveClient: false });

    const response = await app.inject({
      method: "POST",
      url: "/api/categories/organize",
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      updated: 1,
      unchanged: 0,
      unmatched: [],
    });
    expect(repository.getApps()[0]?.categoryId).toBe(
      repository
        .getCategories()
        .find((category) => category.name === "Downloads")?.id,
    );
  });

  it("serves cached Unraid icons read-only and case-insensitively", async () => {
    const iconsPath = mkdtempSync(join(tmpdir(), "dockdeck-icons-"));
    const iconBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    writeFileSync(join(iconsPath, "Media-Service-icon.png"), iconBytes);
    process.env.UNRAID_ICONS_PATH = iconsPath;
    try {
      app = await buildApp({
        repository: new DockDeckRepository(":memory:"),
        serveClient: false,
      });
      const response = await app.inject({
        method: "GET",
        url: "/api/icons/media-service-icon.png",
      });
      expect(response.statusCode).toBe(200);
      expect(response.headers["content-type"]).toContain("image/png");
      expect(response.rawPayload).toEqual(iconBytes);
    } finally {
      await app?.close();
      app = undefined;
      delete process.env.UNRAID_ICONS_PATH;
      rmSync(iconsPath, { recursive: true, force: true });
    }
  });

  it("prunes stale records only after a connected inventory heartbeat", async () => {
    const repository = new DockDeckRepository(":memory:");
    const staleApp: DiscoveredApp = {
      id: "stale-container",
      technicalName: "retired-service",
      displayName: "Retired service",
      image: "retired:latest",
      icon: null,
      status: "offline",
      localUrl: null,
      externalUrl: null,
      detectionSource: "test",
      lastChecked: "2026-07-22T00:00:00.000Z",
    };
    repository.syncDiscovered([staleApp]);
    const degradedState = {
      id: "docker" as const,
      label: "AppOps inventory",
      state: "degraded" as const,
      message: "Niet bereikbaar",
      checkedAt: "2026-07-22T00:00:00.000Z",
    };
    const connectedState = {
      ...degradedState,
      state: "connected" as const,
      message: "0 containers gelezen",
    };
    let inventoryConnected = false;
    const degradedDiscovery = {
      getStates: () => [inventoryConnected ? connectedState : degradedState],
      getWidgetMetrics: () => ({}),
      getServerWidget: () => null,
      discover: async () => ({
        apps: [],
        integrations: [inventoryConnected ? connectedState : degradedState],
      }),
    } as unknown as DiscoveryService;
    app = await buildApp({
      repository,
      discovery: degradedDiscovery,
      serveClient: false,
    });

    await app.inject({ method: "POST", url: "/api/discovery/sync" });
    expect(repository.getApps()).toHaveLength(1);
    inventoryConnected = true;
    await app.inject({ method: "POST", url: "/api/discovery/sync" });
    expect(repository.getApps().some((item) => item.id === staleApp.id)).toBe(
      false,
    );
  });

  it("discovers deterministic containers and defaults them to hidden", async () => {
    app = await buildApp({
      repository: new DockDeckRepository(":memory:"),
      serveClient: false,
    });
    const sync = await app.inject({
      method: "POST",
      url: "/api/discovery/sync",
    });
    expect(sync.statusCode).toBe(200);
    const body = sync.json<{
      apps: Array<{ visible: boolean }>;
      integrations: Array<{ state: string }>;
    }>();
    expect(body.apps.length).toBeGreaterThan(2);
    expect(body.apps.every((item) => item.visible === false)).toBe(true);
    expect(body.integrations.some((item) => item.state === "connected")).toBe(
      true,
    );
    const dashboard = (
      await app.inject({ method: "GET", url: "/api/dashboard" })
    ).json<any>();
    expect(dashboard.widgetCapabilities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          technicalName: "Plex-Media-Server",
          source: "provider",
        }),
      ]),
    );
    expect(dashboard.widgetCapabilities).toHaveLength(dashboard.apps.length);
    expect(dashboard.preferences.showServerWidget).toBe(true);
    expect(dashboard.serverWidget).toMatchObject({
      hostName: "Tower",
      url: "http://host.local:5000",
    });
  });

  it("supports visibility, category, favorites, preferences and import/export flows", async () => {
    app = await buildApp({
      repository: new DockDeckRepository(":memory:"),
      serveClient: false,
    });
    await app.inject({ method: "POST", url: "/api/discovery/sync" });
    const dashboard = (
      await app.inject({ method: "GET", url: "/api/dashboard" })
    ).json<any>();
    const category = (
      await app.inject({
        method: "POST",
        url: "/api/categories",
        payload: { name: "Lab", icon: "FlaskConical", sortOrder: 1 },
      })
    ).json<any>();
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: `/api/apps/${dashboard.apps[0].id}`,
          payload: {
            visible: true,
            widgetEnabled: true,
            widgetSize: "wide",
            widgetShowSummary: false,
            widgetShowInfrastructure: true,
            widgetShowProgress: false,
            categoryId: category.id,
          },
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await app.inject({
          method: "POST",
          url: "/api/favorites",
          payload: {
            name: "OpenAI",
            url: "https://openai.com",
            icon: null,
            categoryId: category.id,
            sortOrder: 0,
          },
        })
      ).statusCode,
    ).toBe(201);
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: "/api/preferences",
          payload: {
            theme: "dark",
            viewMode: "categories",
            accent: "violet",
            density: "spacious",
            contentWidth: "fluid",
            backgroundStyle: "grid",
            wallpaperFit: "cover",
            wallpaperPositionX: 30,
            wallpaperPositionY: 70,
            wallpaperZoom: 120,
            reducedMotion: true,
            showHero: false,
            showStatus: false,
            serverWidgetSize: "compact",
            serverWidgetShowDetails: false,
            serverWidgetChartMetric: "Storage used",
            serverWidgetChartType: "bar",
            serverWidgetChartSamples: 45,
            serverWidgetShowLegend: false,
            serverWidgetHiddenMetrics: ["CPU cores"],
            serverWidgetMetricOrder: ["Storage used", "Array state"],
            serverWidgetStatLimit: 4,
            serverName: "Main Unraid",
            serverUrl: "http://192.0.2.10:5000",
            pollingIntervalMs: 60000,
          },
        })
      ).statusCode,
    ).toBe(200);
    const customized = (
      await app.inject({ method: "GET", url: "/api/dashboard" })
    ).json<any>();
    expect(customized.preferences).toMatchObject({
      accent: "violet",
      density: "spacious",
      contentWidth: "fluid",
      backgroundStyle: "grid",
      wallpaperFit: "cover",
      wallpaperPositionX: 30,
      wallpaperPositionY: 70,
      wallpaperZoom: 120,
      reducedMotion: true,
      showHero: false,
      showStatus: false,
      serverWidgetSize: "compact",
      serverWidgetShowDetails: false,
      serverWidgetChartMetric: "Storage used",
      serverWidgetChartType: "bar",
      serverWidgetChartSamples: 45,
      serverWidgetShowLegend: false,
      serverWidgetHiddenMetrics: ["CPU cores"],
      serverWidgetMetricOrder: ["Storage used", "Array state"],
      serverWidgetStatLimit: 4,
      serverName: "Main Unraid",
      serverUrl: "http://192.0.2.10:5000",
      pollingIntervalMs: 60000,
    });
    expect(customized.serverWidget).toMatchObject({
      hostName: "Main Unraid",
      url: "http://192.0.2.10:5000",
    });
    await app.inject({ method: "POST", url: "/api/discovery/sync" });
    const withWidgets = (
      await app.inject({ method: "GET", url: "/api/dashboard" })
    ).json<any>();
    expect(Object.keys(withWidgets.widgetMetrics)).toContain(
      customized.apps[0].technicalName,
    );
    expect(withWidgets.apps[0]).toMatchObject({
      widgetSize: "wide",
      widgetShowSummary: false,
      widgetShowInfrastructure: true,
      widgetShowProgress: false,
    });
    const exported = await app.inject({ method: "GET", url: "/api/export" });
    expect(exported.headers["content-disposition"]).toContain(
      "dockdeck-backup",
    );
    expect(
      (
        await app.inject({
          method: "POST",
          url: "/api/import",
          payload: exported.json(),
        })
      ).statusCode,
    ).toBe(200);
  });

  it("validates unsafe or malformed input at the API boundary", async () => {
    app = await buildApp({
      repository: new DockDeckRepository(":memory:"),
      serveClient: false,
    });
    expect(
      (
        await app.inject({
          method: "POST",
          url: "/api/favorites",
          payload: { name: "", url: "javascript:alert(1)" },
        })
      ).statusCode,
    ).toBe(400);
    await app.inject({ method: "POST", url: "/api/discovery/sync" });
    const dashboard = (
      await app.inject({ method: "GET", url: "/api/dashboard" })
    ).json<any>();
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: `/api/apps/${dashboard.apps[0].id}`,
          payload: { widgetSize: "billboard" },
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: "/api/preferences",
          payload: { pollingIntervalMs: 100 },
        })
      ).statusCode,
    ).toBe(400);
  });

  it("manages widget ordering, presets and secret-free diagnostics", async () => {
    app = await buildApp({
      repository: new DockDeckRepository(":memory:"),
      serveClient: false,
    });
    await app.inject({ method: "POST", url: "/api/discovery/sync" });
    const dashboard = (
      await app.inject({ method: "GET", url: "/api/dashboard" })
    ).json<any>();
    const first = dashboard.apps[0];
    await app.inject({
      method: "PATCH",
      url: `/api/apps/${first.id}`,
      payload: {
        widgetEnabled: true,
        widgetOrder: 20,
        widgetShowSparkline: true,
        widgetChartMetric: "CPU",
        widgetChartType: "area",
        widgetChartSamples: 30,
        widgetShowLegend: false,
        widgetMetricStyles: { CPU: "gauge", Memory: "progress" },
        widgetStatLimit: 4,
        widgetMetricOrder: ["CPU", "Memory"],
        widgetHiddenMetrics: ["Processes", "Uptime"],
        widgetPrimaryMetric: "CPU",
        widgetCustomLabel: "Priority workload",
        widgetWarningMetric: "cpu",
        widgetWarningDirection: "above",
        widgetWarningThreshold: 70,
        widgetRefreshIntervalMs: 60000,
      },
    });
    expect(
      (
        await app.inject({
          method: "PUT",
          url: "/api/widget-layout",
          payload: {
            items: [
              { id: "server", kind: "server", order: 20 },
              { id: first.id, kind: "app", order: 10 },
            ],
          },
        })
      ).statusCode,
    ).toBe(200);
    const preset = (
      await app.inject({
        method: "POST",
        url: "/api/layout-presets",
        payload: { name: "Maintenance" },
      })
    ).json<any>();
    expect(preset.configuration.apps[0]).toMatchObject({
      appId: first.id,
      widgetOrder: 10,
      widgetPrimaryMetric: "CPU",
      widgetHiddenMetrics: ["Processes", "Uptime"],
      widgetRefreshIntervalMs: 60000,
    });
    const exported = await app.inject({
      method: "GET",
      url: `/api/layout-presets/${preset.id}/export`,
    });
    expect(exported.statusCode).toBe(200);
    expect(exported.json()).toMatchObject({ version: 1, name: "Maintenance" });
    const diagnostics = await app.inject({
      method: "GET",
      url: "/api/diagnostics",
    });
    expect(diagnostics.statusCode).toBe(200);
    expect(diagnostics.json()).toMatchObject({
      database: "connected",
      enabledWidgets: 1,
      pwa: "enabled",
    });
    expect(diagnostics.body).not.toMatch(/token|password|secret/i);
  });

  it("keeps legacy layout imports permissive while profile imports stay strict", async () => {
    const repository = new DockDeckRepository(":memory:");
    app = await buildApp({ repository, serveClient: false });
    const preset = repository.createLayoutPreset({ name: "Legacy source" });
    const configuration = {
      ...preset.configuration,
      apps: [
        {
          appId: "a".repeat(300),
          widgetEnabled: true,
          widgetOrder: 0,
          widgetSize: "compact",
          widgetShowSummary: true,
          widgetShowMetrics: true,
          widgetShowInfrastructure: false,
          widgetShowProgress: false,
          widgetShowSparkline: false,
          widgetChartMetric: "auto",
          widgetChartType: "line",
          widgetChartSamples: 20,
          widgetShowLegend: true,
          widgetMetricStyles: {},
          widgetStatLimit: 6,
          widgetMetricOrder: [],
          widgetHiddenMetrics: [],
          widgetPrimaryMetric: null,
          widgetCustomLabel: null,
          widgetWarningMetric: "none",
          widgetWarningDirection: "above",
          widgetWarningThreshold: null,
          widgetRefreshIntervalMs: 30_000,
          legacyWidgetField: "strip me",
        },
      ],
      server: { ...preset.configuration.server, legacyServerField: true },
      legacyConfigurationField: true,
    };
    const importedPreset = await app.inject({
      method: "POST",
      url: "/api/layout-presets/import",
      payload: { version: 1, name: "Legacy import", configuration },
    });

    expect(importedPreset.statusCode).toBe(201);
    expect(importedPreset.json<any>().configuration).toMatchObject({
      apps: [{ appId: "a".repeat(300) }],
    });
    expect(importedPreset.json<any>().configuration).not.toHaveProperty(
      "legacyConfigurationField",
    );
    expect(importedPreset.json<any>().configuration.apps[0]).not.toHaveProperty(
      "legacyWidgetField",
    );
    expect(importedPreset.json<any>().configuration.server).not.toHaveProperty(
      "legacyServerField",
    );

    const profile = repository.createDashboardProfile({
      name: "Strict profile",
    });
    const strictConfiguration = {
      ...profile.configuration,
      layout: {
        ...profile.configuration.layout,
        server: {
          ...profile.configuration.layout.server,
          legacyServerField: true,
        },
      },
    };
    const importedProfile = await app.inject({
      method: "POST",
      url: "/api/profiles/import",
      payload: {
        version: 1,
        name: "Invalid strict profile",
        configuration: strictConfiguration,
      },
    });
    expect(importedProfile.statusCode).toBe(400);
  });

  it("manages named dashboard profiles through bounded API routes", async () => {
    const repository = new DockDeckRepository(":memory:");
    repository.syncDiscovered([
      {
        id: "profile-app",
        technicalName: "profile-service",
        displayName: "Profile service",
        image: "example/profile-service:latest",
        icon: null,
        status: "online",
        localUrl: "http://service.test",
        externalUrl: null,
        detectionSource: "test",
        lastChecked: "2026-09-23T00:00:00.000Z",
      },
    ]);
    const category = repository.createCategory({
      name: "Media",
      icon: "Play",
      sortOrder: 10,
    });
    repository.updateApp("profile-app", {
      visible: true,
      categoryId: category.id,
      sortOrder: 6,
      widgetEnabled: true,
      widgetSize: "wide",
      widgetOrder: 11,
    });
    const favorite = repository.createFavorite({
      name: "Docs",
      url: "https://docs.example.test",
      icon: null,
      categoryId: category.id,
      sortOrder: 2,
    });
    repository.updatePreferences({ theme: "dark", accent: "ocean" });
    app = await buildApp({ repository, serveClient: false });

    const created = await app.inject({
      method: "POST",
      url: "/api/profiles",
      payload: { name: "Evening" },
    });
    expect(created.statusCode).toBe(201);
    const profile = created.json<any>();
    expect(profile.configuration).toMatchObject({
      apps: [
        {
          appId: "profile-app",
          visible: true,
          categoryId: category.id,
          sortOrder: 6,
        },
      ],
      categories: expect.arrayContaining([
        { categoryId: category.id, sortOrder: 10 },
      ]),
      favorites: [
        { favoriteId: favorite.id, categoryId: category.id, sortOrder: 2 },
      ],
      preferences: { theme: "dark", accent: "ocean" },
    });
    expect(JSON.stringify(profile.configuration)).not.toContain(
      "docs.example.test",
    );
    expect(
      (await app.inject({ method: "GET", url: "/api/profiles" })).json(),
    ).toEqual([profile]);
    expect(
      (await app.inject({ method: "GET", url: "/api/dashboard" })).json<any>()
        .profiles,
    ).toEqual([
      {
        id: profile.id,
        name: profile.name,
        createdAt: profile.createdAt,
        updatedAt: profile.updatedAt,
      },
    ]);
    expect(
      (
        await app.inject({ method: "GET", url: `/api/profiles/${profile.id}` })
      ).json(),
    ).toEqual(profile);
    expect(
      (
        await app.inject({
          method: "POST",
          url: "/api/profiles",
          payload: { name: " evening " },
        })
      ).statusCode,
    ).toBe(409);

    await app.inject({
      method: "PATCH",
      url: "/api/preferences",
      payload: { theme: "light", accent: "coral" },
    });
    await app.inject({
      method: "PATCH",
      url: "/api/apps/profile-app",
      payload: {
        visible: false,
        categoryId: null,
        sortOrder: 40,
        widgetEnabled: false,
      },
    });
    await app.inject({
      method: "PATCH",
      url: `/api/categories/${category.id}`,
      payload: { sortOrder: 30 },
    });
    await app.inject({
      method: "PATCH",
      url: `/api/favorites/${favorite.id}`,
      payload: { categoryId: null, sortOrder: 20 },
    });
    const applied = await app.inject({
      method: "POST",
      url: `/api/profiles/${profile.id}/apply`,
    });
    expect(applied.statusCode).toBe(200);
    expect(repository.getApps()[0]).toMatchObject({
      visible: true,
      categoryId: category.id,
      sortOrder: 6,
      widgetEnabled: true,
      widgetSize: "wide",
      widgetOrder: 11,
    });
    expect(repository.getCategories()[0]?.sortOrder).toBe(10);
    expect(repository.getFavorites()[0]).toMatchObject({
      categoryId: category.id,
      sortOrder: 2,
    });
    expect(repository.getPreferences()).toMatchObject({
      theme: "dark",
      accent: "ocean",
    });

    const renamed = await app.inject({
      method: "PATCH",
      url: `/api/profiles/${profile.id}`,
      payload: { name: "Late shift" },
    });
    expect(renamed.statusCode).toBe(200);
    expect(renamed.json()).toMatchObject({
      name: "Late shift",
      id: profile.id,
    });
    const exported = await app.inject({
      method: "GET",
      url: `/api/profiles/${profile.id}/export`,
    });
    expect(exported.statusCode).toBe(200);
    expect(exported.json()).toMatchObject({ version: 1, name: "Late shift" });
    const imported = await app.inject({
      method: "POST",
      url: "/api/profiles/import",
      payload: { ...exported.json<any>(), name: "Imported copy" },
    });
    expect(imported.statusCode).toBe(201);
    expect(imported.json()).toMatchObject({
      name: "Imported copy",
      configuration: profile.configuration,
    });
    expect(
      (
        await app.inject({
          method: "POST",
          url: "/api/profiles/import",
          payload: exported.json(),
        })
      ).statusCode,
    ).toBe(409);
    const backup = await app.inject({ method: "GET", url: "/api/export" });
    expect(backup.json().profiles).toHaveLength(2);
    expect(
      (
        await app.inject({
          method: "POST",
          url: "/api/import",
          headers: { "content-type": "application/json" },
          payload: backup.body.padEnd(1024 * 1024 + 1),
        })
      ).statusCode,
    ).toBe(200);
    expect(repository.getDashboardProfiles()).toHaveLength(2);

    const oldBackup = { ...backup.json() };
    delete oldBackup.profiles;
    expect(
      (
        await app.inject({
          method: "POST",
          url: "/api/import",
          payload: oldBackup,
        })
      ).statusCode,
    ).toBe(200);
    expect(repository.getDashboardProfiles()).toEqual([]);

    const disposable = await app.inject({
      method: "POST",
      url: "/api/profiles",
      payload: { name: "Disposable" },
    });
    const disposableId = disposable.json<any>().id;
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/profiles/${disposableId}`,
        })
      ).statusCode,
    ).toBe(204);
    expect(
      (
        await app.inject({
          method: "GET",
          url: `/api/profiles/${disposableId}`,
        })
      ).statusCode,
    ).toBe(404);
  });

  it("rejects malformed profile backups without partially importing data", async () => {
    const repository = new DockDeckRepository(":memory:");
    repository.createCategory({
      name: "Keep me",
      icon: "Layers3",
      sortOrder: 0,
    });
    const keptProfile = repository.createDashboardProfile({
      name: "Keep this profile",
    });
    app = await buildApp({ repository, serveClient: false });
    const before = repository.export();
    const invalidConfiguration = {
      ...keptProfile.configuration,
      layout: {
        ...keptProfile.configuration.layout,
        server: {
          ...keptProfile.configuration.layout.server,
          unexpectedLayoutField: true,
        },
      },
    };
    const invalidBackup = {
      ...before,
      categories: [],
      profiles: [
        {
          id: "invalid-profile",
          name: "Invalid",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          configuration: invalidConfiguration,
        },
      ],
    };

    const invalidProfileImport = await app.inject({
      method: "POST",
      url: "/api/profiles/import",
      payload: {
        version: 1,
        name: "Invalid profile import",
        configuration: invalidConfiguration,
      },
    });
    expect(invalidProfileImport.statusCode).toBe(400);

    const response = await app.inject({
      method: "POST",
      url: "/api/import",
      payload: invalidBackup,
    });
    expect(response.statusCode).toBe(400);
    expect(repository.getCategories()).toEqual(before.categories);
    expect(repository.getDashboardProfiles()).toEqual(before.profiles);
  });

  it("removes an app from DockDeck without rediscovering it", async () => {
    app = await buildApp({
      repository: new DockDeckRepository(":memory:"),
      serveClient: false,
    });
    await app.inject({ method: "POST", url: "/api/discovery/sync" });
    const initial = (
      await app.inject({ method: "GET", url: "/api/dashboard" })
    ).json<any>();
    const removed = initial.apps[0];
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/apps/${removed.id}`,
        })
      ).statusCode,
    ).toBe(204);
    await app.inject({ method: "POST", url: "/api/discovery/sync" });
    const afterSync = (
      await app.inject({ method: "GET", url: "/api/dashboard" })
    ).json<any>();
    expect(
      afterSync.apps.some(
        (item: { technicalName: string }) =>
          item.technicalName === removed.technicalName,
      ),
    ).toBe(false);
    expect(
      (await app.inject({ method: "GET", url: "/api/export" })).json<any>()
        .removedApps,
    ).toContain(removed.technicalName);
  });

  it("accepts provider credentials without returning or exporting their values", async () => {
    app = await buildApp({
      repository: new DockDeckRepository(":memory:"),
      serveClient: false,
    });
    await app.inject({ method: "POST", url: "/api/discovery/sync" });
    const initial = (
      await app.inject({ method: "GET", url: "/api/dashboard" })
    ).json<any>();
    const plex = initial.apps.find(
      (item: { technicalName: string }) =>
        item.technicalName === "Plex-Media-Server",
    );
    await app.inject({
      method: "PATCH",
      url: `/api/apps/${plex.id}`,
      payload: { widgetEnabled: true },
    });
    await app.inject({ method: "POST", url: "/api/discovery/sync" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        return new Response(
          JSON.stringify({
            MediaContainer: url.includes("status/sessions")
              ? { size: 1, Metadata: [{ TranscodeSession: {} }] }
              : { size: 2 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }),
    );
    const opaqueValue = "opaque-test-value";
    const rejected = await app.inject({
      method: "PUT",
      url: "/api/integrations/widget-Plex-Media-Server/credentials",
      headers: { origin: "http://foreign.test", host: "dockdeck.test" },
      payload: {
        values: {
          PLEX_URL: "http://plex.test",
          PLEX_TOKEN: opaqueValue,
        },
      },
    });
    expect(rejected.statusCode).toBe(403);
    expect(process.env.PLEX_TOKEN).toBeUndefined();
    const saved = await app.inject({
      method: "PUT",
      url: "/api/integrations/widget-Plex-Media-Server/credentials",
      headers: { origin: "http://dockdeck.test", host: "dockdeck.test" },
      payload: {
        values: {
          PLEX_URL: "http://plex.test",
          PLEX_TOKEN: opaqueValue,
        },
      },
    });
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toEqual({ saved: true });
    const dashboard = await app.inject({
      method: "GET",
      url: "/api/dashboard",
    });
    const exported = await app.inject({ method: "GET", url: "/api/export" });
    expect(dashboard.body).not.toContain(opaqueValue);
    expect(exported.body).not.toContain(opaqueValue);
    expect(
      dashboard.json<any>().widgetMetrics["Plex-Media-Server"].provider,
    ).toMatchObject({
      kind: "plex",
      summary: "1 active stream",
    });
  });

  it("configures GET-only metrics for an app without a native provider", async () => {
    const repository = new DockDeckRepository(":memory:");
    repository.syncDiscovered([
      {
        id: "plain-service",
        technicalName: "plain-service",
        displayName: "Plain service",
        image: "example/plain:latest",
        icon: null,
        status: "online",
        localUrl: "http://plain.test",
        externalUrl: null,
        detectionSource: "test",
        lastChecked: "2026-07-14T00:00:00.000Z",
      },
    ]);
    app = await buildApp({
      repository,
      serveClient: false,
    });
    const initial = (
      await app.inject({ method: "GET", url: "/api/dashboard" })
    ).json<any>();
    const plain = initial.apps.find(
      (item: { technicalName: string }) =>
        item.technicalName === "plain-service",
    );
    expect(plain).toBeDefined();
    if (!plain) return;
    await app.inject({
      method: "PATCH",
      url: `/api/apps/${plain.id}`,
      payload: { widgetEnabled: true },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
        expect(init?.method).toBe("GET");
        expect(init?.headers).toMatchObject({
          Authorization: "Bearer opaque-custom-token",
        });
        return new Response(
          JSON.stringify({
            summary: "42 jobs processed",
            stats: [
              { label: "Jobs", value: 42, tone: "positive" },
              { label: "Failures", value: 0 },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }),
    );
    const saved = await app.inject({
      method: "PUT",
      url: "/api/integrations/widget-plain-service/credentials",
      headers: { origin: "http://dockdeck.test", host: "dockdeck.test" },
      payload: {
        values: {
          CUSTOM_WIDGET_PLAIN_SERVICE_URL: "http://plain.test/metrics",
          CUSTOM_WIDGET_PLAIN_SERVICE_TOKEN: "opaque-custom-token",
        },
      },
    });
    expect(saved.statusCode).toBe(200);
    const dashboard = await app.inject({
      method: "GET",
      url: "/api/dashboard",
    });
    expect(
      dashboard.json<any>().widgetMetrics["plain-service"].provider,
    ).toMatchObject({
      kind: "custom",
      summary: "42 jobs processed",
      stats: [
        { label: "Jobs", value: "42", tone: "positive" },
        { label: "Failures", value: "0" },
      ],
    });
    expect(dashboard.body).not.toContain("opaque-custom-token");
    const cleared = await app.inject({
      method: "PUT",
      url: "/api/integrations/widget-plain-service/credentials",
      headers: { origin: "http://dockdeck.test", host: "dockdeck.test" },
      payload: {
        values: { CUSTOM_WIDGET_PLAIN_SERVICE_TOKEN: "" },
      },
    });
    expect(cleared.statusCode).toBe(200);
    expect(process.env.CUSTOM_WIDGET_PLAIN_SERVICE_TOKEN).toBe("");
  });
});
