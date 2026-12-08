import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { and, eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import type {
  AppPatch,
  AppReviewInput,
  CategoryInput,
  DashboardProfile,
  DashboardProfileConfiguration,
  DashboardProfileImport,
  DashboardProfileInput,
  DashboardProfileSummary,
  DockApp,
  DockDeckExport,
  FavoriteInput,
  LayoutConfiguration,
  LayoutPreset,
  LayoutPresetImport,
  LayoutPresetInput,
  Preferences,
  PreferencesPatch,
  WidgetLayoutInput,
} from "../shared/contracts.js";
import { dashboardProfileLimit } from "../shared/limits.js";
import {
  dashboardProfileConfigurationSchema,
  dashboardProfileInputSchema,
  dashboardProfileImportSchema,
  importSchema,
  layoutConfigurationSchema,
} from "../shared/contracts.js";
import { inferAppCategoryName } from "../shared/domain.js";
import {
  apps,
  categories,
  dashboardProfiles,
  favorites,
  layoutPresets,
  preferences,
  removedApps,
} from "./schema.js";

export type DiscoveredApp = Omit<
  DockApp,
  | "visible"
  | "personalProject"
  | "widgetEnabled"
  | "widgetSize"
  | "widgetShowSummary"
  | "widgetShowMetrics"
  | "widgetShowInfrastructure"
  | "widgetShowProgress"
  | "widgetShowSparkline"
  | "widgetChartMetric"
  | "widgetChartType"
  | "widgetChartSamples"
  | "widgetShowLegend"
  | "widgetMetricStyles"
  | "widgetStatLimit"
  | "widgetOrder"
  | "widgetMetricOrder"
  | "widgetHiddenMetrics"
  | "widgetPrimaryMetric"
  | "widgetCustomLabel"
  | "widgetWarningMetric"
  | "widgetWarningDirection"
  | "widgetWarningThreshold"
  | "widgetRefreshIntervalMs"
  | "categoryId"
  | "sortOrder"
  | "localUrlOverride"
  | "externalUrlOverride"
  | "discoveredAt"
  | "isNew"
> & {
  personalProject?: boolean;
};

interface SyncDiscoveredOptions {
  removeMissing?: boolean;
}

const migration = `
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, icon TEXT NOT NULL DEFAULT 'Layers3', sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS apps (
  id TEXT PRIMARY KEY, technical_name TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL, image TEXT, icon TEXT,
  status TEXT NOT NULL DEFAULT 'unknown', local_url TEXT, local_url_override TEXT, external_url TEXT,
  external_url_override TEXT, visible INTEGER NOT NULL DEFAULT 0, personal_project INTEGER NOT NULL DEFAULT 0,
  widget_enabled INTEGER NOT NULL DEFAULT 0,
  widget_size TEXT NOT NULL DEFAULT 'standard', widget_show_summary INTEGER NOT NULL DEFAULT 1,
  widget_show_metrics INTEGER NOT NULL DEFAULT 1, widget_show_infrastructure INTEGER NOT NULL DEFAULT 1,
  widget_show_progress INTEGER NOT NULL DEFAULT 1,
  widget_show_sparkline INTEGER NOT NULL DEFAULT 1, widget_order INTEGER NOT NULL DEFAULT 0,
  widget_chart_metric TEXT NOT NULL DEFAULT 'auto', widget_chart_type TEXT NOT NULL DEFAULT 'line',
  widget_chart_samples INTEGER NOT NULL DEFAULT 20, widget_show_legend INTEGER NOT NULL DEFAULT 1,
  widget_metric_styles TEXT NOT NULL DEFAULT '{}', widget_stat_limit INTEGER NOT NULL DEFAULT 6,
  widget_metric_order TEXT NOT NULL DEFAULT '[]', widget_primary_metric TEXT, widget_custom_label TEXT,
  widget_hidden_metrics TEXT NOT NULL DEFAULT '[]',
  widget_warning_metric TEXT NOT NULL DEFAULT 'cpu', widget_warning_direction TEXT NOT NULL DEFAULT 'above',
  widget_warning_threshold INTEGER,
  widget_refresh_interval_ms INTEGER NOT NULL DEFAULT 30000,
  category_id TEXT, sort_order INTEGER NOT NULL DEFAULT 0,
  detection_source TEXT NOT NULL, last_checked TEXT,
  discovered_at TEXT, is_new INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS removed_apps (
  technical_name TEXT PRIMARY KEY, removed_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS favorites (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, url TEXT NOT NULL, icon TEXT, category_id TEXT, sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS layout_presets (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, configuration TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS dashboard_profiles (
  id TEXT PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  configuration TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS preferences (
  id INTEGER PRIMARY KEY CHECK(id = 1), theme TEXT NOT NULL DEFAULT 'light', view_mode TEXT NOT NULL DEFAULT 'overview',
  accent TEXT NOT NULL DEFAULT 'coral', density TEXT NOT NULL DEFAULT 'comfortable',
  content_width TEXT NOT NULL DEFAULT 'wide', background_style TEXT NOT NULL DEFAULT 'aurora',
  wallpaper_fit TEXT NOT NULL DEFAULT 'contain', wallpaper_position_x INTEGER NOT NULL DEFAULT 50,
  wallpaper_position_y INTEGER NOT NULL DEFAULT 50, wallpaper_zoom INTEGER NOT NULL DEFAULT 100,
  weather_enabled INTEGER NOT NULL DEFAULT 1, weather_location TEXT NOT NULL DEFAULT 'Mol',
  weather_latitude INTEGER NOT NULL DEFAULT 51191, weather_longitude INTEGER NOT NULL DEFAULT 5116,
  reduced_motion INTEGER NOT NULL DEFAULT 0,
  show_hero INTEGER NOT NULL DEFAULT 1, show_status INTEGER NOT NULL DEFAULT 1,
  show_server_widget INTEGER NOT NULL DEFAULT 1,
  server_widget_size TEXT NOT NULL DEFAULT 'standard', server_widget_show_stats INTEGER NOT NULL DEFAULT 1,
  server_widget_show_details INTEGER NOT NULL DEFAULT 1, server_widget_show_progress INTEGER NOT NULL DEFAULT 1,
  server_widget_show_native INTEGER NOT NULL DEFAULT 1, server_widget_show_chart INTEGER NOT NULL DEFAULT 1,
  server_widget_chart_metric TEXT NOT NULL DEFAULT 'Running containers',
  server_widget_chart_type TEXT NOT NULL DEFAULT 'area', server_widget_chart_samples INTEGER NOT NULL DEFAULT 20,
  server_widget_show_legend INTEGER NOT NULL DEFAULT 1, server_widget_hidden_metrics TEXT NOT NULL DEFAULT '[]',
  server_widget_metric_order TEXT NOT NULL DEFAULT '[]', server_widget_stat_limit INTEGER NOT NULL DEFAULT 8,
  server_widget_order INTEGER NOT NULL DEFAULT 0,
  server_name TEXT NOT NULL DEFAULT 'Tower', server_url TEXT NOT NULL DEFAULT '',
  polling_interval_ms INTEGER NOT NULL DEFAULT 30000, external_access INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO preferences (id) VALUES (1);
INSERT OR IGNORE INTO categories (id, name, icon, sort_order) VALUES
  ('cat-media', 'Media', 'Play', 10),
  ('cat-tools', 'Tools', 'Wrench', 20),
  ('cat-favorites', 'Favorites', 'Star', 30);
`;

export class DashboardProfileNameConflictError extends Error {
  constructor() {
    super("A dashboard profile with this name already exists");
    this.name = "DashboardProfileNameConflictError";
  }
}

export class DashboardProfileLimitError extends Error {
  constructor() {
    super("The dashboard profile limit has been reached");
    this.name = "DashboardProfileLimitError";
  }
}

export class DockDeckRepository {
  private readonly sqlite: Database.Database;
  private readonly db;

  constructor(path = process.env.DATABASE_PATH ?? "./data/dockdeck.db") {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.sqlite = new Database(path);
    this.sqlite.pragma("journal_mode = WAL");
    this.sqlite.pragma("foreign_keys = ON");
    this.sqlite.exec(migration);
    this.ensureAppColumns();
    this.ensurePreferenceColumns();
    this.db = drizzle(this.sqlite);
  }

  private ensureAppColumns() {
    const existing = new Set(
      (
        this.sqlite.prepare("PRAGMA table_info(apps)").all() as Array<{
          name: string;
        }>
      ).map((column) => column.name),
    );
    if (!existing.has("widget_enabled")) {
      this.sqlite.exec(
        "ALTER TABLE apps ADD COLUMN widget_enabled INTEGER NOT NULL DEFAULT 0",
      );
      this.sqlite.exec("UPDATE apps SET widget_enabled = visible");
    }
    const additions = [
      ["personal_project", "INTEGER NOT NULL DEFAULT 0"],
      ["widget_size", "TEXT NOT NULL DEFAULT 'standard'"],
      ["widget_show_summary", "INTEGER NOT NULL DEFAULT 1"],
      ["widget_show_metrics", "INTEGER NOT NULL DEFAULT 1"],
      ["widget_show_infrastructure", "INTEGER NOT NULL DEFAULT 1"],
      ["widget_show_progress", "INTEGER NOT NULL DEFAULT 1"],
      ["widget_show_sparkline", "INTEGER NOT NULL DEFAULT 1"],
      ["widget_chart_metric", "TEXT NOT NULL DEFAULT 'auto'"],
      ["widget_chart_type", "TEXT NOT NULL DEFAULT 'line'"],
      ["widget_chart_samples", "INTEGER NOT NULL DEFAULT 20"],
      ["widget_show_legend", "INTEGER NOT NULL DEFAULT 1"],
      ["widget_metric_styles", "TEXT NOT NULL DEFAULT '{}'"],
      ["widget_stat_limit", "INTEGER NOT NULL DEFAULT 6"],
      ["widget_order", "INTEGER NOT NULL DEFAULT 0"],
      ["widget_metric_order", "TEXT NOT NULL DEFAULT '[]'"],
      ["widget_hidden_metrics", "TEXT NOT NULL DEFAULT '[]'"],
      ["widget_primary_metric", "TEXT"],
      ["widget_custom_label", "TEXT"],
      ["widget_warning_metric", "TEXT NOT NULL DEFAULT 'cpu'"],
      ["widget_warning_direction", "TEXT NOT NULL DEFAULT 'above'"],
      ["widget_warning_threshold", "INTEGER"],
      ["widget_refresh_interval_ms", "INTEGER NOT NULL DEFAULT 30000"],
      ["discovered_at", "TEXT"],
      ["is_new", "INTEGER NOT NULL DEFAULT 0"],
    ] as const;
    for (const [name, definition] of additions) {
      if (!existing.has(name))
        this.sqlite.exec(`ALTER TABLE apps ADD COLUMN ${name} ${definition}`);
    }
  }

  private ensurePreferenceColumns() {
    const existing = new Set(
      (
        this.sqlite.prepare("PRAGMA table_info(preferences)").all() as Array<{
          name: string;
        }>
      ).map((column) => column.name),
    );
    const additions = [
      ["accent", "TEXT NOT NULL DEFAULT 'coral'"],
      ["density", "TEXT NOT NULL DEFAULT 'comfortable'"],
      ["content_width", "TEXT NOT NULL DEFAULT 'wide'"],
      ["background_style", "TEXT NOT NULL DEFAULT 'aurora'"],
      ["wallpaper_fit", "TEXT NOT NULL DEFAULT 'contain'"],
      ["wallpaper_position_x", "INTEGER NOT NULL DEFAULT 50"],
      ["wallpaper_position_y", "INTEGER NOT NULL DEFAULT 50"],
      ["wallpaper_zoom", "INTEGER NOT NULL DEFAULT 100"],
      ["weather_enabled", "INTEGER NOT NULL DEFAULT 1"],
      ["weather_location", "TEXT NOT NULL DEFAULT 'Mol'"],
      ["weather_latitude", "INTEGER NOT NULL DEFAULT 51191"],
      ["weather_longitude", "INTEGER NOT NULL DEFAULT 5116"],
      ["reduced_motion", "INTEGER NOT NULL DEFAULT 0"],
      ["show_hero", "INTEGER NOT NULL DEFAULT 1"],
      ["show_status", "INTEGER NOT NULL DEFAULT 1"],
      ["show_server_widget", "INTEGER NOT NULL DEFAULT 1"],
      ["server_widget_size", "TEXT NOT NULL DEFAULT 'standard'"],
      ["server_widget_show_stats", "INTEGER NOT NULL DEFAULT 1"],
      ["server_widget_show_details", "INTEGER NOT NULL DEFAULT 1"],
      ["server_widget_show_progress", "INTEGER NOT NULL DEFAULT 1"],
      ["server_widget_show_native", "INTEGER NOT NULL DEFAULT 1"],
      ["server_widget_show_chart", "INTEGER NOT NULL DEFAULT 1"],
      [
        "server_widget_chart_metric",
        "TEXT NOT NULL DEFAULT 'Running containers'",
      ],
      ["server_widget_chart_type", "TEXT NOT NULL DEFAULT 'area'"],
      ["server_widget_chart_samples", "INTEGER NOT NULL DEFAULT 20"],
      ["server_widget_show_legend", "INTEGER NOT NULL DEFAULT 1"],
      ["server_widget_hidden_metrics", "TEXT NOT NULL DEFAULT '[]'"],
      ["server_widget_metric_order", "TEXT NOT NULL DEFAULT '[]'"],
      ["server_widget_stat_limit", "INTEGER NOT NULL DEFAULT 8"],
      ["server_widget_order", "INTEGER NOT NULL DEFAULT 0"],
      ["server_name", "TEXT NOT NULL DEFAULT 'Tower'"],
      ["server_url", "TEXT NOT NULL DEFAULT ''"],
    ] as const;
    for (const [name, definition] of additions) {
      if (!existing.has(name))
        this.sqlite.exec(
          `ALTER TABLE preferences ADD COLUMN ${name} ${definition}`,
        );
    }
  }

  close() {
    this.sqlite.close();
  }

  getApps(): DockApp[] {
    return this.db
      .select()
      .from(apps)
      .orderBy(apps.sortOrder, apps.displayName)
      .all()
      .map((app) => ({
        ...app,
        widgetMetricOrder: this.parseMetricOrder(app.widgetMetricOrder),
        widgetHiddenMetrics: this.parseMetricOrder(app.widgetHiddenMetrics),
        widgetMetricStyles: this.parseMetricStyles(app.widgetMetricStyles),
      }));
  }

  private parseMetricOrder(value: string): string[] {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === "string")
        : [];
    } catch {
      return [];
    }
  }

  private parseMetricStyles(value: string) {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
        return {};
      return Object.fromEntries(
        Object.entries(parsed).filter(
          (entry): entry is [string, "value" | "gauge" | "progress"] =>
            ["value", "gauge", "progress"].includes(String(entry[1])),
        ),
      );
    } catch {
      return {};
    }
  }

  getRemovedApps(): string[] {
    return this.db
      .select({ technicalName: removedApps.technicalName })
      .from(removedApps)
      .all()
      .map((item) => item.technicalName);
  }

  getCategories() {
    return this.db
      .select()
      .from(categories)
      .orderBy(categories.sortOrder, categories.name)
      .all();
  }

  getFavorites() {
    return this.db
      .select()
      .from(favorites)
      .orderBy(favorites.sortOrder, favorites.name)
      .all();
  }

  getPreferences(): Preferences {
    const row = this.db
      .select()
      .from(preferences)
      .where(eq(preferences.id, 1))
      .get();
    if (!row) throw new Error("Preferences were not initialized");
    return {
      theme: row.theme,
      viewMode: row.viewMode,
      accent: row.accent,
      density: row.density,
      contentWidth: row.contentWidth,
      backgroundStyle: row.backgroundStyle,
      wallpaperFit: row.wallpaperFit,
      wallpaperPositionX: row.wallpaperPositionX,
      wallpaperPositionY: row.wallpaperPositionY,
      wallpaperZoom: row.wallpaperZoom,
      weatherEnabled: row.weatherEnabled,
      weatherLocation: row.weatherLocation,
      weatherLatitude: row.weatherLatitude / 1000,
      weatherLongitude: row.weatherLongitude / 1000,
      reducedMotion: row.reducedMotion,
      showHero: row.showHero,
      showStatus: row.showStatus,
      showServerWidget: row.showServerWidget,
      serverWidgetSize: row.serverWidgetSize,
      serverWidgetShowStats: row.serverWidgetShowStats,
      serverWidgetShowDetails: row.serverWidgetShowDetails,
      serverWidgetShowProgress: row.serverWidgetShowProgress,
      serverWidgetShowNative: row.serverWidgetShowNative,
      serverWidgetShowChart: row.serverWidgetShowChart,
      serverWidgetChartMetric: row.serverWidgetChartMetric,
      serverWidgetChartType: row.serverWidgetChartType,
      serverWidgetChartSamples: row.serverWidgetChartSamples,
      serverWidgetShowLegend: row.serverWidgetShowLegend,
      serverWidgetHiddenMetrics: this.parseMetricOrder(
        row.serverWidgetHiddenMetrics,
      ),
      serverWidgetMetricOrder: this.parseMetricOrder(
        row.serverWidgetMetricOrder,
      ),
      serverWidgetStatLimit: row.serverWidgetStatLimit,
      serverWidgetOrder: row.serverWidgetOrder,
      serverName: row.serverName,
      serverUrl: row.serverUrl || this.defaultServerUrl(),
      pollingIntervalMs: row.pollingIntervalMs,
      externalAccess: row.externalAccess,
    };
  }

  private defaultServerUrl(): string {
    const configured = process.env.UNRAID_URL?.trim();
    const fallback =
      configured || `http://${process.env.UNRAID_HOST || "host.local"}`;
    try {
      const url = new URL(fallback);
      if (!url.port) url.port = "5000";
      return url.toString().replace(/\/$/, "");
    } catch {
      return "http://host.local:5000";
    }
  }

  syncDiscovered(
    discovered: DiscoveredApp[],
    { removeMissing = true }: SyncDiscoveredOptions = {},
  ) {
    const transaction = this.sqlite.transaction(() => {
      const removed = new Set(
        this.getRemovedApps().map((name) => name.toLocaleLowerCase()),
      );
      const existingApps = this.getApps();
      const seenIds = new Set<string>();
      for (const item of discovered) {
        if (removed.has(item.technicalName.toLocaleLowerCase())) continue;
        const normalizedName = item.technicalName.toLocaleLowerCase();
        const candidates = existingApps.filter(
          (app) => app.technicalName.toLocaleLowerCase() === normalizedName,
        );
        let current = [...candidates]
          .sort((left, right) => {
            const score = (app: DockApp) =>
              Number(app.visible) * 1_000 +
              Number(app.personalProject) * 750 +
              Number(app.widgetEnabled) * 500 +
              Number(Boolean(app.localUrlOverride || app.externalUrlOverride)) *
                100 +
              Number(Boolean(app.categoryId)) * 50 +
              Number(app.technicalName === item.technicalName) * 10;
            return score(right) - score(left);
          })
          .at(0);
        if (
          !current &&
          item.technicalName.toLocaleLowerCase() === "dockdeck" &&
          item.image?.startsWith("dockdeck:")
        ) {
          current = existingApps.find(
            (app) =>
              app.image === item.image &&
              app.technicalName.toLocaleLowerCase().startsWith("dockdeck-"),
          );
        }
        if (current) {
          for (const duplicate of candidates) {
            if (duplicate.id !== current.id)
              this.db.delete(apps).where(eq(apps.id, duplicate.id)).run();
          }
          seenIds.add(current.id);
          this.db
            .update(apps)
            .set({
              technicalName: item.technicalName,
              image: item.image,
              icon:
                current.technicalName.toLocaleLowerCase() === "dockdeck" &&
                item.icon
                  ? item.icon
                  : /\[(?:IP|HOST|PORT(?::\d+)?)\]|^https?:\/\/boot\/|^\/boot\/config\/plugins\/dockerMan\/images\//i.test(
                        current.icon ?? "",
                      )
                    ? item.icon
                    : (current.icon ?? item.icon),
              status: item.status,
              localUrl: item.localUrl,
              externalUrl: item.externalUrl,
              detectionSource: item.detectionSource,
              lastChecked: item.lastChecked,
            })
            .where(eq(apps.id, current.id))
            .run();
        } else {
          seenIds.add(item.id);
          this.db
            .insert(apps)
            .values({
              ...item,
              visible: false,
              categoryId: null,
              sortOrder: 0,
              discoveredAt: new Date().toISOString(),
              isNew: true,
            })
            .run();
        }
      }
      if (removeMissing)
        for (const current of this.getApps()) {
          if (!seenIds.has(current.id))
            this.db.delete(apps).where(eq(apps.id, current.id)).run();
        }
    });
    transaction();
  }

  updateApp(id: string, patch: AppPatch) {
    const {
      widgetMetricOrder,
      widgetHiddenMetrics,
      widgetMetricStyles,
      ...rest
    } = patch;
    this.db
      .update(apps)
      .set({
        ...rest,
        ...(rest.visible !== undefined ? { isNew: false } : {}),
        ...(widgetMetricOrder
          ? { widgetMetricOrder: JSON.stringify(widgetMetricOrder) }
          : {}),
        ...(widgetHiddenMetrics
          ? { widgetHiddenMetrics: JSON.stringify(widgetHiddenMetrics) }
          : {}),
        ...(widgetMetricStyles
          ? { widgetMetricStyles: JSON.stringify(widgetMetricStyles) }
          : {}),
      })
      .where(eq(apps.id, id))
      .run();
    return this.getApps().find((app) => app.id === id);
  }

  reviewApps({ ids, action }: AppReviewInput) {
    return this.sqlite.transaction(() => {
      const uniqueIds = [...new Set(ids)];
      if (action.type === "categorize" && action.categoryId !== null) {
        const category = this.db
          .select({ id: categories.id })
          .from(categories)
          .where(eq(categories.id, action.categoryId))
          .get();
        if (!category) return false;
      }
      const matched = this.db
        .select({ id: apps.id })
        .from(apps)
        .where(inArray(apps.id, uniqueIds))
        .all();
      if (matched.length !== uniqueIds.length) return false;
      this.db
        .update(apps)
        .set(
          action.type === "review"
            ? { isNew: false }
            : { categoryId: action.categoryId },
        )
        .where(inArray(apps.id, uniqueIds))
        .run();
      return true;
    })();
  }

  enableAllWidgets() {
    const allApps = this.getApps();
    const transaction = this.sqlite.transaction(() => {
      allApps.forEach((app, index) => {
        this.db
          .update(apps)
          .set({ widgetEnabled: true, widgetOrder: index })
          .where(eq(apps.id, app.id))
          .run();
      });
    });
    transaction();
    return this.getApps();
  }

  removeApp(id: string): boolean {
    const current = this.db.select().from(apps).where(eq(apps.id, id)).get();
    if (!current) return false;
    const transaction = this.sqlite.transaction(() => {
      this.db
        .insert(removedApps)
        .values({
          technicalName: current.technicalName,
          removedAt: new Date().toISOString(),
        })
        .onConflictDoUpdate({
          target: removedApps.technicalName,
          set: { removedAt: new Date().toISOString() },
        })
        .run();
      this.db.delete(apps).where(eq(apps.id, id)).run();
    });
    transaction();
    return true;
  }

  createCategory(input: CategoryInput) {
    const value = { id: crypto.randomUUID(), ...input };
    this.db.insert(categories).values(value).run();
    return value;
  }

  updateCategory(id: string, input: Partial<CategoryInput>) {
    this.db.update(categories).set(input).where(eq(categories.id, id)).run();
    return this.db.select().from(categories).where(eq(categories.id, id)).get();
  }

  deleteCategory(id: string) {
    const transaction = this.sqlite.transaction(() => {
      this.db
        .update(apps)
        .set({ categoryId: null })
        .where(eq(apps.categoryId, id))
        .run();
      this.db
        .update(favorites)
        .set({ categoryId: null })
        .where(eq(favorites.categoryId, id))
        .run();
      this.db.delete(categories).where(eq(categories.id, id)).run();
    });
    transaction();
  }

  organizeAppCategories() {
    let updated = 0;
    let unchanged = 0;
    const unmatched: string[] = [];
    const categoriesByName = new Map(
      this.getCategories().map((category) => [
        category.name.toLocaleLowerCase(),
        category,
      ]),
    );
    const transaction = this.sqlite.transaction(() => {
      for (const app of this.getApps()) {
        const suggestedName = inferAppCategoryName(app);
        const suggested = suggestedName
          ? categoriesByName.get(suggestedName.toLocaleLowerCase())
          : undefined;
        if (!suggested) {
          unmatched.push(app.displayName);
          continue;
        }
        if (app.categoryId === suggested.id) {
          unchanged += 1;
          continue;
        }
        this.db
          .update(apps)
          .set({ categoryId: suggested.id })
          .where(eq(apps.id, app.id))
          .run();
        updated += 1;
      }
    });
    transaction();
    return { updated, unchanged, unmatched };
  }

  createFavorite(input: FavoriteInput) {
    const value = { id: crypto.randomUUID(), ...input };
    this.db.insert(favorites).values(value).run();
    return value;
  }

  updateFavorite(id: string, input: Partial<FavoriteInput>) {
    this.db.update(favorites).set(input).where(eq(favorites.id, id)).run();
    return this.db.select().from(favorites).where(eq(favorites.id, id)).get();
  }

  deleteFavorite(id: string) {
    this.db.delete(favorites).where(eq(favorites.id, id)).run();
  }

  updatePreferences(patch: PreferencesPatch) {
    const {
      serverWidgetHiddenMetrics,
      serverWidgetMetricOrder,
      weatherLatitude,
      weatherLongitude,
      ...rest
    } = patch;
    this.db
      .update(preferences)
      .set({
        ...rest,
        ...(weatherLatitude !== undefined
          ? { weatherLatitude: Math.round(weatherLatitude * 1000) }
          : {}),
        ...(weatherLongitude !== undefined
          ? { weatherLongitude: Math.round(weatherLongitude * 1000) }
          : {}),
        ...(serverWidgetHiddenMetrics
          ? {
              serverWidgetHiddenMetrics: JSON.stringify(
                serverWidgetHiddenMetrics,
              ),
            }
          : {}),
        ...(serverWidgetMetricOrder
          ? { serverWidgetMetricOrder: JSON.stringify(serverWidgetMetricOrder) }
          : {}),
      })
      .where(eq(preferences.id, 1))
      .run();
    return this.getPreferences();
  }

  updateWidgetLayout(input: WidgetLayoutInput) {
    const transaction = this.sqlite.transaction(() => {
      for (const item of input.items) {
        if (item.kind === "server") {
          this.db
            .update(preferences)
            .set({ serverWidgetOrder: item.order })
            .where(eq(preferences.id, 1))
            .run();
        } else {
          this.db
            .update(apps)
            .set({ widgetOrder: item.order })
            .where(eq(apps.id, item.id))
            .run();
        }
      }
    });
    transaction();
  }

  private currentLayout(includeDisabled = false): LayoutConfiguration {
    const preferences = this.getPreferences();
    return {
      apps: this.getApps()
        .filter((app) => includeDisabled || app.widgetEnabled)
        .map((app) => ({
          appId: app.id,
          widgetEnabled: app.widgetEnabled,
          widgetOrder: app.widgetOrder,
          widgetSize: app.widgetSize,
          widgetShowSummary: app.widgetShowSummary,
          widgetShowMetrics: app.widgetShowMetrics,
          widgetShowInfrastructure: app.widgetShowInfrastructure,
          widgetShowProgress: app.widgetShowProgress,
          widgetShowSparkline: app.widgetShowSparkline,
          widgetChartMetric: app.widgetChartMetric,
          widgetChartType: app.widgetChartType,
          widgetChartSamples: app.widgetChartSamples,
          widgetShowLegend: app.widgetShowLegend,
          widgetMetricStyles: app.widgetMetricStyles,
          widgetStatLimit: app.widgetStatLimit,
          widgetMetricOrder: app.widgetMetricOrder,
          widgetHiddenMetrics: app.widgetHiddenMetrics,
          widgetPrimaryMetric: app.widgetPrimaryMetric,
          widgetCustomLabel: app.widgetCustomLabel,
          widgetWarningMetric: app.widgetWarningMetric,
          widgetWarningDirection: app.widgetWarningDirection,
          widgetWarningThreshold: app.widgetWarningThreshold,
          widgetRefreshIntervalMs: app.widgetRefreshIntervalMs,
        })),
      server: {
        enabled: preferences.showServerWidget,
        order: preferences.serverWidgetOrder,
        size: preferences.serverWidgetSize,
        showStats: preferences.serverWidgetShowStats,
        showDetails: preferences.serverWidgetShowDetails,
        showProgress: preferences.serverWidgetShowProgress,
        showNative: preferences.serverWidgetShowNative,
        showChart: preferences.serverWidgetShowChart,
        chartMetric: preferences.serverWidgetChartMetric,
        chartType: preferences.serverWidgetChartType,
        chartSamples: preferences.serverWidgetChartSamples,
        showLegend: preferences.serverWidgetShowLegend,
        hiddenMetrics: preferences.serverWidgetHiddenMetrics,
        metricOrder: preferences.serverWidgetMetricOrder,
        statLimit: preferences.serverWidgetStatLimit,
      },
    };
  }

  private currentDashboardProfileConfiguration(): DashboardProfileConfiguration {
    const currentPreferences = this.getPreferences();
    const currentCategories = this.getCategories();
    const categoryIds = new Set(
      currentCategories.map((category) => category.id),
    );
    return dashboardProfileConfigurationSchema.parse({
      apps: this.getApps().map((app) => ({
        appId: app.id,
        visible: app.visible,
        categoryId:
          app.categoryId && categoryIds.has(app.categoryId)
            ? app.categoryId
            : null,
        sortOrder: app.sortOrder,
      })),
      categories: currentCategories.map((category) => ({
        categoryId: category.id,
        sortOrder: category.sortOrder,
      })),
      favorites: this.getFavorites().map((favorite) => ({
        favoriteId: favorite.id,
        categoryId:
          favorite.categoryId && categoryIds.has(favorite.categoryId)
            ? favorite.categoryId
            : null,
        sortOrder: favorite.sortOrder,
      })),
      preferences: {
        theme: currentPreferences.theme,
        viewMode: currentPreferences.viewMode,
        accent: currentPreferences.accent,
        density: currentPreferences.density,
        contentWidth: currentPreferences.contentWidth,
        backgroundStyle: currentPreferences.backgroundStyle,
        wallpaperFit: currentPreferences.wallpaperFit,
        wallpaperPositionX: currentPreferences.wallpaperPositionX,
        wallpaperPositionY: currentPreferences.wallpaperPositionY,
        wallpaperZoom: currentPreferences.wallpaperZoom,
        weatherEnabled: currentPreferences.weatherEnabled,
        weatherLocation: currentPreferences.weatherLocation,
        weatherLatitude: currentPreferences.weatherLatitude,
        weatherLongitude: currentPreferences.weatherLongitude,
        reducedMotion: currentPreferences.reducedMotion,
        showHero: currentPreferences.showHero,
        showStatus: currentPreferences.showStatus,
      },
      layout: this.currentLayout(true),
    });
  }

  private ensureDashboardProfileNameAvailable(
    name: string,
    ignoredId?: string,
    enforceLimit = false,
  ) {
    const existing = this.db
      .select({ id: dashboardProfiles.id, name: dashboardProfiles.name })
      .from(dashboardProfiles)
      .all();
    if (enforceLimit && existing.length >= dashboardProfileLimit)
      throw new DashboardProfileLimitError();
    const normalizedName = name.toLowerCase();
    if (
      existing.some(
        (profile) =>
          profile.id !== ignoredId &&
          profile.name.toLowerCase() === normalizedName,
      )
    )
      throw new DashboardProfileNameConflictError();
  }

  getDashboardProfiles(): DashboardProfile[] {
    return this.db
      .select()
      .from(dashboardProfiles)
      .orderBy(dashboardProfiles.name)
      .all()
      .flatMap((profile) => {
        try {
          const parsed = dashboardProfileConfigurationSchema.safeParse(
            JSON.parse(profile.configuration) as unknown,
          );
          return parsed.success
            ? [
                {
                  id: profile.id,
                  name: profile.name,
                  configuration: parsed.data,
                  createdAt: profile.createdAt,
                  updatedAt: profile.updatedAt,
                },
              ]
            : [];
        } catch {
          return [];
        }
      });
  }

  getDashboardProfileSummaries(): DashboardProfileSummary[] {
    return this.db
      .select({
        id: dashboardProfiles.id,
        name: dashboardProfiles.name,
        createdAt: dashboardProfiles.createdAt,
        updatedAt: dashboardProfiles.updatedAt,
      })
      .from(dashboardProfiles)
      .orderBy(dashboardProfiles.name)
      .all();
  }

  getDashboardProfile(id: string): DashboardProfile | undefined {
    return this.getDashboardProfiles().find((profile) => profile.id === id);
  }

  createDashboardProfile(input: DashboardProfileInput): DashboardProfile {
    const parsedInput = dashboardProfileInputSchema.parse(input);
    this.ensureDashboardProfileNameAvailable(parsedInput.name, undefined, true);
    const timestamp = new Date().toISOString();
    const profile: DashboardProfile = {
      id: crypto.randomUUID(),
      name: parsedInput.name,
      configuration: this.currentDashboardProfileConfiguration(),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.db
      .insert(dashboardProfiles)
      .values({
        ...profile,
        configuration: JSON.stringify(profile.configuration),
      })
      .run();
    return profile;
  }

  importDashboardProfile(input: DashboardProfileImport): DashboardProfile {
    const parsedInput = dashboardProfileImportSchema.parse(input);
    this.ensureDashboardProfileNameAvailable(parsedInput.name, undefined, true);
    const timestamp = new Date().toISOString();
    const profile: DashboardProfile = {
      id: crypto.randomUUID(),
      name: parsedInput.name,
      configuration: parsedInput.configuration,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.db
      .insert(dashboardProfiles)
      .values({
        ...profile,
        configuration: JSON.stringify(profile.configuration),
      })
      .run();
    return profile;
  }

  updateDashboardProfile(
    id: string,
    input: DashboardProfileInput,
  ): DashboardProfile | undefined {
    const profile = this.getDashboardProfile(id);
    if (!profile) return undefined;
    const parsedInput = dashboardProfileInputSchema.parse(input);
    this.ensureDashboardProfileNameAvailable(parsedInput.name, id);
    this.db
      .update(dashboardProfiles)
      .set({ name: parsedInput.name, updatedAt: new Date().toISOString() })
      .where(eq(dashboardProfiles.id, id))
      .run();
    return this.getDashboardProfile(id);
  }

  deleteDashboardProfile(id: string): boolean {
    return (
      this.db
        .delete(dashboardProfiles)
        .where(eq(dashboardProfiles.id, id))
        .run().changes > 0
    );
  }

  applyDashboardProfile(id: string): boolean {
    const row = this.db
      .select()
      .from(dashboardProfiles)
      .where(eq(dashboardProfiles.id, id))
      .get();
    if (!row) return false;
    let rawConfiguration: unknown;
    try {
      rawConfiguration = JSON.parse(row.configuration) as unknown;
    } catch {
      return false;
    }
    const parsed =
      dashboardProfileConfigurationSchema.safeParse(rawConfiguration);
    if (!parsed.success) return false;
    const configuration = parsed.data;
    const activeCategoryIds = new Set(
      this.getCategories().map((category) => category.id),
    );
    const transaction = this.sqlite.transaction(() => {
      for (const item of configuration.apps) {
        this.db
          .update(apps)
          .set({
            visible: item.visible,
            categoryId:
              item.categoryId && activeCategoryIds.has(item.categoryId)
                ? item.categoryId
                : null,
            sortOrder: item.sortOrder,
          })
          .where(eq(apps.id, item.appId))
          .run();
      }
      for (const item of configuration.categories) {
        this.db
          .update(categories)
          .set({ sortOrder: item.sortOrder })
          .where(eq(categories.id, item.categoryId))
          .run();
      }
      for (const item of configuration.favorites) {
        this.db
          .update(favorites)
          .set({
            categoryId:
              item.categoryId && activeCategoryIds.has(item.categoryId)
                ? item.categoryId
                : null,
            sortOrder: item.sortOrder,
          })
          .where(eq(favorites.id, item.favoriteId))
          .run();
      }
      for (const item of configuration.layout.apps) {
        this.updateApp(item.appId, {
          widgetEnabled: item.widgetEnabled,
          widgetOrder: item.widgetOrder,
          widgetSize: item.widgetSize,
          widgetShowSummary: item.widgetShowSummary,
          widgetShowMetrics: item.widgetShowMetrics,
          widgetShowInfrastructure: item.widgetShowInfrastructure,
          widgetShowProgress: item.widgetShowProgress,
          widgetShowSparkline: item.widgetShowSparkline,
          widgetChartMetric: item.widgetChartMetric,
          widgetChartType: item.widgetChartType,
          widgetChartSamples: item.widgetChartSamples,
          widgetShowLegend: item.widgetShowLegend,
          widgetMetricStyles: item.widgetMetricStyles,
          widgetStatLimit: item.widgetStatLimit,
          widgetMetricOrder: item.widgetMetricOrder,
          widgetHiddenMetrics: item.widgetHiddenMetrics,
          widgetPrimaryMetric: item.widgetPrimaryMetric,
          widgetCustomLabel: item.widgetCustomLabel,
          widgetWarningMetric: item.widgetWarningMetric,
          widgetWarningDirection: item.widgetWarningDirection,
          widgetWarningThreshold: item.widgetWarningThreshold,
          widgetRefreshIntervalMs: item.widgetRefreshIntervalMs,
        });
      }
      this.updatePreferences(configuration.preferences);
      this.updatePreferences({
        showServerWidget: configuration.layout.server.enabled,
        serverWidgetOrder: configuration.layout.server.order,
        serverWidgetSize: configuration.layout.server.size,
        serverWidgetShowStats: configuration.layout.server.showStats,
        serverWidgetShowDetails: configuration.layout.server.showDetails,
        serverWidgetShowProgress: configuration.layout.server.showProgress,
        serverWidgetShowNative: configuration.layout.server.showNative,
        serverWidgetShowChart: configuration.layout.server.showChart,
        serverWidgetChartMetric: configuration.layout.server.chartMetric,
        serverWidgetChartType: configuration.layout.server.chartType,
        serverWidgetChartSamples: configuration.layout.server.chartSamples,
        serverWidgetShowLegend: configuration.layout.server.showLegend,
        serverWidgetHiddenMetrics: configuration.layout.server.hiddenMetrics,
        serverWidgetMetricOrder: configuration.layout.server.metricOrder,
        serverWidgetStatLimit: configuration.layout.server.statLimit,
      });
    });
    transaction();
    return true;
  }

  getLayoutPresets(): LayoutPreset[] {
    return this.db
      .select()
      .from(layoutPresets)
      .orderBy(layoutPresets.name)
      .all()
      .flatMap((preset) => {
        try {
          const parsed = layoutConfigurationSchema.safeParse(
            JSON.parse(preset.configuration) as unknown,
          );
          return parsed.success
            ? [{ ...preset, configuration: parsed.data }]
            : [];
        } catch {
          return [];
        }
      });
  }

  createLayoutPreset(input: LayoutPresetInput): LayoutPreset {
    const timestamp = new Date().toISOString();
    const preset: LayoutPreset = {
      id: crypto.randomUUID(),
      name: input.name,
      configuration: this.currentLayout(),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.db
      .insert(layoutPresets)
      .values({
        ...preset,
        configuration: JSON.stringify(preset.configuration),
      })
      .run();
    return preset;
  }

  importLayoutPreset(input: LayoutPresetImport): LayoutPreset {
    const timestamp = new Date().toISOString();
    const preset: LayoutPreset = {
      id: crypto.randomUUID(),
      name: input.name,
      configuration: input.configuration,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.db
      .insert(layoutPresets)
      .values({ ...preset, configuration: JSON.stringify(input.configuration) })
      .run();
    return preset;
  }

  deleteLayoutPreset(id: string): boolean {
    return (
      this.db.delete(layoutPresets).where(eq(layoutPresets.id, id)).run()
        .changes > 0
    );
  }

  applyLayoutPreset(id: string): boolean {
    const preset = this.getLayoutPresets().find((item) => item.id === id);
    if (!preset) return false;
    const transaction = this.sqlite.transaction(() => {
      this.db.update(apps).set({ widgetEnabled: false }).run();
      for (const item of preset.configuration.apps) {
        this.updateApp(item.appId, {
          widgetEnabled: item.widgetEnabled,
          widgetOrder: item.widgetOrder,
          widgetSize: item.widgetSize,
          widgetShowSummary: item.widgetShowSummary,
          widgetShowMetrics: item.widgetShowMetrics,
          widgetShowInfrastructure: item.widgetShowInfrastructure,
          widgetShowProgress: item.widgetShowProgress,
          widgetShowSparkline: item.widgetShowSparkline,
          widgetChartMetric: item.widgetChartMetric,
          widgetChartType: item.widgetChartType,
          widgetChartSamples: item.widgetChartSamples,
          widgetShowLegend: item.widgetShowLegend,
          widgetMetricStyles: item.widgetMetricStyles,
          widgetStatLimit: item.widgetStatLimit,
          widgetMetricOrder: item.widgetMetricOrder,
          widgetHiddenMetrics: item.widgetHiddenMetrics,
          widgetPrimaryMetric: item.widgetPrimaryMetric,
          widgetCustomLabel: item.widgetCustomLabel,
          widgetWarningMetric: item.widgetWarningMetric,
          widgetWarningDirection: item.widgetWarningDirection,
          widgetWarningThreshold: item.widgetWarningThreshold,
          widgetRefreshIntervalMs: item.widgetRefreshIntervalMs,
        });
      }
      this.updatePreferences({
        showServerWidget: preset.configuration.server.enabled,
        serverWidgetOrder: preset.configuration.server.order,
        serverWidgetSize: preset.configuration.server.size,
        serverWidgetShowStats: preset.configuration.server.showStats,
        serverWidgetShowDetails: preset.configuration.server.showDetails,
        serverWidgetShowProgress: preset.configuration.server.showProgress,
        serverWidgetShowNative: preset.configuration.server.showNative,
        serverWidgetShowChart: preset.configuration.server.showChart,
        serverWidgetChartMetric: preset.configuration.server.chartMetric,
        serverWidgetChartType: preset.configuration.server.chartType,
        serverWidgetChartSamples: preset.configuration.server.chartSamples,
        serverWidgetShowLegend: preset.configuration.server.showLegend,
        serverWidgetHiddenMetrics: preset.configuration.server.hiddenMetrics,
        serverWidgetMetricOrder: preset.configuration.server.metricOrder,
        serverWidgetStatLimit: preset.configuration.server.statLimit,
      });
    });
    transaction();
    return true;
  }

  export(): DockDeckExport {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      categories: this.getCategories(),
      apps: this.getApps().map(
        ({
          id,
          displayName,
          visible,
          personalProject,
          widgetEnabled,
          widgetSize,
          widgetShowSummary,
          widgetShowMetrics,
          widgetShowInfrastructure,
          widgetShowProgress,
          widgetShowSparkline,
          widgetChartMetric,
          widgetChartType,
          widgetChartSamples,
          widgetShowLegend,
          widgetMetricStyles,
          widgetStatLimit,
          widgetOrder,
          widgetMetricOrder,
          widgetHiddenMetrics,
          widgetPrimaryMetric,
          widgetCustomLabel,
          widgetWarningMetric,
          widgetWarningDirection,
          widgetWarningThreshold,
          widgetRefreshIntervalMs,
          categoryId,
          sortOrder,
          icon,
          localUrlOverride,
          externalUrlOverride,
        }) => ({
          id,
          displayName,
          visible,
          personalProject,
          widgetEnabled,
          widgetSize,
          widgetShowSummary,
          widgetShowMetrics,
          widgetShowInfrastructure,
          widgetShowProgress,
          widgetShowSparkline,
          widgetChartMetric,
          widgetChartType,
          widgetChartSamples,
          widgetShowLegend,
          widgetMetricStyles,
          widgetStatLimit,
          widgetOrder,
          widgetMetricOrder,
          widgetHiddenMetrics,
          widgetPrimaryMetric,
          widgetCustomLabel,
          widgetWarningMetric,
          widgetWarningDirection,
          widgetWarningThreshold,
          widgetRefreshIntervalMs,
          categoryId,
          sortOrder,
          icon,
          localUrlOverride,
          externalUrlOverride,
        }),
      ),
      favorites: this.getFavorites(),
      removedApps: this.getRemovedApps(),
      preferences: this.getPreferences(),
      layoutPresets: this.getLayoutPresets(),
      profiles: this.getDashboardProfiles(),
    };
  }

  import(payload: DockDeckExport) {
    const backup = importSchema.parse(payload);
    const transaction = this.sqlite.transaction(() => {
      this.db.delete(favorites).run();
      this.db.delete(categories).run();
      this.db.delete(removedApps).run();
      this.db.delete(layoutPresets).run();
      this.db.delete(dashboardProfiles).run();
      for (const category of backup.categories)
        this.db.insert(categories).values(category).run();
      for (const favorite of backup.favorites)
        this.db.insert(favorites).values(favorite).run();
      for (const technicalName of backup.removedApps ?? []) {
        this.db
          .insert(removedApps)
          .values({ technicalName, removedAt: new Date().toISOString() })
          .run();
        this.db.delete(apps).where(eq(apps.technicalName, technicalName)).run();
      }
      for (const app of backup.apps) {
        this.db
          .update(apps)
          .set({
            displayName: app.displayName,
            visible: app.visible,
            ...(app.personalProject !== undefined
              ? { personalProject: app.personalProject }
              : {}),
            widgetEnabled: app.widgetEnabled,
            widgetSize: app.widgetSize,
            widgetShowSummary: app.widgetShowSummary,
            widgetShowMetrics: app.widgetShowMetrics,
            widgetShowInfrastructure: app.widgetShowInfrastructure,
            widgetShowProgress: app.widgetShowProgress,
            widgetShowSparkline: app.widgetShowSparkline,
            widgetChartMetric: app.widgetChartMetric,
            widgetChartType: app.widgetChartType,
            widgetChartSamples: app.widgetChartSamples,
            widgetShowLegend: app.widgetShowLegend,
            widgetMetricStyles: app.widgetMetricStyles
              ? JSON.stringify(app.widgetMetricStyles)
              : undefined,
            widgetStatLimit: app.widgetStatLimit,
            widgetOrder: app.widgetOrder,
            widgetMetricOrder: app.widgetMetricOrder
              ? JSON.stringify(app.widgetMetricOrder)
              : undefined,
            widgetHiddenMetrics: app.widgetHiddenMetrics
              ? JSON.stringify(app.widgetHiddenMetrics)
              : undefined,
            widgetPrimaryMetric: app.widgetPrimaryMetric,
            widgetCustomLabel: app.widgetCustomLabel,
            widgetWarningMetric: app.widgetWarningMetric,
            widgetWarningDirection: app.widgetWarningDirection,
            widgetWarningThreshold: app.widgetWarningThreshold,
            widgetRefreshIntervalMs: app.widgetRefreshIntervalMs,
            categoryId: app.categoryId,
            sortOrder: app.sortOrder,
            icon: app.icon,
            localUrlOverride: app.localUrlOverride,
            externalUrlOverride: app.externalUrlOverride,
          })
          .where(and(eq(apps.id, app.id), sql`1 = 1`))
          .run();
      }
      this.updatePreferences(backup.preferences);
      for (const preset of backup.layoutPresets ?? []) {
        this.db
          .insert(layoutPresets)
          .values({
            ...preset,
            configuration: JSON.stringify(preset.configuration),
          })
          .run();
      }
      for (const profile of backup.profiles ?? []) {
        this.db
          .insert(dashboardProfiles)
          .values({
            ...profile,
            configuration: JSON.stringify(profile.configuration),
          })
          .run();
      }
    });
    transaction();
  }
}
