import { z } from "zod";
import { dashboardProfileLimit } from "./limits.js";

export const themeSchema = z.enum(["light", "dark", "harbor"]);
export const viewModeSchema = z.enum(["overview", "categories"]);
export const accentSchema = z.enum(["coral", "ocean", "violet", "lime"]);
export const densitySchema = z.enum(["compact", "comfortable", "spacious"]);
export const contentWidthSchema = z.enum(["focused", "wide", "fluid"]);
export const backgroundStyleSchema = z.enum(["aurora", "grid", "minimal"]);
export const wallpaperFitSchema = z.enum(["contain", "cover"]);
export const statusSchema = z.enum(["online", "offline", "unknown"]);
export const widgetSizeSchema = z.enum(["compact", "standard", "wide"]);
export const widgetFreshnessSchema = z.enum(["fresh", "stale", "unavailable"]);
export const widgetChartTypeSchema = z.enum(["line", "area", "bar"]);
export const widgetMetricStyleSchema = z.enum(["value", "gauge", "progress"]);
export const widgetWarningDirectionSchema = z.enum(["above", "below"]);
export const widgetThresholdMetricSchema = z.string().trim().min(1).max(64);
export const widgetMetricOrderSchema = z
  .array(z.string().trim().min(1).max(64))
  .max(24);
export const widgetHiddenMetricsSchema = z
  .array(z.string().trim().min(1).max(64))
  .max(24);
export const widgetMetricStylesSchema = z
  .record(z.string().trim().min(1).max(64), widgetMetricStyleSchema)
  .refine((value) => Object.keys(value).length <= 24, {
    message: "At most 24 metric presentation styles are allowed",
  });
const webUrlSchema = z
  .string()
  .url()
  .refine(
    (value) => ["http:", "https:"].includes(new URL(value).protocol),
    "Only HTTP(S) URLs are allowed",
  );

export const appPatchSchema = z
  .object({
    displayName: z.string().trim().min(1).max(80).optional(),
    icon: z.string().trim().max(500).nullable().optional(),
    visible: z.boolean().optional(),
    personalProject: z.boolean().optional(),
    widgetEnabled: z.boolean().optional(),
    widgetSize: widgetSizeSchema.optional(),
    widgetShowSummary: z.boolean().optional(),
    widgetShowMetrics: z.boolean().optional(),
    widgetShowInfrastructure: z.boolean().optional(),
    widgetShowProgress: z.boolean().optional(),
    widgetShowSparkline: z.boolean().optional(),
    widgetChartMetric: z.string().trim().min(1).max(64).optional(),
    widgetChartType: widgetChartTypeSchema.optional(),
    widgetChartSamples: z.number().int().min(5).max(60).optional(),
    widgetShowLegend: z.boolean().optional(),
    widgetMetricStyles: widgetMetricStylesSchema.optional(),
    widgetStatLimit: z.number().int().min(1).max(12).optional(),
    widgetOrder: z.number().int().min(0).max(10_000).optional(),
    widgetMetricOrder: widgetMetricOrderSchema.optional(),
    widgetHiddenMetrics: widgetHiddenMetricsSchema.optional(),
    widgetPrimaryMetric: z.string().trim().min(1).max(64).nullable().optional(),
    widgetCustomLabel: z.string().trim().max(64).nullable().optional(),
    widgetWarningMetric: widgetThresholdMetricSchema.optional(),
    widgetWarningDirection: widgetWarningDirectionSchema.optional(),
    widgetWarningThreshold: z
      .number()
      .min(0)
      .max(1_000_000_000_000)
      .nullable()
      .optional(),
    widgetRefreshIntervalMs: z
      .number()
      .int()
      .min(10_000)
      .max(300_000)
      .optional(),
    categoryId: z.string().nullable().optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
    localUrlOverride: webUrlSchema.nullable().optional(),
    externalUrlOverride: webUrlSchema.nullable().optional(),
  })
  .strict();

export const appReviewInputSchema = z
  .object({
    ids: z.array(z.string().min(1).max(255)).min(1).max(500),
    action: z.discriminatedUnion("type", [
      z.object({ type: z.literal("review") }).strict(),
      z
        .object({
          type: z.literal("categorize"),
          categoryId: z.string().min(1).max(255).nullable(),
        })
        .strict(),
    ]),
  })
  .strict();

