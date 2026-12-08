import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Gauge,
  RefreshCw,
  SlidersHorizontal,
  Tag,
  TrendingUp,
} from "lucide-react";
import type {
  AppPatch,
  DockApp,
  WidgetMetricDefinition,
  WidgetMetricStyle,
} from "../../shared/contracts";

interface WidgetAdvancedConfiguratorProps {
  app: DockApp;
  availableMetrics: WidgetMetricDefinition[];
  onChange: (patch: AppPatch, message: string) => void;
}

const refreshOptions = [
  { value: 15_000, label: "15 seconden" },
  { value: 30_000, label: "30 seconden" },
  { value: 60_000, label: "1 minuut" },
  { value: 120_000, label: "2 minuten" },
  { value: 300_000, label: "5 minuten" },
];

const chartSamples = [10, 20, 30, 45, 60];
const infrastructureMetrics = [
  { label: "cpu", name: "Container-CPU" },
  { label: "memory", name: "Containergeheugen" },
  { label: "network", name: "Inkomend netwerkverkeer" },
];

export function WidgetAdvancedConfigurator({
  app,
  availableMetrics,
  onChange,
}: WidgetAdvancedConfiguratorProps) {
  const metricLabels = availableMetrics.map((metric) => metric.label);
  const orderedMetrics = [
    ...app.widgetMetricOrder.filter((label) => metricLabels.includes(label)),
    ...metricLabels.filter((label) => !app.widgetMetricOrder.includes(label)),
  ].filter((label) => !app.widgetHiddenMetrics.includes(label));
  const chartableMetrics = availableMetrics.filter(
    (metric) => metric.chartable,
  );
  const warningMetrics = [
    ...infrastructureMetrics,
    ...availableMetrics
      .filter((metric) => metric.unit !== "text")
      .map((metric) => ({ label: metric.label, name: metric.label })),
  ];
  const moveMetric = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (!orderedMetrics[target]) return;
    const next = [...orderedMetrics];
    [next[index], next[target]] = [next[target]!, next[index]!];
    onChange({ widgetMetricOrder: next }, "Volgorde van metingen bijgewerkt");
  };
  const setMetricStyle = (label: string, style: WidgetMetricStyle) =>
    onChange(
      {
        widgetMetricStyles: { ...app.widgetMetricStyles, [label]: style },
      },
      `Weergave van ${label} bijgewerkt`,
    );

  return (
    <details className="widget-advanced-config">
      <summary>
        <Gauge size={14} /> Volledige paneelconfiguratie
      </summary>
      <div className="widget-advanced-grid">
        <label>
          <span>
            <Tag size={13} /> Eigen paneellabel
          </span>
          <input
            name={`widgetLabel-${app.id}`}
            defaultValue={app.widgetCustomLabel ?? ""}
            placeholder="Gebruik een appspecifiek label"
            maxLength={64}
            onBlur={(event) => {
              const value = event.target.value.trim() || null;
              if (value !== app.widgetCustomLabel)
                onChange(
                  { widgetCustomLabel: value },
                  "Paneellabel bijgewerkt",
                );
            }}
          />
        </label>
        <label>
          <span>Primaire statistiek</span>
          <select
            name={`widgetPrimaryMetric-${app.id}`}
            value={app.widgetPrimaryMetric ?? ""}
            onChange={(event) =>
              onChange(
                { widgetPrimaryMetric: event.target.value || null },
                "Primaire meting bijgewerkt",
              )
            }
          >
            <option value="">Automatisch</option>
            {orderedMetrics.map((metric) => (
              <option value={metric} key={metric}>
                {metric}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Maximum aantal statistieken</span>
          <select
            name={`widgetStatLimit-${app.id}`}
            value={app.widgetStatLimit}
            onChange={(event) =>
              onChange(
                { widgetStatLimit: Number(event.target.value) },
                "Limiet voor statistieken bijgewerkt",
              )
            }
          >
            {Array.from({ length: 12 }, (_, index) => index + 1).map(
              (limit) => (
                <option value={limit} key={limit}>
                  {limit} statistieken
                </option>
              ),
            )}
          </select>
        </label>
        <label>
          <span>Paneelvolgorde</span>
          <input
            name={`widgetOrder-${app.id}`}
            type="number"
            min={0}
            max={10_000}
            defaultValue={app.widgetOrder}
            onBlur={(event) => {
              const value = Number(event.target.value);
              if (value !== app.widgetOrder)
                onChange({ widgetOrder: value }, "Paneelvolgorde bijgewerkt");
            }}
          />
        </label>
        <label>
          <span>
            <RefreshCw size={13} /> Vernieuwingsinterval
          </span>
          <select
            name={`widgetRefreshInterval-${app.id}`}
            value={app.widgetRefreshIntervalMs}
            onChange={(event) =>
              onChange(
                { widgetRefreshIntervalMs: Number(event.target.value) },
                "Vernieuwingsinterval bijgewerkt",
              )
            }
          >
            {refreshOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <section className="widget-config-section" aria-label="Trendgrafiek">
        <header>
          <BarChart3 size={14} />
          <span>
            <strong>Trendgrafiek</strong>
            <small>
              Kies een echte reeks, grafiekstijl en geheugenvenster.
            </small>
          </span>
        </header>
        <div className="widget-advanced-grid">
          <label>
            <span>Reeks</span>
            <select
              name={`widgetChartMetric-${app.id}`}
              value={app.widgetChartMetric}
              onChange={(event) =>
                onChange(
                  { widgetChartMetric: event.target.value },
                  "Grafiekreeks bijgewerkt",
                )
              }
            >
              <option value="auto">Beste beschikbare signaal</option>
              {infrastructureMetrics.map((metric) => (
                <option key={metric.label} value={metric.label}>
                  {metric.name}
                </option>
              ))}
              {chartableMetrics.map((metric) => (
                <option key={metric.label} value={metric.label}>
                  {metric.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Grafiekstijl</span>
            <select
              name={`widgetChartType-${app.id}`}
              value={app.widgetChartType}
              onChange={(event) =>
                onChange(
                  {
                    widgetChartType: event.target.value as
                      "line" | "area" | "bar",
                  },
                  "Grafiekstijl bijgewerkt",
                )
              }
            >
              <option value="line">Lijn</option>
              <option value="area">Vlak</option>
              <option value="bar">Balken</option>
            </select>
          </label>
          <label>
            <span>Geschiedenisvenster</span>
            <select
              name={`widgetChartSamples-${app.id}`}
              value={app.widgetChartSamples}
              onChange={(event) =>
                onChange(
                  { widgetChartSamples: Number(event.target.value) },
                  "Grafiekvenster bijgewerkt",
                )
              }
            >
              {chartSamples.map((value) => (
                <option key={value} value={value}>
                  Laatste {value} metingen
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className={
              app.widgetShowSparkline
                ? "sparkline-toggle active"
                : "sparkline-toggle"
            }
            aria-pressed={app.widgetShowSparkline}
            onClick={() =>
              onChange(
                { widgetShowSparkline: !app.widgetShowSparkline },
                app.widgetShowSparkline
                  ? "Grafiek verborgen"
                  : "Grafiek ingeschakeld",
              )
            }
          >
            <TrendingUp size={15} />
            <span>
              <strong>Grafiek tonen</strong>
              <small>Geschiedenis blijft alleen in het geheugen</small>
            </span>
          </button>
          <button
            type="button"
            className={
              app.widgetShowLegend
                ? "sparkline-toggle active"
                : "sparkline-toggle"
            }
            aria-pressed={app.widgetShowLegend}
            onClick={() =>
              onChange(
                { widgetShowLegend: !app.widgetShowLegend },
                "Grafieklegenda bijgewerkt",
              )
            }
          >
            <SlidersHorizontal size={15} />
            <span>
              <strong>Legenda tonen</strong>
              <small>Reeks, waarde en aantal metingen</small>
            </span>
          </button>
        </div>
      </section>

      <section
        className="widget-config-section"
        aria-label="Paneelwaarschuwing"
      >
        <header>
          <Gauge size={14} />
          <span>
            <strong>Visuele waarschuwing</strong>
            <small>
              Markeer de kaart wanneer een gekozen numeriek signaal een
              drempelwaarde overschrijdt.
            </small>
          </span>
        </header>
        <div className="widget-advanced-grid">
          <label>
            <span>Waarschuwingssignaal</span>
            <select
              name={`widgetWarningMetric-${app.id}`}
              value={app.widgetWarningMetric}
              onChange={(event) =>
                onChange(
                  { widgetWarningMetric: event.target.value },
                  "Waarschuwingsmeting bijgewerkt",
                )
              }
            >
              {warningMetrics.map((metric) => (
                <option value={metric.label} key={metric.label}>
                  {metric.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Activeringsrichting</span>
            <select
              name={`widgetWarningDirection-${app.id}`}
              value={app.widgetWarningDirection}
              onChange={(event) =>
                onChange(
                  {
                    widgetWarningDirection: event.target.value as
                      "above" | "below",
                  },
                  "Waarschuwingsrichting bijgewerkt",
                )
              }
            >
              <option value="above">Op of boven</option>
              <option value="below">Op of onder</option>
            </select>
          </label>
          <label>
            <span>Drempelwaarde</span>
            <input
              name={`widgetWarningThreshold-${app.id}`}
              type="number"
              min={0}
              max={1_000_000_000_000}
              defaultValue={app.widgetWarningThreshold ?? ""}
              placeholder="Uitgeschakeld"
              onBlur={(event) => {
                const parsed = event.target.value
                  ? Number(event.target.value)
                  : null;
                if (parsed !== app.widgetWarningThreshold)
                  onChange(
                    { widgetWarningThreshold: parsed },
                    "Waarschuwingsdrempel bijgewerkt",
                  );
              }}
            />
          </label>
        </div>
      </section>

      <div
        className="metric-visibility-list"
        aria-label="Zichtbare app-metingen"
      >
        <strong>Appspecifieke metingen</strong>
        <small>
          Kies elke statistiek en of die als waarde, meter of voortgangsbalk
          verschijnt.
        </small>
        <div>
          {availableMetrics.map((metric) => {
            const visible = !app.widgetHiddenMetrics.includes(metric.label);
            const style =
              app.widgetMetricStyles[metric.label] ?? metric.defaultStyle;
            return (
              <div className="metric-config-row" key={metric.label}>
                <button
                  type="button"
                  className={visible ? "active" : ""}
                  aria-pressed={visible}
                  onClick={() =>
                    onChange(
                      {
                        widgetHiddenMetrics: visible
                          ? [...app.widgetHiddenMetrics, metric.label]
                          : app.widgetHiddenMetrics.filter(
                              (label) => label !== metric.label,
                            ),
                      },
                      `${metric.label} ${visible ? "verborgen" : "ingeschakeld"}`,
                    )
                  }
                >
                  <span>{metric.label}</span>
                  <small>{metric.description}</small>
                </button>
                <label>
                  <span className="sr-only">Weergave van {metric.label}</span>
                  <select
                    name={`widgetMetricStyle-${app.id}-${metric.label}`}
                    value={style}
                    disabled={!visible}
                    onChange={(event) =>
                      setMetricStyle(
                        metric.label,
                        event.target.value as WidgetMetricStyle,
                      )
                    }
                    aria-label={`Weergave van ${metric.label}`}
                  >
                    <option value="value">Waarde</option>
                    <option value="gauge">Meter</option>
                    <option value="progress">Voortgang</option>
                  </select>
                </label>
              </div>
            );
          })}
        </div>
      </div>
      {orderedMetrics.length > 1 && (
        <div
          className="metric-order-list"
          aria-label="Weergavevolgorde van metingen"
        >
          {orderedMetrics.map((metric, index) => (
            <span key={metric}>
              <strong>{metric}</strong>
              <button
                type="button"
                disabled={index === 0}
                onClick={() => moveMetric(index, -1)}
                aria-label={`${metric} eerder plaatsen`}
              >
                <ArrowUp size={12} />
              </button>
              <button
                type="button"
                disabled={index === orderedMetrics.length - 1}
                onClick={() => moveMetric(index, 1)}
                aria-label={`${metric} later plaatsen`}
              >
                <ArrowDown size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
    </details>
  );
}
