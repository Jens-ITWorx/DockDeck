import {
  Activity,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Bot,
  BrainCircuit,
  Code2,
  Clock3,
  Cpu,
  Download,
  Film,
  Files,
  Gauge,
  HardDrive,
  Image,
  LockKeyhole,
  MemoryStick,
  Network,
  ShieldCheck,
} from "lucide-react";
import type {
  DockApp,
  IntegrationState,
  WidgetCapability,
  WidgetMetric,
  WidgetMetricDefinition,
  WidgetValueHistoryPoint,
} from "../../shared/contracts";
import {
  effectiveAppUrl,
  inferServiceKind,
  type ServiceKind,
  friendlyAppName,
} from "../../shared/domain";
import { ServiceIcon } from "./ServiceIcon";
import { WidgetSparkline } from "./WidgetSparkline";

const kindDetails: Record<
  ServiceKind,
  { label: string; icon: typeof Activity }
> = {
  dns: { label: "DNS-bescherming", icon: ShieldCheck },
  media: { label: "Streamingactiviteit", icon: Film },
  photos: { label: "Bibliotheekverwerking", icon: Image },
  automation: { label: "Automatiseringsengine", icon: Bot },
  downloads: { label: "Downloadengine", icon: Download },
  monitoring: { label: "Live telemetrie", icon: Gauge },
  code: { label: "Repositoryservice", icon: Code2 },
  ai: { label: "Lokale intelligentie", icon: BrainCircuit },
  documents: { label: "Documentworkflow", icon: Files },
  security: { label: "Beveiligde service", icon: LockKeyhole },
  service: { label: "Servicestatus", icon: HardDrive },
};

function formatBytes(value: number | null): string {
  if (value === null) return "—";
  if (value < 1024 ** 2) return `${Math.round(value / 1024)} KB`;
  if (value < 1024 ** 3) return `${Math.round(value / 1024 ** 2)} MB`;
  return `${(value / 1024 ** 3).toFixed(1)} GB`;
}

function formatRate(value: number | null | undefined): string {
  if (value == null) return "—";
  if (value < 1024) return `${Math.round(value)} B/s`;
  if (value < 1024 ** 2) return `${Math.round(value / 1024)} KB/s`;
  return `${(value / 1024 ** 2).toFixed(1)} MB/s`;
}