export type AppReviewInput = z.infer<typeof appReviewInputSchema>;

export const categoryInputSchema = z
  .object({
    name: z.string().trim().min(1).max(48),
    icon: z.string().trim().max(64).default("Layers3"),
    sortOrder: z.number().int().min(0).max(10_000).default(0),
  })
  .strict();

export const favoriteInputSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    url: webUrlSchema,
    icon: z.string().trim().max(500).nullable().default(null),
    categoryId: z.string().nullable().default(null),
    sortOrder: z.number().int().min(0).max(10_000).default(0),
  })
  .strict();

export const preferencesPatchSchema = z
  .object({
    theme: themeSchema.optional(),
    viewMode: viewModeSchema.optional(),
    accent: accentSchema.optional(),
    density: densitySchema.optional(),
    contentWidth: contentWidthSchema.optional(),
    backgroundStyle: backgroundStyleSchema.optional(),
    wallpaperFit: wallpaperFitSchema.optional(),
    wallpaperPositionX: z.number().int().min(0).max(100).optional(),
    wallpaperPositionY: z.number().int().min(0).max(100).optional(),
    wallpaperZoom: z.number().int().min(80).max(160).optional(),
    weatherEnabled: z.boolean().optional(),
    weatherLocation: z.string().trim().min(1).max(80).optional(),
    weatherLatitude: z.number().min(-90).max(90).optional(),
    weatherLongitude: z.number().min(-180).max(180).optional(),
    reducedMotion: z.boolean().optional(),
    showHero: z.boolean().optional(),
    showStatus: z.boolean().optional(),
    showServerWidget: z.boolean().optional(),
    serverWidgetSize: widgetSizeSchema.optional(),
    serverWidgetShowStats: z.boolean().optional(),
    serverWidgetShowDetails: z.boolean().optional(),
    serverWidgetShowProgress: z.boolean().optional(),
    serverWidgetShowNative: z.boolean().optional(),
    serverWidgetShowChart: z.boolean().optional(),
    serverWidgetChartMetric: z.string().trim().min(1).max(64).optional(),
    serverWidgetChartType: widgetChartTypeSchema.optional(),
    serverWidgetChartSamples: z.number().int().min(5).max(60).optional(),
    serverWidgetShowLegend: z.boolean().optional(),
    serverWidgetHiddenMetrics: widgetHiddenMetricsSchema.optional(),
    serverWidgetMetricOrder: widgetMetricOrderSchema.optional(),
    serverWidgetStatLimit: z.number().int().min(1).max(12).optional(),
    serverWidgetOrder: z.number().int().min(0).max(10_000).optional(),
    serverName: z.string().trim().min(1).max(64).optional(),
    serverUrl: webUrlSchema.optional(),
    pollingIntervalMs: z.number().int().min(10_000).max(300_000).optional(),
    externalAccess: z.boolean().optional(),
  })
  .strict();

const backupPreferencesSchema = z.object({
  theme: themeSchema,
  viewMode: viewModeSchema,
  pollingIntervalMs: z.number().int().min(10_000).max(300_000),
  externalAccess: z.boolean(),
  accent: accentSchema.optional(),
  density: densitySchema.optional(),
  contentWidth: contentWidthSchema.optional(),
  backgroundStyle: backgroundStyleSchema.optional(),
  wallpaperFit: wallpaperFitSchema.optional(),
  wallpaperPositionX: z.number().int().min(0).max(100).optional(),
  wallpaperPositionY: z.number().int().min(0).max(100).optional(),
  wallpaperZoom: z.number().int().min(80).max(160).optional(),
  weatherEnabled: z.boolean().optional(),
  weatherLocation: z.string().trim().min(1).max(80).optional(),
  weatherLatitude: z.number().min(-90).max(90).optional(),
  weatherLongitude: z.number().min(-180).max(180).optional(),
  reducedMotion: z.boolean().optional(),
  showHero: z.boolean().optional(),
  showStatus: z.boolean().optional(),
  showServerWidget: z.boolean().optional(),
  serverWidgetSize: widgetSizeSchema.optional(),
  serverWidgetShowStats: z.boolean().optional(),
  serverWidgetShowDetails: z.boolean().optional(),
  serverWidgetShowProgress: z.boolean().optional(),
  serverWidgetShowNative: z.boolean().optional(),
  serverWidgetShowChart: z.boolean().optional(),
  serverWidgetChartMetric: z.string().trim().min(1).max(64).optional(),
  serverWidgetChartType: widgetChartTypeSchema.optional(),
  serverWidgetChartSamples: z.number().int().min(5).max(60).optional(),
  serverWidgetShowLegend: z.boolean().optional(),
  serverWidgetHiddenMetrics: widgetHiddenMetricsSchema.optional(),
  serverWidgetMetricOrder: widgetMetricOrderSchema.optional(),
  serverWidgetStatLimit: z.number().int().min(1).max(12).optional(),
  serverWidgetOrder: z.number().int().min(0).max(10_000).optional(),
  serverName: z.string().trim().min(1).max(64).optional(),
  serverUrl: webUrlSchema.optional(),
});

