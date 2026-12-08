import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const apps = sqliteTable("apps", {
  id: text("id").primaryKey(),
  technicalName: text("technical_name").notNull().unique(),
  displayName: text("display_name").notNull(),
  image: text("image"),
  icon: text("icon"),
  status: text("status", { enum: ["online", "offline", "unknown"] })
    .notNull()
    .default("unknown"),
  localUrl: text("local_url"),
  localUrlOverride: text("local_url_override"),
  externalUrl: text("external_url"),
  externalUrlOverride: text("external_url_override"),
  visible: integer("visible", { mode: "boolean" }).notNull().default(false),
  personalProject: integer("personal_project", { mode: "boolean" })
    .notNull()
    .default(false),
  widgetEnabled: integer("widget_enabled", { mode: "boolean" })
    .notNull()
    .default(false),
  widgetSize: text("widget_size", {
    enum: ["compact", "standard", "wide"],
  })
    .notNull()
    .default("standard"),
  widgetShowSummary: integer("widget_show_summary", { mode: "boolean" })
    .notNull()
    .default(true),
  widgetShowMetrics: integer("widget_show_metrics", { mode: "boolean" })
    .notNull()
    .default(true),
  widgetShowInfrastructure: integer("widget_show_infrastructure", {
    mode: "boolean",
  })
    .notNull()
    .default(true),
  widgetShowProgress: integer("widget_show_progress", { mode: "boolean" })
    .notNull()
    .default(true),
  widgetShowSparkline: integer("widget_show_sparkline", { mode: "boolean" })
    .notNull()
    .default(true),
  widgetChartMetric: text("widget_chart_metric").notNull().default("auto"),
  widgetChartType: text("widget_chart_type", {
    enum: ["line", "area", "bar"],
  })
    .notNull()
    .default("line"),
  widgetChartSamples: integer("widget_chart_samples").notNull().default(20),
  widgetShowLegend: integer("widget_show_legend", { mode: "boolean" })
    .notNull()
    .default(true),
  widgetMetricStyles: text("widget_metric_styles").notNull().default("{}"),
  widgetStatLimit: integer("widget_stat_limit").notNull().default(6),
  widgetOrder: integer("widget_order").notNull().default(0),
  widgetMetricOrder: text("widget_metric_order").notNull().default("[]"),
  widgetHiddenMetrics: text("widget_hidden_metrics").notNull().default("[]"),
  widgetPrimaryMetric: text("widget_primary_metric"),
  widgetCustomLabel: text("widget_custom_label"),
  widgetWarningMetric: text("widget_warning_metric").notNull().default("cpu"),
  widgetWarningDirection: text("widget_warning_direction", {
    enum: ["above", "below"],
  })
    .notNull()
    .default("above"),
  widgetWarningThreshold: integer("widget_warning_threshold"),
  widgetRefreshIntervalMs: integer("widget_refresh_interval_ms")
    .notNull()
    .default(30000),
  categoryId: text("category_id"),
  sortOrder: integer("sort_order").notNull().default(0),
  detectionSource: text("detection_source").notNull(),
  lastChecked: text("last_checked"),
  discoveredAt: text("discovered_at"),
  isNew: integer("is_new", { mode: "boolean" }).notNull().default(false),
});

export const removedApps = sqliteTable("removed_apps", {
  technicalName: text("technical_name").primaryKey(),
  removedAt: text("removed_at").notNull(),
});