function formatUpdatedAt(value: string | null | undefined): string {
  if (!value) return "Wachten op vernieuwing";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Vernieuwingstijd onbekend";
  return `Bijgewerkt ${parsed.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

interface TailoredStat {
  label: string;
  value: string;
  numericValue?: number;
  icon?: typeof Activity;
  tone?: "default" | "positive" | "warning";
}

function numericDisplayValue(value: string): number | null {
  const match = value
    .trim()
    .replace(/,/g, "")
    .match(/^(-?\d+(?:\.\d+)?)\s*([kmgt])?/i);
  if (!match) return null;
  const parsed = Number(match[1]);
  if (!Number.isFinite(parsed)) return null;
  const suffix = match[2]?.toLowerCase();
  return (
    parsed *
    (suffix === "t"
      ? 1e12
      : suffix === "g"
        ? 1e9
        : suffix === "m"
          ? 1e6
          : suffix === "k"
            ? 1e3
            : 1)
  );
}

function capabilityFallback(
  capability: WidgetCapability,
  app: DockApp,
  metric: WidgetMetric | undefined,
) {
  const stats: TailoredStat[] = [
    {
      label: "Status",
      value: app.status,
      tone: app.status === "online" ? "positive" : "warning",
      icon: Activity,
    },
    {
      label: "CPU",
      value:
        metric?.cpuPercent == null ? "—" : `${metric.cpuPercent.toFixed(1)}%`,
      numericValue: metric?.cpuPercent ?? undefined,
      icon: Cpu,
    },
    {
      label: "Geheugen",
      value: formatBytes(metric?.memoryUsageBytes ?? null),
      numericValue: metric?.memoryUsageBytes ?? undefined,
      icon: MemoryStick,
    },
    {
      label: "Inkomend",
      value: formatRate(metric?.networkRxBytesPerSecond),
      numericValue: metric?.networkRxBytesPerSecond ?? undefined,
      icon: ArrowDown,
    },
    {
      label: "Uitgaand",
      value: formatRate(metric?.networkTxBytesPerSecond),
      numericValue: metric?.networkTxBytesPerSecond ?? undefined,
      icon: ArrowUp,
    },
    {
      label: "Processen",
      value: metric?.pids == null ? "—" : String(metric.pids),
      numericValue: metric?.pids ?? undefined,
      icon: Activity,
    },
  ];
  return {
    summary:
      app.status === "online"
        ? `${capability.label} is beschikbaar`
        : `${capability.label} vraagt aandacht`,
    detail:
      app.status === "online"
        ? "Dockertelemetrie actief · alleen-lezen"
        : (metric?.statusText ?? "Container is offline"),
    stats,
  };
}

function infrastructureHistory(
  metric: WidgetMetric | undefined,
  key: "cpu" | "memory" | "network",
): WidgetValueHistoryPoint[] {
  if (!metric) return [];
  return metric.history.flatMap((point) => {
    const value =
      key === "memory"
        ? point.memoryPercent
        : key === "network"
          ? point.networkRxBytesPerSecond
          : point.cpuPercent;
    return value === null ? [] : [{ sampledAt: point.sampledAt, value }];
  });
}

function tailoredFallback(
  kind: ServiceKind,
  app: DockApp,
  metric: WidgetMetric | undefined,
  providerState: IntegrationState | undefined,
): { summary: string; detail: string; stats: TailoredStat[] } {
  const incoming = metric?.networkRxBytesPerSecond;
  const outgoing = metric?.networkTxBytesPerSecond;
  const memory = formatBytes(metric?.memoryUsageBytes ?? null);
  const cpu =
    metric?.cpuPercent == null ? "—" : `${metric.cpuPercent.toFixed(1)}%`;
  if (kind === "downloads") {
    return {
      summary:
        incoming != null && incoming > 64 * 1024
          ? `Downloaden met ${formatRate(incoming)}`
          : "Downloadengine is inactief",
      detail: metric?.statusText ?? "Wachten op overdrachtstelemetrie",
      stats: [
        {
          label: "Downloadsnelheid",
          value: formatRate(incoming),
          icon: ArrowDown,
          tone: incoming ? "positive" : "default",
        },
        { label: "Uploadsnelheid", value: formatRate(outgoing), icon: ArrowUp },
        { label: "Werkgeheugen", value: memory, icon: MemoryStick },
      ],
    };
  }
  if (kind === "dns") {
    return {
      summary: "DNS-container is gekoppeld",
      detail:
        providerState?.state === "degraded"
          ? "Dockertelemetrie actief · optionele DNS-details niet bereikbaar"
          : (metric?.statusText ?? "Resolververkeer wordt gemonitord"),
      stats: [
        {
          label: "DNS-inkomend",
          value: formatRate(incoming),
          icon: ArrowDown,
          tone: "positive",
        },
        { label: "DNS-uitgaand", value: formatRate(outgoing), icon: ArrowUp },
        { label: "Resolvergeheugen", value: memory, icon: MemoryStick },
      ],
    };
  }
  if (kind === "media")
    return {
      summary: `Belasting media-engine ${cpu}`,
      detail: metric?.statusText ?? "Wachten op streamingtelemetrie",
      stats: [
        { label: "Transcodebelasting", value: cpu, icon: Cpu },
        { label: "Streamverkeer", value: formatRate(outgoing), icon: Film },
        { label: "Mediageheugen", value: memory, icon: MemoryStick },
      ],
    };
  if (kind === "photos")
    return {
      summary: `Belasting bibliotheekworker ${cpu}`,
      detail: metric?.statusText ?? "Wachten op bibliotheektelemetrie",
      stats: [
        { label: "Indexbelasting", value: cpu, icon: Cpu },
        { label: "Uploads", value: formatRate(incoming), icon: Image },
        { label: "Bibliotheekgeheugen", value: memory, icon: MemoryStick },
      ],
    };
  if (kind === "automation")
    return {
      summary:
        app.status === "online"
          ? "Automatiseringsengine reageert"
          : "Automatiseringen niet beschikbaar",
      detail: metric?.statusText ?? "Wachten op automatiseringstelemetrie",
      stats: [
        { label: "Eventbelasting", value: cpu, icon: Cpu },
        { label: "Eventverkeer", value: formatRate(incoming), icon: Network },
        { label: "Statusgeheugen", value: memory, icon: MemoryStick },
      ],
    };
  if (kind === "ai")
    return {
      summary:
        metric?.cpuPercent != null && metric.cpuPercent > 5
          ? `Inferentiewerklast actief · ${cpu} CPU`
          : "AI-runtime is gereed",
      detail: metric?.statusText ?? "Wachten op modeltelemetrie",
      stats: [
        { label: "Inferentiebelasting", value: cpu, icon: Cpu },
        { label: "Modelverkeer", value: formatRate(outgoing), icon: Network },
        { label: "Modelgeheugen", value: memory, icon: MemoryStick },
      ],
    };
  if (kind === "documents")
    return {
      summary:
        incoming != null && incoming > 32 * 1024
          ? "Documentinvoer is actief"
          : "Documentworkflow staat stand-by",
      detail: metric?.statusText ?? "Wachten op archieftelemetrie",
      stats: [
        { label: "Workerbelasting", value: cpu, icon: Cpu },
        { label: "Invoer", value: formatRate(incoming), icon: ArrowDown },
        { label: "Archiefgeheugen", value: memory, icon: MemoryStick },
      ],
    };
  if (kind === "security")
    return {
      summary:
        app.status === "online"
          ? "Beveiligde service is beschikbaar"
          : "Beveiligde service vraagt aandacht",
      detail:
        metric?.statusText ??
        "Wachten op telemetrie van de beveiligingsservice",
      stats: [
        { label: "Verzoekbelasting", value: cpu, icon: Cpu },
        {
          label: "Beveiligd verkeer",
          value: formatRate(incoming),
          icon: Network,
        },
        { label: "Servicegeheugen", value: memory, icon: MemoryStick },
      ],
    };
  return {
    summary:
      app.status === "online" ? "Service reageert" : "Service vraagt aandacht",
    detail: metric?.statusText ?? "Wachten op live telemetrie",
    stats: [
      { label: "Procesbelasting", value: cpu, icon: Cpu },
      { label: "Live inkomend", value: formatRate(incoming), icon: ArrowDown },
      { label: "Werkgeheugen", value: memory, icon: MemoryStick },
    ],
  };
}

interface ServiceWidgetProps {
  app: DockApp;
  metric?: WidgetMetric;
  capability?: WidgetCapability;
  providerState?: IntegrationState;
  externalAccess: boolean;
  index: number;
}

export function ServiceWidget({
  app,
  metric,
  capability,
  providerState,
  externalAccess,
  index,
}: ServiceWidgetProps) {
  const kind = inferServiceKind(`${app.technicalName} ${app.displayName}`);
  const details = kindDetails[kind];
  const KindIcon = details.icon;
  const url = effectiveAppUrl(app, externalAccess);
  const fallback = capability
    ? capabilityFallback(capability, app, metric)
    : tailoredFallback(kind, app, metric, providerState);
  const memoryPercent =
    metric?.memoryUsageBytes != null &&
    metric.memoryLimitBytes != null &&
    metric.memoryLimitBytes > 0
      ? Math.min(100, (metric.memoryUsageBytes / metric.memoryLimitBytes) * 100)
      : 0;
  const freshness =
    metric?.provider?.freshness ?? metric?.freshness ?? "unavailable";
  const providerThresholdStat = metric?.provider?.stats.find(
    (stat) => stat.label === app.widgetWarningMetric,
  );
  const thresholdValue =
    app.widgetWarningMetric === "memory"
      ? memoryPercent
      : app.widgetWarningMetric === "network"
        ? metric?.networkRxBytesPerSecond
        : app.widgetWarningMetric === "cpu"
          ? metric?.cpuPercent
          : (providerThresholdStat?.numericValue ??
            (providerThresholdStat
              ? numericDisplayValue(providerThresholdStat.value)
              : null));
  const warning =
    app.widgetWarningThreshold !== null &&
    thresholdValue != null &&
    (app.widgetWarningDirection === "below"
      ? thresholdValue <= app.widgetWarningThreshold
      : thresholdValue >= app.widgetWarningThreshold);
  const displayStats: TailoredStat[] = metric?.provider
    ? metric.provider.stats.map((stat) => ({ ...stat }))
    : fallback.stats;
  const orderedStats = displayStats
    .filter((stat) => !app.widgetHiddenMetrics.includes(stat.label))
    .sort((left, right) => {
      if (app.widgetPrimaryMetric) {
        if (left.label === app.widgetPrimaryMetric) return -1;
        if (right.label === app.widgetPrimaryMetric) return 1;
      }
      const leftIndex = app.widgetMetricOrder.indexOf(left.label);
      const rightIndex = app.widgetMetricOrder.indexOf(right.label);
      return (
        (leftIndex < 0 ? Number.MAX_SAFE_INTEGER : leftIndex) -
        (rightIndex < 0 ? Number.MAX_SAFE_INTEGER : rightIndex)
      );
    })
    .slice(0, app.widgetStatLimit);
  const definitions = new Map(
    capability?.metrics.map((definition) => [definition.label, definition]) ??
      [],
  );
  const requestedChart = app.widgetChartMetric;
  const providerHistory = metric?.provider?.history ?? {};
  const automaticProviderSeries = Object.entries(providerHistory).find(
    ([, history]) => history.length > 1,
  );
  const chartMetric =
    requestedChart === "auto"
      ? (automaticProviderSeries?.[0] ?? "cpu")
      : requestedChart;
  const chartHistory =
    chartMetric === "cpu" ||
    chartMetric === "memory" ||
    chartMetric === "network"
      ? infrastructureHistory(metric, chartMetric)
      : (providerHistory[chartMetric] ?? []);
  const body = (
    <>
      <header>
        <ServiceIcon
          name={friendlyAppName(app.displayName, app.technicalName)}
          icon={app.icon}
          index={index}
          className="widget-service-icon"
        />
        <span className="widget-title">
          <small>
            {app.widgetCustomLabel || metric?.provider?.label || details.label}
          </small>
          <strong>{friendlyAppName(app.displayName, app.technicalName)}</strong>
        </span>
        <span className={`widget-freshness ${freshness}`}>{freshness}</span>
        <span className={`widget-kind ${kind}`} aria-hidden="true">
          <KindIcon size={17} />
        </span>
      </header>
      {app.widgetShowSummary && (
        <div className="widget-state">
          <span className={`status-dot ${app.status}`} />
          <strong>{metric?.provider?.summary ?? fallback.summary}</strong>
          <small>
            {metric?.provider
              ? "Provider-API · alleen-lezen live data"
              : fallback.detail}
          </small>
        </div>
      )}
      {app.widgetShowMetrics && (
        <div className="provider-stats tailored-stats">
          {orderedStats.map((stat) => {
            const StatIcon = stat.icon;
            const definition = definitions.get(stat.label) as
              WidgetMetricDefinition | undefined;
            const presentation =
              app.widgetMetricStyles[stat.label] ??
              definition?.defaultStyle ??
              "value";
            const numericValue =
              stat.numericValue ?? numericDisplayValue(stat.value);
            const presentationValue =
              numericValue === null
                ? null
                : Math.max(0, Math.min(100, numericValue));
            return (
              <span
                className={`${stat.tone ?? "default"} metric-style-${presentation}`}
                key={stat.label}
              >
                {StatIcon && <StatIcon size={13} />}
                <small>{stat.label}</small>
                <strong>{stat.value}</strong>
                {presentation !== "value" && presentationValue !== null && (
                  <span
                    className="stat-visual"
                    role="meter"
                    aria-label={`${stat.label} ${presentation}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(presentationValue)}
                  >
                    <i style={{ width: `${presentationValue}%` }} />
                  </span>
                )}
              </span>
            );
          })}
        </div>
      )}
      {app.widgetShowSparkline && chartHistory.length > 1 && (
        <WidgetSparkline
          history={chartHistory}
          chartType={app.widgetChartType}
          sampleLimit={app.widgetChartSamples}
          label={
            chartMetric === "cpu"
              ? "Container-CPU"
              : chartMetric === "memory"
                ? "Containergeheugen"
                : chartMetric === "network"
                  ? "Inkomend netwerkverkeer"
                  : chartMetric
          }
          showLegend={app.widgetShowLegend}
        />
      )}
      {app.widgetShowInfrastructure && (
        <div className="widget-infra-line">
          <span>
            <Cpu size={12} />{" "}
            {metric?.cpuPercent == null
              ? "—"
              : `${metric.cpuPercent.toFixed(1)}%`}
          </span>
          <span>
            <MemoryStick size={12} />{" "}
            {formatBytes(metric?.memoryUsageBytes ?? null)}
          </span>
          <span>
            <Network size={12} /> {formatRate(metric?.networkRxBytesPerSecond)}
          </span>
          <span>
            <Activity size={12} /> {metric?.pids ?? "—"} PIDs
          </span>
          <span>
            <Clock3 size={12} />
            {formatUpdatedAt(metric?.provider?.updatedAt ?? metric?.updatedAt)}
          </span>
        </div>
      )}
      {app.widgetShowProgress && (
        <div
          className="memory-track"
          role="meter"
          aria-label="Geheugengebruik"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(memoryPercent)}
        >
          <span style={{ width: `${memoryPercent}%` }} />
        </div>
      )}
      {url && <ArrowUpRight className="widget-arrow" size={17} />}
    </>
  );
  return url ? (
    <a
      className={`service-widget ${app.status} service-widget-${kind} widget-size-${app.widgetSize}${warning ? " widget-warning" : ""}`}
      data-widget-size={app.widgetSize}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {body}
    </a>
  ) : (
    <article
      className={`service-widget ${app.status} service-widget-${kind} widget-size-${app.widgetSize}${warning ? " widget-warning" : ""}`}
      data-widget-size={app.widgetSize}
    >
      {body}
    </article>
  );
}
