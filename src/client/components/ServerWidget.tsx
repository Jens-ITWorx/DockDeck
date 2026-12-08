import {
  ArrowUpRight,
  BatteryCharging,
  Boxes,
  Clock3,
  Cpu,
  HardDrive,
  Layers3,
  MemoryStick,
  Server,
  ShieldCheck,
  Thermometer,
} from "lucide-react";
import type {
  ServerWidgetMetric,
  WidgetChartType,
  WidgetSize,
} from "../../shared/contracts";
import { WidgetSparkline } from "./WidgetSparkline";

function formatMemory(value: number) {
  return value > 0 ? `${Math.round(value / 1024 ** 3)} GB` : "—";
}

interface ServerWidgetProps {
  metric: ServerWidgetMetric | null;
  size: WidgetSize;
  showStats: boolean;
  showDetails: boolean;
  showProgress: boolean;
  showNative: boolean;
  showChart: boolean;
  chartMetric: string;
  chartType: WidgetChartType;
  chartSamples: number;
  showLegend: boolean;
  hiddenMetrics: string[];
  metricOrder: string[];
  statLimit: number;
}

const statLabels = [
  "CPU cores",
  "Memory capacity",
  "Stopped containers",
  "Array state",
  "Storage used",
  "Hottest temperature",
  "UPS battery",
];

export function ServerWidget({
  metric,
  size,
  showStats,
  showDetails,
  showProgress,
  showNative,
  showChart,
  chartMetric,
  chartType,
  chartSamples,
  showLegend,
  hiddenMetrics,
  metricOrder,
  statLimit,
}: ServerWidgetProps) {
  const runningPercent = metric?.containers
    ? Math.round((metric.containersRunning / metric.containers) * 100)
    : 0;
  const visibleLabels = statLabels
    .filter((label) => !hiddenMetrics.includes(label))
    .sort((left, right) => {
      const leftIndex = metricOrder.indexOf(left);
      const rightIndex = metricOrder.indexOf(right);
      return (
        (leftIndex < 0 ? Number.MAX_SAFE_INTEGER : leftIndex) -
        (rightIndex < 0 ? Number.MAX_SAFE_INTEGER : rightIndex)
      );
    })
    .slice(0, statLimit);
  const isShown = (label: string) => visibleLabels.includes(label);
  const chartHistory = metric?.history?.[chartMetric] ?? [];
  return (
    <article
      className={`service-widget server-widget widget-size-${size}`}
      data-widget-size={size}
    >
      <header>
        <span className="server-widget-icon">
          <Server size={22} />
        </span>
        <span className="widget-title">
          <small>UNRAID SERVER</small>
          {metric ? (
            <a
              className="server-title-link"
              href={metric.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <strong>{metric.hostName}</strong>
              <ArrowUpRight size={13} />
            </a>
          ) : (
            <strong>Wachten op Unraid</strong>
          )}
        </span>
        <span className={`server-health ${metric ? "online" : "unknown"}`}>
          {metric ? metric.freshness : "Offline"}
        </span>
      </header>
      {showDetails && (
        <div className="server-summary">
          <strong>{metric?.containersRunning ?? 0}</strong>
          <span>
            containers actief
            <small>
              {metric?.operatingSystem ??
                "Docker-hostinformatie niet beschikbaar"}
            </small>
          </span>
        </div>
      )}
      {showStats && (
        <div className="provider-stats server-stats">
          {isShown("CPU cores") && (
            <span>
              <Cpu size={14} />
              <small>CPU-kernen</small>
              <strong>{metric?.cpuCount ?? "—"}</strong>
            </span>
          )}
          {isShown("Memory capacity") && (
            <span>
              <MemoryStick size={14} />
              <small>Geheugencapaciteit</small>
              <strong>{formatMemory(metric?.totalMemoryBytes ?? 0)}</strong>
            </span>
          )}
          {isShown("Stopped containers") && (
            <span>
              <Boxes size={14} />
              <small>Gestopte containers</small>
              <strong>{metric?.containersStopped ?? "—"}</strong>
            </span>
          )}
        </div>
      )}
      {showNative && metric?.native && (
        <div className="unraid-native-grid">
          {isShown("Array state") && (
            <span>
              <ShieldCheck size={14} />
              <small>Arraystatus</small>
              <strong>{metric.native.arrayState}</strong>
              <em>
                {metric.native.parityErrors
                  ? `${metric.native.parityErrors} pariteitsfouten`
                  : metric.native.parityStatus}
              </em>
            </span>
          )}
          {isShown("Storage used") && (
            <span>
              <HardDrive size={14} />
              <small>Opslag gebruikt</small>
              <strong>
                {metric.native.storage.length
                  ? formatMemory(
                      metric.native.storage.reduce(
                        (total, group) => total + group.usedBytes,
                        0,
                      ),
                    )
                  : "—"}
              </strong>
              <em>{metric.native.storage.length} array-/poolgroepen</em>
            </span>
          )}
          {isShown("Hottest temperature") && (
            <span>
              <Thermometer size={14} />
              <small>Hoogste temperatuur</small>
              <strong>
                {metric.native.hottestTemperatureC === null
                  ? "—"
                  : `${Math.round(metric.native.hottestTemperatureC)}°C`}
              </strong>
              <em>Schijf- en hostsensoren</em>
            </span>
          )}
          {isShown("UPS battery") && (
            <span>
              <BatteryCharging size={14} />
              <small>UPS-batterij</small>
              <strong>{metric.native.upsStatus ?? "Niet beschikbaar"}</strong>
              <em>
                {metric.native.upsBatteryPercent === null
                  ? "Optionele statusbron"
                  : `${Math.round(metric.native.upsBatteryPercent)}% batterij`}
              </em>
            </span>
          )}
        </div>
      )}
      {showChart && chartHistory.length > 1 && (
        <WidgetSparkline
          history={chartHistory}
          chartType={chartType}
          sampleLimit={chartSamples}
          label={chartMetric}
          showLegend={showLegend}
        />
      )}
      {showDetails && (
        <div className="server-footer">
          <span>
            <Layers3 size={12} /> {metric?.images ?? 0} images
          </span>
          <span>
            <HardDrive size={12} /> Docker {metric?.dockerVersion ?? "—"}
          </span>
          <span>
            <Clock3 size={12} />
            {metric
              ? `Bijgewerkt ${new Date(metric.updatedAt).toLocaleTimeString(
                  [],
                  {
                    hour: "2-digit",
                    minute: "2-digit",
                  },
                )}`
              : "Wachten op vernieuwing"}
          </span>
        </div>
      )}
      {showProgress && (
        <div
          className="memory-track"
          role="meter"
          aria-label="Actieve containers"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={runningPercent}
        >
          <span style={{ width: `${runningPercent}%` }} />
        </div>
      )}
    </article>
  );
}
