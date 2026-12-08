import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import { DockDeckRepository, type DiscoveredApp } from "../server/database.js";

const tempDirs: string[] = [];
const discovered: DiscoveredApp = {
  id: "container-1",
  technicalName: "example",
  displayName: "Example",
  image: "example:latest",
  icon: null,
  status: "online",
  localUrl: "http://host.local:8080",
  externalUrl: null,
  detectionSource: "test",
  lastChecked: "2026-07-14T00:00:00.000Z",
};

afterEach(() => {
  while (tempDirs.length)
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

describe("SQLite repository", () => {
  it("migrates a new database and keeps newly discovered apps hidden", () => {
    const repository = new DockDeckRepository(":memory:");
    repository.syncDiscovered([discovered]);
    expect(repository.getApps()[0]).toMatchObject({
      visible: false,
      widgetEnabled: false,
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
      displayName: "Example",
      status: "online",
      isNew: true,
    });
    expect(repository.getApps()[0]?.discoveredAt).toEqual(expect.any(String));
    expect(repository.getPreferences()).toMatchObject({
      theme: "light",
      viewMode: "overview",
      accent: "coral",
      density: "comfortable",
      contentWidth: "wide",
      backgroundStyle: "aurora",
      wallpaperFit: "contain",
      wallpaperPositionX: 50,
      wallpaperPositionY: 50,
      wallpaperZoom: 100,
      showHero: true,
      showStatus: true,
      serverWidgetSize: "standard",
      serverWidgetShowStats: true,
      serverWidgetShowDetails: true,
      serverWidgetShowProgress: true,
      serverWidgetShowNative: true,
      serverWidgetShowChart: true,
      serverWidgetChartMetric: "Running containers",
      serverWidgetChartType: "area",
      serverWidgetChartSamples: 20,
      serverWidgetShowLegend: true,
      serverWidgetHiddenMetrics: [],
      serverWidgetMetricOrder: [],
      serverWidgetStatLimit: 8,
      serverWidgetOrder: 0,
      serverName: "Tower",
      serverUrl: "http://host.local:5000",
    });
    repository.close();
  });

  it("preserves user configuration and data across a restart", () => {
    const directory = mkdtempSync(join(tmpdir(), "dockdeck-"));
    tempDirs.push(directory);
    const path = join(directory, "dockdeck.db");
    const first = new DockDeckRepository(path);
    first.syncDiscovered([discovered]);
    first.updateApp(discovered.id, {
      visible: true,
      widgetEnabled: true,
      widgetSize: "wide",
      widgetShowSummary: false,
      widgetShowMetrics: true,
      widgetShowInfrastructure: true,
      widgetShowProgress: false,
      widgetShowSparkline: true,
      widgetChartMetric: "Queued jobs",
      widgetChartType: "area",
      widgetChartSamples: 45,
      widgetShowLegend: false,
      widgetMetricStyles: {
        "Working memory": "gauge",
        "Process load": "progress",
      },
      widgetStatLimit: 4,
      widgetOrder: 30,
      widgetMetricOrder: ["Working memory", "Process load"],
      widgetHiddenMetrics: ["Process load"],
      widgetPrimaryMetric: "Working memory",
      widgetCustomLabel: "Example workload",
      widgetWarningMetric: "memory",
      widgetWarningDirection: "below",
      widgetWarningThreshold: 75,
      widgetRefreshIntervalMs: 60000,
      displayName: "My Example",
    });
    first.createFavorite({
      name: "Docs",
      url: "https://example.com/docs",
      icon: null,
      categoryId: null,
      sortOrder: 0,
    });
    first.close();

    const restarted = new DockDeckRepository(path);
    expect(restarted.getApps()[0]).toMatchObject({
      visible: true,
      widgetEnabled: true,
      widgetSize: "wide",
      widgetShowSummary: false,
      widgetShowProgress: false,
      widgetChartMetric: "Queued jobs",
      widgetChartType: "area",
      widgetChartSamples: 45,
      widgetShowLegend: false,
      widgetMetricStyles: {
        "Working memory": "gauge",
        "Process load": "progress",
      },
      widgetStatLimit: 4,
      widgetOrder: 30,
      widgetMetricOrder: ["Working memory", "Process load"],
      widgetHiddenMetrics: ["Process load"],
      widgetPrimaryMetric: "Working memory",
      widgetCustomLabel: "Example workload",
      widgetWarningMetric: "memory",
      widgetWarningDirection: "below",
      widgetWarningThreshold: 75,
      widgetRefreshIntervalMs: 60000,
      displayName: "My Example",
      isNew: false,
    });
    expect(restarted.getFavorites()[0]?.name).toBe("Docs");
    restarted.close();
  });

  it("persists personal project classification across syncs and backup restore", () => {
    const repository = new DockDeckRepository(":memory:");
    repository.syncDiscovered([discovered]);
    expect(repository.getApps()[0]?.personalProject).toBe(false);

    repository.updateApp(discovered.id, { personalProject: true });
    repository.syncDiscovered([
      { ...discovered, id: "replacement-container-id" },
    ]);
    expect(repository.getApps()[0]?.personalProject).toBe(true);

    const backup = repository.export();
    repository.updateApp(discovered.id, { personalProject: false });
    repository.import(backup);
    expect(repository.getApps()[0]?.personalProject).toBe(true);
    repository.close();
  });

  it("preserves configuration when Docker assigns a replacement container id", () => {
    const repository = new DockDeckRepository(":memory:");
    repository.syncDiscovered([discovered]);
    repository.updateApp(discovered.id, {
      visible: true,
      displayName: "Configured Example",
    });
    repository.syncDiscovered([
      { ...discovered, id: "replacement-container-id", status: "online" },
    ]);
    expect(repository.getApps()).toHaveLength(1);
    expect(repository.getApps()[0]).toMatchObject({
      id: discovered.id,
      visible: true,
      displayName: "Configured Example",
      status: "online",
    });
    repository.close();
  });

  it("removes containers that disappeared from a successful inventory", () => {
    const repository = new DockDeckRepository(":memory:");
    const removedContainer = {
      ...discovered,
      id: "container-2",
      technicalName: "retired-service",
    };
    repository.syncDiscovered([discovered, removedContainer]);

    repository.syncDiscovered([discovered]);

    expect(repository.getApps().map((app) => app.technicalName)).toEqual([
      "example",
    ]);
    repository.close();
  });

  it("organizes recognized containers and preserves unknown assignments", () => {
    const repository = new DockDeckRepository(":memory:");
    const downloads = repository.createCategory({
      name: "Downloads",
      icon: "Download",
      sortOrder: 40,
    });
    repository.syncDiscovered([
      { ...discovered, technicalName: "binhex-deluge" },
      {
        ...discovered,
        id: "container-2",
        technicalName: "private-workload",
        displayName: "Private workload",
      },
    ]);
    repository.updateApp("container-2", { categoryId: "cat-tools" });

    expect(repository.organizeAppCategories()).toEqual({
      updated: 1,
      unchanged: 0,
      unmatched: ["Private workload"],
    });
    expect(repository.getApps()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          technicalName: "binhex-deluge",
          categoryId: downloads.id,
        }),
        expect.objectContaining({
          technicalName: "private-workload",
          categoryId: "cat-tools",
        }),
      ]),
    );
    repository.close();
  });

  it("keeps saved containers when the inventory check is not authoritative", () => {
    const repository = new DockDeckRepository(":memory:");
    repository.syncDiscovered([discovered]);

    repository.syncDiscovered([], { removeMissing: false });

    expect(repository.getApps()).toHaveLength(1);
    expect(repository.getApps()[0]).toMatchObject({
      technicalName: "example",
      status: "online",
    });
    repository.close();
  });

  it("merges case-only duplicates and keeps their configured dashboard state", () => {
    const repository = new DockDeckRepository(":memory:");
    repository.syncDiscovered([
      { ...discovered, technicalName: "media-service", status: "offline" },
    ]);
    repository.updateApp(discovered.id, {
      visible: true,
      displayName: "Mijn media",
    });
    repository.syncDiscovered(
      [
        {
          ...discovered,
          id: "replacement-container-id",
          technicalName: "Media-Service",
          status: "online",
        },
      ],
      { removeMissing: false },
    );

    expect(repository.getApps()).toHaveLength(1);
    expect(repository.getApps()[0]).toMatchObject({
      technicalName: "Media-Service",
      displayName: "Mijn media",
      visible: true,
      status: "online",
    });
    repository.close();
  });

  it("keeps DockDeck customization when the Compose container gets its final name", () => {
    const repository = new DockDeckRepository(":memory:");
    repository.syncDiscovered([
      {
        ...discovered,
        id: "legacy-dockdeck",
        technicalName: "dockdeck-dockdeck-1",
        displayName: "DockDeck",
        image: "dockdeck:local",
        icon: "http://[IP]:[PORT:1218]/dockdeck-icon.svg",
      },
    ]);
    repository.updateApp("legacy-dockdeck", {
      visible: true,
      displayName: "My DockDeck",
    });
    repository.syncDiscovered([
      {
        ...discovered,
        id: "final-dockdeck",
        technicalName: "DockDeck",
        displayName: "DockDeck",
        image: "dockdeck:local",
        icon: "http://host.local:1218/dockdeck-icon.png",
        localUrl: "http://host.local:1218",
      },
    ]);
    expect(repository.getApps()).toHaveLength(1);
    expect(repository.getApps()[0]).toMatchObject({
      id: "legacy-dockdeck",
      technicalName: "DockDeck",
      displayName: "My DockDeck",
      visible: true,
      icon: "http://host.local:1218/dockdeck-icon.png",
      localUrl: "http://host.local:1218",
      status: "online",
    });
    repository.close();
  });

  it("round-trips a versioned export without secrets", () => {
    const repository = new DockDeckRepository(":memory:");
    repository.syncDiscovered([discovered]);
    repository.updateApp(discovered.id, {
      visible: true,
      widgetEnabled: true,
    });
    repository.updatePreferences({
      theme: "harbor",
      accent: "ocean",
      density: "compact",
      contentWidth: "fluid",
      backgroundStyle: "grid",
      wallpaperFit: "cover",
      wallpaperPositionX: 28,
      wallpaperPositionY: 64,
      wallpaperZoom: 125,
      reducedMotion: true,
      showHero: false,
      showStatus: false,
      serverWidgetSize: "compact",
      serverWidgetShowDetails: false,
      serverName: "Rack server",
      serverUrl: "http://192.0.2.10:5000",
    });
    const backup = repository.export();
    expect(backup.version).toBe(1);
    expect(JSON.stringify(backup)).not.toMatch(/token|password|secret/i);
    repository.import(backup);
    expect(repository.getPreferences()).toMatchObject({
      theme: "harbor",
      accent: "ocean",
      density: "compact",
      contentWidth: "fluid",
      backgroundStyle: "grid",
      wallpaperFit: "cover",
      wallpaperPositionX: 28,
      wallpaperPositionY: 64,
      wallpaperZoom: 125,
      reducedMotion: true,
      showHero: false,
      showStatus: false,
      serverWidgetSize: "compact",
      serverWidgetShowDetails: false,
      serverName: "Rack server",
      serverUrl: "http://192.0.2.10:5000",
    });
    expect(repository.getApps()[0]?.visible).toBe(true);
    expect(repository.getApps()[0]?.widgetEnabled).toBe(true);
    repository.close();
  });

  it("adds customization defaults to a legacy preferences table", () => {
    const directory = mkdtempSync(join(tmpdir(), "dockdeck-legacy-"));
    tempDirs.push(directory);
    const path = join(directory, "dockdeck.db");
    const legacy = new Database(path);
    legacy.exec(`
      CREATE TABLE preferences (
        id INTEGER PRIMARY KEY CHECK(id = 1),
        theme TEXT NOT NULL DEFAULT 'light',
        view_mode TEXT NOT NULL DEFAULT 'overview',
        polling_interval_ms INTEGER NOT NULL DEFAULT 30000,
        external_access INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO preferences (id, theme) VALUES (1, 'dark');
    `);
    legacy.close();

    const migrated = new DockDeckRepository(path);
    expect(migrated.getPreferences()).toMatchObject({
      theme: "dark",
      accent: "coral",
      density: "comfortable",
      contentWidth: "wide",
      backgroundStyle: "aurora",
      wallpaperFit: "contain",
      wallpaperPositionX: 50,
      wallpaperPositionY: 50,
      wallpaperZoom: 100,
      showHero: true,
      showStatus: true,
      serverWidgetSize: "standard",
      serverWidgetShowStats: true,
      serverName: "Tower",
      serverUrl: "http://host.local:5000",
    });
    expect(
      migrated.createDashboardProfile({ name: "Legacy dashboard" }).name,
    ).toBe("Legacy dashboard");
    migrated.close();
  });

  it("enables widgets for visible apps when migrating a legacy app table", () => {
    const directory = mkdtempSync(join(tmpdir(), "dockdeck-widget-legacy-"));
    tempDirs.push(directory);
    const path = join(directory, "dockdeck.db");
    const legacy = new Database(path);
    legacy.exec(`
      CREATE TABLE apps (
        id TEXT PRIMARY KEY, technical_name TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL,
        image TEXT, icon TEXT, status TEXT NOT NULL DEFAULT 'unknown', local_url TEXT,
        local_url_override TEXT, external_url TEXT, external_url_override TEXT,
        visible INTEGER NOT NULL DEFAULT 0, category_id TEXT, sort_order INTEGER NOT NULL DEFAULT 0,
        detection_source TEXT NOT NULL, last_checked TEXT
      );
      INSERT INTO apps (id, technical_name, display_name, visible, detection_source)
      VALUES ('legacy-app', 'legacy', 'Legacy', 1, 'test');
    `);
    legacy.close();

    const migrated = new DockDeckRepository(path);
    expect(migrated.getApps()[0]).toMatchObject({
      visible: true,
      widgetEnabled: true,
      isNew: false,
    });
    migrated.close();
  });

  it("captures, applies and exports independent widget layout presets", () => {
    const repository = new DockDeckRepository(":memory:");
    repository.syncDiscovered([discovered]);
    repository.updateApp(discovered.id, {
      widgetEnabled: true,
      widgetOrder: 20,
      widgetSize: "wide",
      widgetCustomLabel: "Morning status",
      widgetChartMetric: "Memory",
      widgetChartType: "bar",
      widgetChartSamples: 30,
      widgetShowLegend: false,
      widgetMetricStyles: { Memory: "gauge" },
      widgetStatLimit: 3,
      widgetWarningMetric: "memory",
      widgetWarningDirection: "below",
      widgetWarningThreshold: 80,
      widgetRefreshIntervalMs: 60000,
      widgetHiddenMetrics: ["Processes", "Uptime"],
    });
    repository.updatePreferences({
      serverWidgetOrder: 10,
      serverWidgetShowNative: false,
      serverWidgetChartMetric: "Storage used",
      serverWidgetChartType: "bar",
      serverWidgetChartSamples: 45,
      serverWidgetShowLegend: false,
      serverWidgetHiddenMetrics: ["CPU cores"],
      serverWidgetMetricOrder: ["Storage used", "Array state"],
      serverWidgetStatLimit: 4,
    });
    const preset = repository.createLayoutPreset({ name: "Morning" });
    repository.updateApp(discovered.id, {
      widgetEnabled: false,
      widgetSize: "compact",
      widgetCustomLabel: null,
    });
    expect(repository.applyLayoutPreset(preset.id)).toBe(true);
    expect(repository.getApps()[0]).toMatchObject({
      widgetEnabled: true,
      widgetOrder: 20,
      widgetSize: "wide",
      widgetCustomLabel: "Morning status",
      widgetChartMetric: "Memory",
      widgetChartType: "bar",
      widgetChartSamples: 30,
      widgetShowLegend: false,
      widgetMetricStyles: { Memory: "gauge" },
      widgetStatLimit: 3,
      widgetWarningMetric: "memory",
      widgetWarningDirection: "below",
      widgetWarningThreshold: 80,
      widgetRefreshIntervalMs: 60000,
      widgetHiddenMetrics: ["Processes", "Uptime"],
    });
    expect(repository.getPreferences()).toMatchObject({
      serverWidgetOrder: 10,
      serverWidgetShowNative: false,
      serverWidgetChartMetric: "Storage used",
      serverWidgetChartType: "bar",
      serverWidgetChartSamples: 45,
      serverWidgetShowLegend: false,
      serverWidgetHiddenMetrics: ["CPU cores"],
      serverWidgetMetricOrder: ["Storage used", "Array state"],
      serverWidgetStatLimit: 4,
    });
    expect(repository.export().layoutPresets).toHaveLength(1);
    repository.close();
  });

  it("captures and applies named dashboard profiles without replacing records", () => {
    const repository = new DockDeckRepository(":memory:");
    repository.syncDiscovered([discovered]);
    const category = repository.createCategory({
      name: "Media",
      icon: "Play",
      sortOrder: 15,
    });
    repository.updateApp(discovered.id, {
      visible: true,
      categoryId: category.id,
      sortOrder: 4,
      widgetEnabled: true,
      widgetSize: "wide",
      widgetOrder: 9,
    });
    const favorite = repository.createFavorite({
      name: "Docs",
      url: "https://docs.example.test",
      icon: "https://docs.example.test/icon.png",
      categoryId: category.id,
      sortOrder: 3,
    });
    repository.updatePreferences({
      theme: "dark",
      accent: "violet",
      viewMode: "categories",
      serverName: "Profile must not replace identity",
      externalAccess: true,
      pollingIntervalMs: 60000,
    });

    const profile = repository.createDashboardProfile({ name: "Evening" });
    expect(profile.configuration).toMatchObject({
      apps: [
        {
          appId: discovered.id,
          visible: true,
          categoryId: category.id,
          sortOrder: 4,
        },
      ],
      categories: expect.arrayContaining([
        { categoryId: category.id, sortOrder: 15 },
      ]),
      favorites: [
        { favoriteId: favorite.id, categoryId: category.id, sortOrder: 3 },
      ],
      preferences: { theme: "dark", accent: "violet", viewMode: "categories" },
      layout: {
        apps: [{ appId: discovered.id, widgetEnabled: true, widgetOrder: 9 }],
      },
    });

    repository.updateApp(discovered.id, {
      visible: false,
      categoryId: null,
      sortOrder: 30,
      personalProject: true,
      widgetEnabled: false,
      widgetSize: "compact",
    });
    repository.syncDiscovered([
      {
        ...discovered,
        displayName: "Renamed outside profile",
        localUrl: "http://host.local:9090",
        status: "offline",
      },
    ]);
    repository.updateCategory(category.id, {
      name: "Renamed category",
      icon: "Wrench",
      sortOrder: 40,
    });
    repository.updateFavorite(favorite.id, {
      name: "Renamed favorite",
      url: "https://changed.example.test",
      icon: null,
      categoryId: null,
      sortOrder: 20,
    });
    repository.updatePreferences({
      theme: "light",
      accent: "coral",
      viewMode: "overview",
      serverName: "Current host identity",
      externalAccess: false,
      pollingIntervalMs: 30000,
    });
    const laterDiscovered = {
      ...discovered,
      id: "container-later",
      technicalName: "later",
      displayName: "Later service",
    };
    const mutatedDiscovered = {
      ...discovered,
      displayName: "Renamed outside profile",
      localUrl: "http://host.local:9090",
      status: "offline" as const,
    };
    repository.syncDiscovered([mutatedDiscovered, laterDiscovered]);
    repository.updateApp(laterDiscovered.id, { visible: true, sortOrder: 71 });

    expect(repository.applyDashboardProfile(profile.id)).toBe(true);
    expect(repository.getApps()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: discovered.id,
          visible: true,
          categoryId: category.id,
          sortOrder: 4,
          widgetEnabled: true,
          widgetSize: "wide",
          widgetOrder: 9,
          displayName: "Example",
          localUrl: "http://host.local:9090",
          status: "offline",
          personalProject: true,
        }),
        expect.objectContaining({
          id: laterDiscovered.id,
          visible: true,
          sortOrder: 71,
        }),
      ]),
    );
    expect(repository.getCategories()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: category.id,
          name: "Renamed category",
          icon: "Wrench",
          sortOrder: 15,
        }),
      ]),
    );
    expect(repository.getFavorites()).toEqual([
      expect.objectContaining({
        id: favorite.id,
        name: "Renamed favorite",
        url: "https://changed.example.test",
        categoryId: category.id,
        sortOrder: 3,
      }),
    ]);
    expect(repository.getPreferences()).toMatchObject({
      theme: "dark",
      accent: "violet",
      viewMode: "categories",
      serverName: "Current host identity",
      externalAccess: false,
      pollingIntervalMs: 30000,
    });
    repository.close();
  });

  it("skips profile references that were removed after the snapshot", () => {
    const repository = new DockDeckRepository(":memory:");
    repository.syncDiscovered([discovered]);
    const category = repository.createCategory({
      name: "Temporary",
      icon: "Layers3",
      sortOrder: 0,
    });
    repository.updateApp(discovered.id, {
      visible: true,
      categoryId: category.id,
      widgetEnabled: true,
    });
    const favorite = repository.createFavorite({
      name: "Temporary favorite",
      url: "https://example.test",
      icon: null,
      categoryId: category.id,
      sortOrder: 0,
    });
    const profile = repository.createDashboardProfile({
      name: "Before cleanup",
    });

    repository.removeApp(discovered.id);
    repository.deleteFavorite(favorite.id);
    repository.deleteCategory(category.id);

    expect(repository.applyDashboardProfile(profile.id)).toBe(true);
    expect(repository.getApps()).toEqual([]);
    expect(repository.getFavorites()).toEqual([]);
    expect(
      repository.getCategories().some((item) => item.id === category.id),
    ).toBe(false);
    repository.close();
  });

  it("caps the number of stored dashboard profiles at twenty", () => {
    const repository = new DockDeckRepository(":memory:");
    for (let index = 0; index < 20; index += 1)
      repository.createDashboardProfile({ name: `Profile ${index + 1}` });

    expect(repository.getDashboardProfiles()).toHaveLength(20);
    expect(() =>
      repository.createDashboardProfile({ name: "Profile 21" }),
    ).toThrow("The dashboard profile limit has been reached");
    repository.close();
  });

  it("captures inventory beyond the old layout-preset limit", () => {
    const repository = new DockDeckRepository(":memory:");
    repository.syncDiscovered(
      Array.from({ length: 101 }, (_, index) => ({
        ...discovered,
        id: `container-${index}`,
        technicalName: `service-${index}`,
      })),
    );

    const profile = repository.createDashboardProfile({
      name: "Full inventory",
    });
    expect(profile.configuration.apps).toHaveLength(101);
    expect(profile.configuration.layout.apps).toHaveLength(101);
    repository.close();
  });

  it("keeps named profiles compatible with older version 1 backups", () => {
    const repository = new DockDeckRepository(":memory:");
    repository.createCategory({
      name: "Lab",
      icon: "Layers3",
      sortOrder: 0,
    });
    const oldBackup = repository.export() as Record<string, unknown>;
    delete oldBackup.profiles;

    expect(() => repository.import(oldBackup as never)).not.toThrow();
    expect(repository.getCategories()).toEqual(oldBackup.categories);
    expect(repository.getDashboardProfiles()).toEqual([]);
    repository.close();
  });

  it("rejects an invalid profile backup before changing stored configuration", () => {
    const repository = new DockDeckRepository(":memory:");
    repository.syncDiscovered([discovered]);
    repository.createCategory({
      name: "Stable",
      icon: "Layers3",
      sortOrder: 0,
    });
    repository.updateApp(discovered.id, { visible: true, sortOrder: 8 });
    const profile = repository.createDashboardProfile({ name: "Stable view" });
    const before = repository.export();
    const invalid = structuredClone(before) as unknown as {
      profiles: Array<{ configuration: { preferences: { theme: string } } }>;
    };
    invalid.profiles[0]!.configuration.preferences.theme = "system";

    expect(() => repository.import(invalid as never)).toThrow();
    expect(repository.getCategories()).toEqual(before.categories);
    expect(repository.getApps()[0]).toMatchObject({
      visible: true,
      sortOrder: 8,
    });
    expect(repository.getDashboardProfiles()).toEqual([profile]);
    repository.close();
  });
});