const layoutAppSchema = z.object({
  appId: z.string(),
  widgetEnabled: z.boolean(),
  widgetOrder: z.number().int().min(0).max(10_000),
  widgetSize: widgetSizeSchema,
  widgetShowSummary: z.boolean(),
  widgetShowMetrics: z.boolean(),
  widgetShowInfrastructure: z.boolean(),
  widgetShowProgress: z.boolean(),
  widgetShowSparkline: z.boolean(),
  widgetChartMetric: z.string().trim().min(1).max(64).default("auto"),
  widgetChartType: widgetChartTypeSchema.default("line"),
  widgetChartSamples: z.number().int().min(5).max(60).default(20),
  widgetShowLegend: z.boolean().default(true),
  widgetMetricStyles: widgetMetricStylesSchema.default({}),
  widgetStatLimit: z.number().int().min(1).max(12).default(6),
  widgetMetricOrder: widgetMetricOrderSchema,
  widgetHiddenMetrics: widgetHiddenMetricsSchema.default([]),
  widgetPrimaryMetric: z.string().max(64).nullable(),
  widgetCustomLabel: z.string().max(64).nullable(),
  widgetWarningMetric: widgetThresholdMetricSchema,
  widgetWarningDirection: widgetWarningDirectionSchema.default("above"),
  widgetWarningThreshold: z.number().min(0).max(1_000_000_000_000).nullable(),
  widgetRefreshIntervalMs: z.number().int().min(10_000).max(300_000),
});

export const layoutConfigurationSchema = z.object({
  apps: z.array(layoutAppSchema).max(100),
  server: z.object({
    enabled: z.boolean(),
    order: z.number().int().min(0).max(10_000),
    size: widgetSizeSchema,
    showStats: z.boolean(),
    showDetails: z.boolean(),
    showProgress: z.boolean(),
    showNative: z.boolean(),
    showChart: z.boolean().default(true),
    chartMetric: z.string().trim().min(1).max(64).default("Running containers"),
    chartType: widgetChartTypeSchema.default("area"),
    chartSamples: z.number().int().min(5).max(60).default(20),
    showLegend: z.boolean().default(true),
    hiddenMetrics: widgetHiddenMetricsSchema.default([]),
    metricOrder: widgetMetricOrderSchema.default([]),
    statLimit: z.number().int().min(1).max(12).default(8),
  }),
});

export const dashboardProfileItemLimit = 500;
const dashboardProfileIdSchema = z.string().trim().min(1).max(255);
const dashboardProfileNameSchema = z.string().trim().min(1).max(48);

const dashboardProfileAppSchema = z
  .object({
    appId: dashboardProfileIdSchema,
    visible: z.boolean(),
    categoryId: dashboardProfileIdSchema.nullable(),
    sortOrder: z.number().int().min(0).max(10_000),
  })
  .strict();

const dashboardProfileCategorySchema = z
  .object({
    categoryId: dashboardProfileIdSchema,
    sortOrder: z.number().int().min(0).max(10_000),
  })
  .strict();

const dashboardProfileFavoriteSchema = z
  .object({
    favoriteId: dashboardProfileIdSchema,
    categoryId: dashboardProfileIdSchema.nullable(),
    sortOrder: z.number().int().min(0).max(10_000),
  })
  .strict();

const dashboardProfileLayoutAppSchema = layoutAppSchema
  .extend({ appId: dashboardProfileIdSchema })
  .strict();

const dashboardProfileLayoutConfigurationSchema = z
  .object({
    apps: z
      .array(dashboardProfileLayoutAppSchema)
      .max(dashboardProfileItemLimit),
    server: layoutConfigurationSchema.shape.server.strict(),
  })
  .strict();

