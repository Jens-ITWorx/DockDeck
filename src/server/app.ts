import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance } from "fastify";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import {
  appPatchSchema,
  appReviewInputSchema,
  categoryInputSchema,
  dashboardProfileImportSchema,
  dashboardProfileInputSchema,
  favoriteInputSchema,
  importSchema,
  integrationCredentialInputSchema,
  layoutPresetImportSchema,
  layoutPresetInputSchema,
  preferencesPatchSchema,
  widgetLayoutInputSchema,
} from "../shared/contracts.js";
import { maxBackupBytes } from "../shared/limits.js";
import { registerOperatorAuth } from "./auth.js";
import { buildInfo } from "./build-info.js";
import {
  DashboardProfileLimitError,
  DashboardProfileNameConflictError,
  DockDeckRepository,
} from "./database.js";
import { DiscoveryService } from "./integrations/discovery.js";
import { ProviderWidgetService } from "./integrations/provider-widgets.js";
import { WallpaperStore } from "./wallpaper.js";
import { WeatherService } from "./weather.js";

export interface AppOptions {
  repository?: DockDeckRepository;
  discovery?: DiscoveryService;
  serveClient?: boolean;
  providerWidgets?: ProviderWidgetService;
  wallpaperStore?: WallpaperStore;
  weather?: WeatherService;
}

const errorBody = (message: string) => ({ error: message });