export const categories = sqliteTable("categories", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  icon: text("icon").notNull().default("Layers3"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const favorites = sqliteTable("favorites", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  url: text("url").notNull(),
  icon: text("icon"),
  categoryId: text("category_id"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const layoutPresets = sqliteTable("layout_presets", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  configuration: text("configuration").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const dashboardProfiles = sqliteTable("dashboard_profiles", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  configuration: text("configuration").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const preferences = sqliteTable("preferences", {
  id: integer("id").primaryKey(),
  theme: text("theme", { enum: ["light", "dark", "harbor"] })
    .notNull()
    .default("light"),
  viewMode: text("view_mode", { enum: ["overview", "categories"] })
    .notNull()
    .default("overview"),
  accent: text("accent", { enum: ["coral", "ocean", "violet", "lime"] })
    .notNull()
    .default("coral"),
  density: text("density", {
    enum: ["compact", "comfortable", "spacious"],
  })
    .notNull()
    .default("comfortable"),
  contentWidth: text("content_width", {
    enum: ["focused", "wide", "fluid"],
  })
    .notNull()
    .default("wide"),
  backgroundStyle: text("background_style", {
    enum: ["aurora", "grid", "minimal"],
  })
    .notNull()
    .default("aurora"),
  wallpaperFit: text("wallpaper_fit", { enum: ["contain", "cover"] })
    .notNull()
    .default("contain"),
  wallpaperPositionX: integer("wallpaper_position_x").notNull().default(50),
  wallpaperPositionY: integer("wallpaper_position_y").notNull().default(50),
  wallpaperZoom: integer("wallpaper_zoom").notNull().default(100),
  weatherEnabled: integer("weather_enabled", { mode: "boolean" })
    .notNull()
    .default(true),
  weatherLocation: text("weather_location").notNull().default("Mol"),
  weatherLatitude: integer("weather_latitude").notNull().default(51191),
  weatherLongitude: integer("weather_longitude").notNull().default(5116),
  reducedMotion: integer("reduced_motion", { mode: "boolean" })
    .notNull()
    .default(false),
  showHero: integer("show_hero", { mode: "boolean" }).notNull().default(true),
  showStatus: integer("show_status", { mode: "boolean" })
    .notNull()
    .default(true),
  showServerWidget: integer("show_server_widget", { mode: "boolean" })
    .notNull()
    .default(true),
  serverWidgetSize: text("server_widget_size", {
    enum: ["compact", "standard", "wide"],
  })
    .notNull()
    .default("standard"),
  serverWidgetShowStats: integer("server_widget_show_stats", {
    mode: "boolean",
  })
    .notNull()
    .default(true),
  serverWidgetShowDetails: integer("server_widget_show_details", {
    mode: "boolean",
  })
    .notNull()
    .default(true),
  serverWidgetShowProgress: integer("server_widget_show_progress", {
    mode: "boolean",
  })
    .notNull()
    .default(true),
  serverWidgetShowNative: integer("server_widget_show_native", {
    mode: "boolean",
  })
    .notNull()
    .default(true),
  serverWidgetShowChart: integer("server_widget_show_chart", {
    mode: "boolean",
  })
    .notNull()
    .default(true),
  serverWidgetChartMetric: text("server_widget_chart_metric")
    .notNull()
    .default("Running containers"),
  serverWidgetChartType: text("server_widget_chart_type", {
    enum: ["line", "area", "bar"],
  })
    .notNull()
    .default("area"),
  serverWidgetChartSamples: integer("server_widget_chart_samples")
    .notNull()
    .default(20),
  serverWidgetShowLegend: integer("server_widget_show_legend", {
    mode: "boolean",
  })
    .notNull()
    .default(true),
  serverWidgetHiddenMetrics: text("server_widget_hidden_metrics")
    .notNull()
    .default("[]"),
  serverWidgetMetricOrder: text("server_widget_metric_order")
    .notNull()
    .default("[]"),
  serverWidgetStatLimit: integer("server_widget_stat_limit")
    .notNull()
    .default(8),
  serverWidgetOrder: integer("server_widget_order").notNull().default(0),
  serverName: text("server_name").notNull().default("Tower"),
  serverUrl: text("server_url").notNull().default(""),
  pollingIntervalMs: integer("polling_interval_ms").notNull().default(30000),
  externalAccess: integer("external_access", { mode: "boolean" })
    .notNull()
    .default(false),
});