export const dashboardProfilePreferencesSchema = z
  .object({
    theme: themeSchema,
    viewMode: viewModeSchema,
    accent: accentSchema,
    density: densitySchema,
    contentWidth: contentWidthSchema,
    backgroundStyle: backgroundStyleSchema,
    wallpaperFit: wallpaperFitSchema,
    wallpaperPositionX: z.number().int().min(0).max(100),
    wallpaperPositionY: z.number().int().min(0).max(100),
    wallpaperZoom: z.number().int().min(80).max(160),
    weatherEnabled: z.boolean(),
    weatherLocation: z.string().trim().min(1).max(80),
    weatherLatitude: z.number().min(-90).max(90),
    weatherLongitude: z.number().min(-180).max(180),
    reducedMotion: z.boolean(),
    showHero: z.boolean(),
    showStatus: z.boolean(),
  })
  .strict();

export const dashboardProfileConfigurationSchema = z
  .object({
    apps: z.array(dashboardProfileAppSchema).max(dashboardProfileItemLimit),
    categories: z
      .array(dashboardProfileCategorySchema)
      .max(dashboardProfileItemLimit),
    favorites: z
      .array(dashboardProfileFavoriteSchema)
      .max(dashboardProfileItemLimit),
    preferences: dashboardProfilePreferencesSchema,
    layout: dashboardProfileLayoutConfigurationSchema,
  })
  .strict()
  .superRefine((configuration, context) => {
    const appIds = new Set(configuration.apps.map((item) => item.appId));
    const categoryIds = new Set(
      configuration.categories.map((item) => item.categoryId),
    );
    const favoriteIds = new Set(
      configuration.favorites.map((item) => item.favoriteId),
    );
    if (appIds.size !== configuration.apps.length)
      context.addIssue({
        code: "custom",
        path: ["apps"],
        message: "App references must be unique",
      });
    if (categoryIds.size !== configuration.categories.length)
      context.addIssue({
        code: "custom",
        path: ["categories"],
        message: "Category references must be unique",
      });
    if (favoriteIds.size !== configuration.favorites.length)
      context.addIssue({
        code: "custom",
        path: ["favorites"],
        message: "Favorite references must be unique",
      });
    const widgetAppIds = new Set<string>();
    for (const [index, item] of configuration.layout.apps.entries()) {
      if (widgetAppIds.has(item.appId))
        context.addIssue({
          code: "custom",
          path: ["layout", "apps", index, "appId"],
          message: "Widget app references must be unique",
        });
      widgetAppIds.add(item.appId);
      if (!appIds.has(item.appId))
        context.addIssue({
          code: "custom",
          path: ["layout", "apps", index, "appId"],
          message: "Widget app reference must exist in the profile apps",
        });
    }
    if (widgetAppIds.size !== appIds.size)
      context.addIssue({
        code: "custom",
        path: ["layout", "apps"],
        message: "Widget layout must contain every profile app",
      });
    for (const [index, item] of configuration.apps.entries()) {
      if (item.categoryId && !categoryIds.has(item.categoryId))
        context.addIssue({
          code: "custom",
          path: ["apps", index, "categoryId"],
          message: "App category reference must exist in profile categories",
        });
    }
    for (const [index, item] of configuration.favorites.entries()) {
      if (item.categoryId && !categoryIds.has(item.categoryId))
        context.addIssue({
          code: "custom",
          path: ["favorites", index, "categoryId"],
          message:
            "Favorite category reference must exist in profile categories",
        });
    }
  });

export const dashboardProfileInputSchema = z
  .object({ name: dashboardProfileNameSchema })
  .strict();

const dashboardProfileRecordSchema = z
  .object({
    id: dashboardProfileIdSchema,
    name: dashboardProfileNameSchema,
    configuration: dashboardProfileConfigurationSchema,
    createdAt: z.string().datetime().max(40),
    updatedAt: z.string().datetime().max(40),
  })
  .strict();

export const dashboardProfileImportSchema = z
  .object({
    version: z.literal(1),
    name: dashboardProfileNameSchema,
    configuration: dashboardProfileConfigurationSchema,
  })
  .strict();