export async function buildApp(
  options: AppOptions = {},
): Promise<FastifyInstance> {
  const app = Fastify({ logger: process.env.NODE_ENV !== "test" });
  const repository = options.repository ?? new DockDeckRepository();
  const discovery = options.discovery ?? new DiscoveryService();
  const providerWidgets =
    options.providerWidgets ?? new ProviderWidgetService();
  const wallpaperStore =
    options.wallpaperStore ??
    new WallpaperStore(
      process.env.WALLPAPER_DIRECTORY ??
        dirname(resolve(process.env.DATABASE_PATH ?? "./data/dockdeck.db")),
    );
  const weather = options.weather ?? new WeatherService();

  registerOperatorAuth(app);

  app.addContentTypeParser(
    ["image/png", "image/jpeg", "image/webp"],
    { parseAs: "buffer", bodyLimit: 8 * 1024 * 1024 },
    (_request, body, done) => done(null, body),
  );

  const integrationStates = () => [
    ...discovery.getStates(),
    ...providerWidgets.getStates(),
  ];
  const widgetMetrics = () => {
    const providers = providerWidgets.getWidgets();
    return Object.fromEntries(
      repository
        .getApps()
        .filter((item) => item.widgetEnabled)
        .map((item) => {
          const metric = discovery.getWidgetMetrics()[item.technicalName];
          const provider = providers[item.technicalName];
          const base = metric ?? {
            statusText:
              item.status === "online" ? "Container online" : "No live data",
            cpuPercent: null,
            memoryUsageBytes: null,
            memoryLimitBytes: null,
            networkRxBytes: null,
            networkTxBytes: null,
            networkRxBytesPerSecond: null,
            networkTxBytesPerSecond: null,
            pids: null,
            updatedAt: provider?.updatedAt ?? null,
            freshness: provider?.freshness ?? "unavailable",
            history: [],
          };
          return [
            item.technicalName,
            provider
              ? {
                  ...base,
                  provider,
                  freshness: provider.freshness,
                }
              : base,
          ];
        }),
    );
  };

  app.setErrorHandler((error, _request, reply) => {
    const cause = error as Error & { statusCode?: number; issues?: unknown };
    const status = cause.issues ? 400 : (cause.statusCode ?? 500);
    app.log.error({ err: cause, status }, "Request failed");
    return reply
      .status(status)
      .send(
        errorBody(
          status === 500
            ? "Er ging iets mis. Probeer het opnieuw."
            : cause.message,
        ),
      );
  });

  // Unauthenticated by design: expose only aggregate counts, never integration
  // names, labels or messages, so the endpoint does not reveal service topology.
  app.get("/api/health", async () => {
    const integrations = { connected: 0, degraded: 0, disabled: 0 };
    for (const { state } of integrationStates()) integrations[state] += 1;
    return { status: "ok", ...buildInfo, integrations };
  });

  const performDiscoverySync = async () => {
    const widgetApps = repository
      .getApps()
      .filter((item) => item.widgetEnabled)
      .map((item) => ({
        technicalName: item.technicalName,
        refreshIntervalMs: item.widgetRefreshIntervalMs,
      }));
    const result = await discovery.discover(
      repository.getPreferences().externalAccess,
      widgetApps,
    );
    const inventoryIsAuthoritative = result.integrations.some(
      (integration) =>
        integration.id === "docker" && integration.state === "connected",
    );
    repository.syncDiscovered(result.apps, {
      removeMissing: inventoryIsAuthoritative,
    });
    await providerWidgets.refresh(repository.getApps());
    return { apps: repository.getApps(), integrations: integrationStates() };
  };
  let discoverySync: ReturnType<typeof performDiscoverySync> | null = null;

  app.post("/api/discovery/sync", async () => {
    discoverySync ??= performDiscoverySync();
    try {
      return await discoverySync;
    } finally {
      discoverySync = null;
    }
  });

  app.get("/api/dashboard", async () => {
    const preferences = repository.getPreferences();
    const serverWidget = discovery.getServerWidget();
    return {
      apps: repository.getApps(),
      categories: repository.getCategories(),
      favorites: repository.getFavorites(),
      preferences,
      integrations: integrationStates(),
      widgetMetrics: widgetMetrics(),
      widgetCapabilities: providerWidgets.getCapabilities(repository.getApps()),
      serverWidget: serverWidget
        ? {
            ...serverWidget,
            hostName: preferences.serverName,
            url: preferences.serverUrl,
          }
        : null,
      layoutPresets: repository.getLayoutPresets(),
      profiles: repository.getDashboardProfileSummaries(),
      wallpaper: wallpaperStore.describe(),
    };
  });

  app.post("/api/widgets/audit", async () => {
    await providerWidgets.refresh(repository.getApps(), true);
    return { integrations: integrationStates() };
  });

  app.post("/api/widgets/enable-all", async () => ({
    apps: repository.enableAllWidgets(),
  }));

  app.get("/api/weather", async (_request, reply) => {
    const preferences = repository.getPreferences();
    if (!preferences.weatherEnabled) return reply.status(204).send();
    if (process.env.MOCK_WEATHER === "true")
      return {
        location: preferences.weatherLocation,
        temperatureC: 21.4,
        weatherCode: 1,
        isDay: true,
        summary: "Licht bewolkt",
        updatedAt: new Date().toISOString(),
      };
    try {
      return await weather.current(
        preferences.weatherLocation,
        preferences.weatherLatitude,
        preferences.weatherLongitude,
      );
    } catch {
      return reply
        .status(503)
        .send(errorBody("Weerdata is tijdelijk niet beschikbaar"));
    }
  });

  app.get("/api/wallpaper", async (_request, reply) => {
    const file = wallpaperStore.read();
    if (!file)
      return reply.status(404).send(errorBody("Geen wallpaper ingesteld"));
    return reply
      .header("content-type", file.contentType)
      .header("cache-control", "public, max-age=3600")
      .send(file.body);
  });

  app.put("/api/wallpaper", async (request, reply) => {
    if (!Buffer.isBuffer(request.body))
      return reply.status(415).send(errorBody("Gebruik PNG, JPEG of WebP"));
    return reply.status(201).send(wallpaperStore.save(request.body));
  });

  app.delete("/api/wallpaper", async (_request, reply) => {
    wallpaperStore.remove();
    return reply.status(204).send();
  });

  app.post("/api/apps/review", async (request, reply) => {
    const input = appReviewInputSchema.parse(request.body);
    if (!repository.reviewApps(input))
      return reply
        .status(409)
        .send(
          errorBody(
            "Een geselecteerde app of categorie is niet meer beschikbaar. Vernieuw de lijst.",
          ),
        );
    return reply.status(204).send();
  });

  app.patch<{ Params: { id: string } }>(
    "/api/apps/:id",
    async (request, reply) => {
      const patch = appPatchSchema.parse(request.body);
      const current = repository
        .getApps()
        .find((item) => item.id === request.params.id);
      if (!current)
        return reply.status(404).send(errorBody("App niet gevonden"));
      const updated = repository.updateApp(request.params.id, patch);
      return updated;
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/api/apps/:id",
    async (request, reply) => {
      if (!repository.removeApp(request.params.id))
        return reply.status(404).send(errorBody("App niet gevonden"));
      await providerWidgets.refresh(repository.getApps());
      return reply.status(204).send();
    },
  );

  app.post("/api/categories", async (request, reply) =>
    reply
      .status(201)
      .send(repository.createCategory(categoryInputSchema.parse(request.body))),
  );
  app.post("/api/categories/organize", async () =>
    repository.organizeAppCategories(),
  );
  app.patch<{ Params: { id: string } }>(
    "/api/categories/:id",
    async (request) =>
      repository.updateCategory(
        request.params.id,
        categoryInputSchema.partial().parse(request.body),
      ),
  );
  app.delete<{ Params: { id: string } }>(
    "/api/categories/:id",
    async (request, reply) => {
      repository.deleteCategory(request.params.id);
      return reply.status(204).send();
    },
  );

  app.post("/api/favorites", async (request, reply) =>
    reply
      .status(201)
      .send(repository.createFavorite(favoriteInputSchema.parse(request.body))),
  );
  app.patch<{ Params: { id: string } }>("/api/favorites/:id", async (request) =>
    repository.updateFavorite(
      request.params.id,
      favoriteInputSchema.partial().parse(request.body),
    ),
  );
  app.delete<{ Params: { id: string } }>(
    "/api/favorites/:id",
    async (request, reply) => {
      repository.deleteFavorite(request.params.id);
      return reply.status(204).send();
    },
  );

  app.patch("/api/preferences", async (request) =>
    repository.updatePreferences(preferencesPatchSchema.parse(request.body)),
  );

  app.put("/api/widget-layout", async (request) => {
    repository.updateWidgetLayout(widgetLayoutInputSchema.parse(request.body));
    return { saved: true };
  });

  app.post("/api/layout-presets", async (request, reply) =>
    reply
      .status(201)
      .send(
        repository.createLayoutPreset(
          layoutPresetInputSchema.parse(request.body),
        ),
      ),
  );
  app.post<{ Params: { id: string } }>(
    "/api/layout-presets/:id/apply",
    async (request, reply) => {
      if (!repository.applyLayoutPreset(request.params.id))
        return reply.status(404).send(errorBody("Layout preset not found"));
      return { applied: true };
    },
  );
  app.delete<{ Params: { id: string } }>(
    "/api/layout-presets/:id",
    async (request, reply) => {
      if (!repository.deleteLayoutPreset(request.params.id))
        return reply.status(404).send(errorBody("Layout preset not found"));
      return reply.status(204).send();
    },
  );
  app.get<{ Params: { id: string } }>(
    "/api/layout-presets/:id/export",
    async (request, reply) => {
      const preset = repository
        .getLayoutPresets()
        .find((item) => item.id === request.params.id);
      if (!preset)
        return reply.status(404).send(errorBody("Layout preset not found"));
      reply.header(
        "content-disposition",
        `attachment; filename="dockdeck-layout-${preset.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json"`,
      );
      return {
        version: 1,
        name: preset.name,
        configuration: preset.configuration,
      };
    },
  );
  app.post("/api/layout-presets/import", async (request, reply) =>
    reply
      .status(201)
      .send(
        repository.importLayoutPreset(
          layoutPresetImportSchema.parse(request.body),
        ),
      ),
  );

  app.get("/api/profiles", async () => repository.getDashboardProfiles());
  app.post("/api/profiles", async (request, reply) => {
    try {
      return reply
        .status(201)
        .send(
          repository.createDashboardProfile(
            dashboardProfileInputSchema.parse(request.body),
          ),
        );
    } catch (error) {
      if (error instanceof DashboardProfileNameConflictError)
        return reply
          .status(409)
          .send(errorBody("A dashboard profile with this name already exists"));
      if (error instanceof DashboardProfileLimitError)
        return reply
          .status(409)
          .send(errorBody("The dashboard profile limit has been reached"));
      throw error;
    }
  });
  app.get<{ Params: { id: string } }>(
    "/api/profiles/:id",
    async (request, reply) => {
      const profile = repository.getDashboardProfile(request.params.id);
      if (!profile)
        return reply.status(404).send(errorBody("Dashboard profile not found"));
      return profile;
    },
  );
  app.patch<{ Params: { id: string } }>(
    "/api/profiles/:id",
    async (request, reply) => {
      try {
        const profile = repository.updateDashboardProfile(
          request.params.id,
          dashboardProfileInputSchema.parse(request.body),
        );
        if (!profile)
          return reply
            .status(404)
            .send(errorBody("Dashboard profile not found"));
        return profile;
      } catch (error) {
        if (error instanceof DashboardProfileNameConflictError)
          return reply
            .status(409)
            .send(
              errorBody("A dashboard profile with this name already exists"),
            );
        throw error;
      }
    },
  );
  app.delete<{ Params: { id: string } }>(
    "/api/profiles/:id",
    async (request, reply) => {
      if (!repository.deleteDashboardProfile(request.params.id))
        return reply.status(404).send(errorBody("Dashboard profile not found"));
      return reply.status(204).send();
    },
  );
  app.post<{ Params: { id: string } }>(
    "/api/profiles/:id/apply",
    async (request, reply) => {
      if (!repository.applyDashboardProfile(request.params.id))
        return reply
          .status(404)
          .send(errorBody("Dashboard profile not found or invalid"));
      return { applied: true };
    },
  );
  app.get<{ Params: { id: string } }>(
    "/api/profiles/:id/export",
    async (request, reply) => {
      const profile = repository.getDashboardProfile(request.params.id);
      if (!profile)
        return reply.status(404).send(errorBody("Dashboard profile not found"));
      reply.header(
        "content-disposition",
        `attachment; filename="dockdeck-profile-${profile.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json"`,
      );
      return {
        version: 1,
        name: profile.name,
        configuration: profile.configuration,
      };
    },
  );
  app.post("/api/profiles/import", async (request, reply) => {
    try {
      return reply
        .status(201)
        .send(
          repository.importDashboardProfile(
            dashboardProfileImportSchema.parse(request.body),
          ),
        );
    } catch (error) {
      if (error instanceof DashboardProfileNameConflictError)
        return reply
          .status(409)
          .send(errorBody("A dashboard profile with this name already exists"));
      if (error instanceof DashboardProfileLimitError)
        return reply
          .status(409)
          .send(errorBody("The dashboard profile limit has been reached"));
      throw error;
    }
  });

  app.get("/api/diagnostics", async () => {
    const metrics = Object.values(widgetMetrics());
    const integrations = integrationStates();
    return {
      status: integrations.some((item) => item.state === "degraded")
        ? "degraded"
        : "healthy",
      generatedAt: new Date().toISOString(),
      version: buildInfo.version,
      database: "connected",
      enabledWidgets: repository.getApps().filter((item) => item.widgetEnabled)
        .length,
      staleWidgets: metrics.filter((metric) => metric.freshness === "stale")
        .length,
      unavailableWidgets: metrics.filter(
        (metric) => metric.freshness === "unavailable",
      ).length,
      integrations: integrations.map(({ id, label, state, checkedAt }) => ({
        id,
        label,
        state,
        checkedAt,
      })),
      unraidNative: integrations.some(
        (item) => item.id === "unraid-native" && item.state === "connected",
      )
        ? "connected"
        : "unavailable",
      pwa: "enabled",
    };
  });

  app.put<{ Params: { id: string } }>(
    "/api/integrations/:id/credentials",
    async (request, reply) => {
      const origin = request.headers.origin;
      if (origin) {
        try {
          if (new URL(origin).host !== request.headers.host)
            return reply.status(403).send(errorBody("Origin not allowed"));
        } catch {
          return reply.status(403).send(errorBody("Origin not allowed"));
        }
      }
      const parsed = integrationCredentialInputSchema.safeParse(request.body);
      if (!parsed.success)
        return reply
          .status(400)
          .send(errorBody("Credential fields are invalid"));
      const target = repository
        .getApps()
        .find((item) => `widget-${item.technicalName}` === request.params.id);
      if (!target)
        return reply.status(404).send(errorBody("Integration not found"));
      try {
        providerWidgets.configure(target, parsed.data.values);
      } catch {
        return reply
          .status(400)
          .send(errorBody("Credential configuration is invalid"));
      }
      await providerWidgets.refresh(repository.getApps());
      return { saved: true };
    },
  );

  app.get("/api/export", async (_request, reply) => {
    reply.header(
      "content-disposition",
      `attachment; filename="dockdeck-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    );
    return repository.export();
  });
  app.post("/api/import", { bodyLimit: maxBackupBytes }, async (request) => {
    repository.import(importSchema.parse(request.body));
    return { imported: true };
  });

  const unraidIconsPath = resolve(
    process.env.UNRAID_ICONS_PATH ?? "/unraid-icons",
  );
  const iconFiles = existsSync(unraidIconsPath)
    ? new Map(
        readdirSync(unraidIconsPath).map((name) => [
          name.toLocaleLowerCase(),
          name,
        ]),
      )
    : new Map<string, string>();
  const iconMimeTypes: Record<string, string> = {
    ".gif": "image/gif",
    ".ico": "image/x-icon",
    ".jpeg": "image/jpeg",
    ".jpg": "image/jpeg",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".webp": "image/webp",
  };
  app.get<{ Params: { name: string } }>(
    "/api/icons/:name",
    (request, reply) => {
      const requestedName = request.params.name;
      if (basename(requestedName) !== requestedName)
        return reply.status(404).send(errorBody("Icoon niet gevonden"));
      const fileName = iconFiles.get(requestedName.toLocaleLowerCase());
      const mimeType = fileName
        ? iconMimeTypes[extname(fileName).toLocaleLowerCase()]
        : undefined;
      if (!fileName || !mimeType)
        return reply.status(404).send(errorBody("Icoon niet gevonden"));
      return reply
        .type(mimeType)
        .header("cache-control", "public, max-age=86400, immutable")
        .send(readFileSync(join(unraidIconsPath, fileName)));
    },
  );

  const clientPath = resolve("dist/client");
  if (options.serveClient !== false && existsSync(clientPath)) {
    await app.register(fastifyStatic, { root: clientPath, wildcard: false });
    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith("/api/"))
        return reply.status(404).send(errorBody("Endpoint niet gevonden"));
      return reply.sendFile("index.html");
    });
  }

  app.addHook("onClose", async () => repository.close());
  return app;
}
