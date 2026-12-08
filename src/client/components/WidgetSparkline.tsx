import type {
  WidgetChartType,
  WidgetValueHistoryPoint,
} from "../../shared/contracts";

interface WidgetSparklineProps {
  history: WidgetValueHistoryPoint[];
  chartType: WidgetChartType;
  sampleLimit: number;
  label: string;
  showLegend: boolean;
}

export function WidgetSparkline({
  history,
  chartType,
  sampleLimit,
  label,
  showLegend,
}: WidgetSparklineProps) {
  const samples = history
    .filter((point) => Number.isFinite(point.value))
    .slice(-sampleLimit);
  if (samples.length < 2) return null;
  const values = samples.map((point) => point.value);
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const range = Math.max(0.001, maximum - minimum);
  const coordinates = values.map((value, index) => ({
    x: (index / Math.max(1, values.length - 1)) * 100,
    y: 28 - ((value - minimum) / range) * 24,
  }));
  const points = coordinates
    .map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");
  const barWidth = Math.max(1.5, 82 / values.length);
  return (
    <figure
      className={`widget-sparkline chart-${chartType}`}
      aria-label={`${label} recent trend`}
    >
      <svg viewBox="0 0 100 32" aria-hidden="true">
        {chartType === "bar" ? (
          coordinates.map(({ x, y }, index) => (
            <rect
              key={`${samples[index]?.sampledAt ?? "sample"}-${index}`}
              x={Math.max(0, x - barWidth / 2)}
              y={y}
              width={barWidth}
              height={30 - y}
              rx="1"
            />
          ))
        ) : (
          <>
            {chartType === "area" && (
              <polygon points={`0,30 ${points} 100,30`} />
            )}
            <polyline
              points={points}
              fill="none"
              vectorEffect="non-scaling-stroke"
            />
          </>
        )}
      </svg>
      {showLegend && (
        <figcaption>
          <span>{label}</span>
          <span>
            {values.at(-1)?.toLocaleString(undefined, {
              maximumFractionDigits: 1,
            })}{" "}
            · {values.length} samples
          </span>
        </figcaption>
      )}
    </figure>
  );
}