const dashboardProfilesBackupSchema = z
  .array(dashboardProfileRecordSchema)
  .max(dashboardProfileLimit)
  .superRefine((profiles, context) => {
    const ids = new Set<string>();
    const names = new Set<string>();
    for (const [index, profile] of profiles.entries()) {
      const normalizedName = profile.name.toLowerCase();
      if (ids.has(profile.id))
        context.addIssue({
          code: "custom",
          path: [index, "id"],
          message: "Dashboard profile IDs must be unique",
        });
      if (names.has(normalizedName))
        context.addIssue({
          code: "custom",
          path: [index, "name"],
          message: "Dashboard profile names must be unique",
        });
      ids.add(profile.id);
      names.add(normalizedName);
    }
  });

export const layoutPresetInputSchema = z
  .object({ name: z.string().trim().min(1).max(48) })
  .strict();

export const layoutPresetImportSchema = z
  .object({
    version: z.literal(1),
    name: z.string().trim().min(1).max(48),
    configuration: layoutConfigurationSchema,
  })
  .strict();

export const widgetLayoutInputSchema = z
  .object({
    items: z
      .array(
        z.object({
          id: z.string(),
          kind: z.enum(["server", "app"]),
          order: z.number().int().min(0).max(10_000),
        }),
      )
      .min(1)
      .max(101),
  })
  .strict()
  .refine(
    (value) =>
      new Set(value.items.map((item) => item.id)).size === value.items.length,
    "Layout items must be unique",
  );

export const importSchema = z.object({
  version: z.literal(1),
  exportedAt: z.string(),
  categories: z.array(categoryInputSchema.extend({ id: z.string() })),
  apps: z.array(
    appPatchSchema.extend({
      id: z.string(),
      displayName: z.string(),
      visible: z.boolean(),
      sortOrder: z.number(),
    }),
  ),
  favorites: z.array(favoriteInputSchema.extend({ id: z.string() })),
  removedApps: z.array(z.string().trim().min(1).max(255)).optional(),
  preferences: backupPreferencesSchema,
  layoutPresets: z
    .array(
      z.object({
        id: z.string(),
        name: z.string().trim().min(1).max(48),
        configuration: layoutConfigurationSchema,
        createdAt: z.string(),
        updatedAt: z.string(),
      }),
    )
    .optional(),
  profiles: dashboardProfilesBackupSchema.optional(),
});

export type Theme = z.infer<typeof themeSchema>;
export type ViewMode = z.infer<typeof viewModeSchema>;
export type Accent = z.infer<typeof accentSchema>;
export type Density = z.infer<typeof densitySchema>;
export type ContentWidth = z.infer<typeof contentWidthSchema>;
export type BackgroundStyle = z.infer<typeof backgroundStyleSchema>;
export type WallpaperFit = z.infer<typeof wallpaperFitSchema>;
export type WidgetSize = z.infer<typeof widgetSizeSchema>;
export type WidgetFreshness = z.infer<typeof widgetFreshnessSchema>;
export type WidgetChartType = z.infer<typeof widgetChartTypeSchema>;
export type WidgetMetricStyle = z.infer<typeof widgetMetricStyleSchema>;
export type WidgetWarningDirection = z.infer<
  typeof widgetWarningDirectionSchema
>;
export type WidgetThresholdMetric = z.infer<typeof widgetThresholdMetricSchema>;
export type AppPatch = z.infer<typeof appPatchSchema>;
export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type FavoriteInput = z.infer<typeof favoriteInputSchema>;
export type PreferencesPatch = z.infer<typeof preferencesPatchSchema>;
export type DockDeckExport = z.infer<typeof importSchema>;
export type LayoutConfiguration = z.infer<typeof layoutConfigurationSchema>;
export type LayoutPresetInput = z.infer<typeof layoutPresetInputSchema>;
export type LayoutPresetImport = z.infer<typeof layoutPresetImportSchema>;
export type WidgetLayoutInput = z.infer<typeof widgetLayoutInputSchema>;
export type DashboardProfileConfiguration = z.infer<
  typeof dashboardProfileConfigurationSchema
>;
export type DashboardProfileInput = z.infer<typeof dashboardProfileInputSchema>;
export type DashboardProfileImport = z.infer<
  typeof dashboardProfileImportSchema
>;
export type DashboardProfileBackup = z.infer<
  typeof dashboardProfileRecordSchema
>;
export type DashboardProfileExport = z.infer<
  typeof dashboardProfileImportSchema
>;

export interface DockApp {
  id: string;
  technicalName: string;
  displayName: string;
  image: string | null;
  icon: string | null;
  status: z.infer<typeof statusSchema>;
  localUrl: string | null;
  localUrlOverride: string | null;
  externalUrl: string | null;
  externalUrlOverride: string | null;
  visible: boolean;
  personalProject: boolean;
  widgetEnabled: boolean;
  widgetSize: WidgetSize;
  widgetShowSummary: boolean;
  widgetShowMetrics: boolean;
  widgetShowInfrastructure: boolean;
  widgetShowProgress: boolean;
  widgetShowSparkline: boolean;
  widgetChartMetric: string;
  widgetChartType: WidgetChartType;
  widgetChartSamples: number;
  widgetShowLegend: boolean;
  widgetMetricStyles: Record<string, WidgetMetricStyle>;
  widgetStatLimit: number;
  widgetOrder: number;
  widgetMetricOrder: string[];
  widgetHiddenMetrics: string[];
  widgetPrimaryMetric: string | null;
  widgetCustomLabel: string | null;
  widgetWarningMetric: WidgetThresholdMetric;
  widgetWarningDirection: WidgetWarningDirection;
  widgetWarningThreshold: number | null;
  widgetRefreshIntervalMs: number;
  categoryId: string | null;
  sortOrder: number;
  detectionSource: string;
  lastChecked: string | null;
  discoveredAt: string | null;
  isNew: boolean;
}

export interface WidgetMetric {
  statusText: string;
  cpuPercent: number | null;
  memoryUsageBytes: number | null;
  memoryLimitBytes: number | null;
  networkRxBytes: number | null;
  networkTxBytes: number | null;
  networkRxBytesPerSecond: number | null;
  networkTxBytesPerSecond: number | null;
  pids: number | null;
  updatedAt: string | null;
  freshness: WidgetFreshness;
  history: WidgetHistoryPoint[];
  provider?: ProviderWidget;
}

export interface WidgetHistoryPoint {
  sampledAt: string;
  cpuPercent: number | null;
  memoryPercent: number | null;
  networkRxBytesPerSecond: number | null;
}

export type ProviderKind =
  | "adguard"
  | "plex"
  | "immich"
  | "homeAssistant"
  | "arr"
  | "ollama"
  | "glances"
  | "tautulli"
  | "paperless"
  | "gitea"
  | "jellyfin"
  | "seerr"
  | "prowlarr"
  | "authentik"
  | "npm"
  | "portainer"
  | "grafana"
  | "prometheus"
  | "deluge"
  | "qbittorrent"
  | "jdownloader"
  | "tdarr"
  | "bazarr"
  | "vaultwarden"
  | "nextcloud"
  | "audiobookshelf"
  | "netdata"
  | "peertube"
  | "custom";

export interface ProviderStat {
  label: string;
  value: string;
  numericValue?: number;
  tone?: "default" | "positive" | "warning";
}

export interface ProviderWidget {
  kind: ProviderKind;
  label: string;
  summary: string;
  stats: ProviderStat[];
  updatedAt: string;
  freshness: WidgetFreshness;
  history?: Record<string, WidgetValueHistoryPoint[]>;
}

export interface WidgetValueHistoryPoint {
  sampledAt: string;
  value: number;
}

export interface WidgetCapability {
  appId: string;
  technicalName: string;
  label: string;
  description: string;
  features: string[];
  metrics: WidgetMetricDefinition[];
  source: "provider" | "tailored-docker" | "custom-get";
  credentialMode: "none" | "optional" | "required";
  recommended: boolean;
}

export interface WidgetMetricDefinition {
  label: string;
  description: string;
  group: "activity" | "library" | "health" | "performance" | "system";
  defaultVisible: boolean;
  defaultStyle: WidgetMetricStyle;
  chartable: boolean;
  unit: "count" | "percent" | "bytes" | "rate" | "duration" | "text";
}

export interface ServerWidgetMetric {
  url: string;
  hostName: string;
  operatingSystem: string;
  architecture: string;
  dockerVersion: string;
  cpuCount: number;
  totalMemoryBytes: number;
  containers: number;
  containersRunning: number;
  containersPaused: number;
  containersStopped: number;
  images: number;
  updatedAt: string;
  freshness: WidgetFreshness;
  native: UnraidNativeMetric | null;
  history?: Record<string, WidgetValueHistoryPoint[]>;
}

export interface UnraidStorageGroup {
  name: string;
  kind: "array" | "pool";
  status: string;
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
  hottestTemperatureC: number | null;
  deviceCount: number;
}

export interface UnraidNativeMetric {
  arrayState: string;
  parityStatus: string;
  parityErrors: number;
  lastParityCheck: string | null;
  resyncPercent: number | null;
  hottestTemperatureC: number | null;
  storage: UnraidStorageGroup[];
  upsStatus: string | null;
  upsLoadPercent: number | null;
  upsBatteryPercent: number | null;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  sortOrder: number;
}

export interface CategoryOrganizationResult {
  updated: number;
  unchanged: number;
  unmatched: string[];
}

export interface Favorite extends FavoriteInput {
  id: string;
}

export interface Preferences {
  theme: Theme;
  viewMode: ViewMode;
  accent: Accent;
  density: Density;
  contentWidth: ContentWidth;
  backgroundStyle: BackgroundStyle;
  wallpaperFit: WallpaperFit;
  wallpaperPositionX: number;
  wallpaperPositionY: number;
  wallpaperZoom: number;
  weatherEnabled: boolean;
  weatherLocation: string;
  weatherLatitude: number;
  weatherLongitude: number;
  reducedMotion: boolean;
  showHero: boolean;
  showStatus: boolean;
  showServerWidget: boolean;
  serverWidgetSize: WidgetSize;
  serverWidgetShowStats: boolean;
  serverWidgetShowDetails: boolean;
  serverWidgetShowProgress: boolean;
  serverWidgetShowNative: boolean;
  serverWidgetShowChart: boolean;
  serverWidgetChartMetric: string;
  serverWidgetChartType: WidgetChartType;
  serverWidgetChartSamples: number;
  serverWidgetShowLegend: boolean;
  serverWidgetHiddenMetrics: string[];
  serverWidgetMetricOrder: string[];
  serverWidgetStatLimit: number;
  serverWidgetOrder: number;
  serverName: string;
  serverUrl: string;
  pollingIntervalMs: number;
  externalAccess: boolean;
}

export interface IntegrationState {
  id: string;
  label: string;
  state: "connected" | "degraded" | "disabled";
  message: string;
  checkedAt: string;
  requiredEnvironment?: string[];
  credentialFields?: Array<{
    key: string;
    label: string;
    type: "url" | "text" | "password";
    placeholder: string;
    required?: boolean;
  }>;
}

export const integrationCredentialInputSchema = z
  .object({
    values: z.record(z.string(), z.string().trim().max(2048)),
  })
  .refine((input) => Object.keys(input.values).length <= 4, {
    message: "Too many credential fields",
  });

export type IntegrationCredentialInput = z.infer<
  typeof integrationCredentialInputSchema
>;

export interface DashboardPayload {
  apps: DockApp[];
  categories: Category[];
  favorites: Favorite[];
  preferences: Preferences;
  integrations: IntegrationState[];
  widgetMetrics: Record<string, WidgetMetric>;
  widgetCapabilities: WidgetCapability[];
  serverWidget: ServerWidgetMetric | null;
  layoutPresets: LayoutPreset[];
  profiles: DashboardProfileSummary[];
  wallpaper: WallpaperDescriptor | null;
}

export interface WallpaperDescriptor {
  url: string;
  updatedAt: string;
}

export interface WeatherMetric {
  location: string;
  temperatureC: number;
  weatherCode: number;
  isDay: boolean;
  summary: string;
  updatedAt: string;
}

export interface LayoutPreset {
  id: string;
  name: string;
  configuration: LayoutConfiguration;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardProfile {
  id: string;
  name: string;
  configuration: DashboardProfileConfiguration;
  createdAt: string;
  updatedAt: string;
}

export type DashboardProfileSummary = Omit<DashboardProfile, "configuration">;

export interface SystemDiagnostics {
  status: "healthy" | "degraded";
  generatedAt: string;
  version: string;
  database: "connected";
  enabledWidgets: number;
  staleWidgets: number;
  unavailableWidgets: number;
  integrations: Array<
    Pick<IntegrationState, "id" | "label" | "state" | "checkedAt">
  >;
  unraidNative: "connected" | "unavailable";
  pwa: "enabled";
}
