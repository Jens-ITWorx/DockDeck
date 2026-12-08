import {
  Activity,
  KeyRound,
  PanelsTopLeft,
  RefreshCw,
  Search,
  ServerCog,
  Sparkles,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { DashboardPayload, DockApp } from "../../../shared/contracts";
import { api } from "../../api";
import type { Performer } from "./SettingsShared";
import { SectionHeader } from "./SettingsShared";
import { OperationsSettings } from "../OperationsSettings";
import { ServiceIcon } from "../ServiceIcon";
import { WidgetAdvancedConfigurator } from "../WidgetAdvancedConfigurator";
import { WidgetConfigurator } from "../WidgetConfigurator";
import { ServerWidgetAdvancedConfigurator } from "../ServerWidgetAdvancedConfigurator";
import { WidgetPresetManager } from "../WidgetPresetManager";
import { IntegrationCredentials } from "./IntegrationCredentials";

export function GeneralSettings({
  data,
  perform,
}: {
  data: DashboardPayload;
  perform: Performer;
}) {
  const [view, setView] = useState<"panels" | "status">("panels");
  return (
    <>
      <SectionHeader
        eyebrow="DASHBOARD EN SYSTEEM"
        title="Algemeen"
        copy="Beheer je bestaande read-only dashboardpanelen en bekijk de operationele status van DockDeck."
      />
      <div className="settings-subnav" aria-label="Algemene instellingen">
        <button
          type="button"
          className={view === "panels" ? "active" : ""}
          onClick={() => setView("panels")}
        >
          <PanelsTopLeft size={16} /> Dashboardpanelen
        </button>
        <button
          type="button"
          className={view === "status" ? "active" : ""}
          onClick={() => setView("status")}
        >
          <Activity size={16} /> Systeemstatus
        </button>
      </div>
      {view === "panels" ? (
        <WidgetsSettings data={data} perform={perform} />
      ) : (
        <OperationsSettings data={data} />
      )}
    </>
  );
}

function appWidgetSections(app: DockApp) {
  return [
    {
      id: "summary",
      label: "Live samenvatting",
      description: "Huidige status en providercontext",
      enabled: app.widgetShowSummary,
    },
    {
      id: "metrics",
      label: "Servicemetingen",
      description: "Belangrijkste waarden van provider of app",
      enabled: app.widgetShowMetrics,
    },
    {
      id: "infrastructure",
      label: "Docker-telemetrie",
      description: "CPU, geheugen, verkeer en aantal processen",
      enabled: app.widgetShowInfrastructure,
    },
    {
      id: "progress",
      label: "Geheugenbalk",
      description: "Werkgeheugen tegenover containerlimiet",
      enabled: app.widgetShowProgress,
    },
  ];
}

function WidgetsSettings({
  data,
  perform,
}: {
  data: DashboardPayload;
  perform: Performer;
}) {
  const serverSections = [
    {
      id: "stats",
      label: "Capaciteitsmetingen",
      description: "CPU-kernen, geheugen en gestopte containers",
      enabled: data.preferences.serverWidgetShowStats,
    },
    {
      id: "details",
      label: "Hostdetails",
      description: "Actief totaal, besturingssysteem, images en Docker-versie",
      enabled: data.preferences.serverWidgetShowDetails,
    },
    {
      id: "progress",
      label: "Statusbalk",
      description: "Verhouding actieve containers in één oogopslag",
      enabled: data.preferences.serverWidgetShowProgress,
    },
    {
      id: "native",
      label: "Unraid-arraydetails",
      description: "Array, pool, parity, temperatuur en optionele UPS-status",
      enabled: data.preferences.serverWidgetShowNative,
    },
  ];
  return (
    <>
      <SectionHeader
        eyebrow="PERSOONLIJKE LIVEPANELEN"
        title="Dashboardpanelen"
        copy="Kies de belangrijke services en stel daarna de grootte en informatielagen per paneel in. Wijzigingen verschijnen direct op je dashboard."
      />
      <article className="server-widget-config">
        <header>
          <span className="studio-mark">
            <ServerCog size={18} />
          </span>
          <span>
            <strong>Unraid server</strong>
            <small>Hostcapaciteit, runtimestatus en Docker-inventaris</small>
          </span>
          <button
            className={`switch ${data.preferences.showServerWidget ? "on" : ""}`}
            role="switch"
            aria-label="Unraid-serverpaneel tonen"
            aria-checked={data.preferences.showServerWidget}
            onClick={() =>
              perform(
                () =>
                  api.updatePreferences({
                    showServerWidget: !data.preferences.showServerWidget,
                  }),
                data.preferences.showServerWidget
                  ? "Unraid-paneel verborgen"
                  : "Unraid-paneel ingeschakeld",
              )
            }
          >
            <span />
          </button>
        </header>
        <div className="server-identity-fields">
          <label>
            <span>Servernaam</span>
            <input
              name="serverName"
              defaultValue={data.preferences.serverName}
              maxLength={64}
              onBlur={(event) => {
                const serverName = event.target.value.trim();
                if (serverName && serverName !== data.preferences.serverName)
                  void perform(
                    () => api.updatePreferences({ serverName }),
                    "Servernaam bijgewerkt",
                  );
              }}
            />
          </label>
          <label>
            <span>Unraid WebUI URL</span>
            <input
              name="serverUrl"
              type="url"
              defaultValue={data.preferences.serverUrl}
              placeholder="http://host.local:5000"
              onBlur={(event) => {
                const serverUrl = event.target.value.trim();
                if (serverUrl && serverUrl !== data.preferences.serverUrl)
                  void perform(
                    () => api.updatePreferences({ serverUrl }),
                    "Unraid-URL bijgewerkt",
                  );
              }}
            />
            <small>
              Tower opent dit adres; de standaardpoort van Unraid is 5000.
            </small>
          </label>
        </div>
        {data.preferences.showServerWidget && (
          <>
            <WidgetConfigurator
              label="Unraid server"
              size={data.preferences.serverWidgetSize}
              sections={serverSections}
              onSizeChange={(serverWidgetSize) =>
                void perform(
                  () => api.updatePreferences({ serverWidgetSize }),
                  `Unraid-paneel ingesteld op ${serverWidgetSize}`,
                )
              }
              onSectionChange={(id, enabled) => {
                const patch =
                  id === "stats"
                    ? { serverWidgetShowStats: enabled }
                    : id === "details"
                      ? { serverWidgetShowDetails: enabled }
                      : id === "progress"
                        ? { serverWidgetShowProgress: enabled }
                        : { serverWidgetShowNative: enabled };
                void perform(
                  () => api.updatePreferences(patch),
                  "Inhoud van Unraid-paneel bijgewerkt",
                );
              }}
            />
            <ServerWidgetAdvancedConfigurator
              preferences={data.preferences}
              onChange={(patch, message) =>
                void perform(() => api.updatePreferences(patch), message)
              }
            />
          </>
        )}
        <label className="server-widget-order">
          <span>Volgorde op dashboard</span>
          <input
            name="serverWidgetOrder"
            type="number"
            min="0"
            max="10000"
            defaultValue={data.preferences.serverWidgetOrder}
            onBlur={(event) => {
              const value = Number(event.target.value);
              if (value !== data.preferences.serverWidgetOrder)
                void perform(
                  () => api.updatePreferences({ serverWidgetOrder: value }),
                  "Volgorde van Unraid-paneel bijgewerkt",
                );
            }}
          />
        </label>
      </article>
      <WidgetStudio data={data} perform={perform} />
      <WidgetPresetManager presets={data.layoutPresets} perform={perform} />
    </>
  );
}

function WidgetStudio({
  data,
  perform,
}: {
  data: DashboardPayload;
  perform: Performer;
}) {
  const [filter, setFilter] = useState<
    "recommended" | "all" | "active" | "issues"
  >("all");
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(24);
  const activeCount = data.apps.filter((app) => app.widgetEnabled).length;
  const appsById = useMemo(
    () => new Map(data.apps.map((app) => [app.id, app])),
    [data.apps],
  );
  const widgetIntegrationsByName = useMemo(
    () =>
      new Map(
        data.integrations
          .filter((integration) => integration.id.startsWith("widget-"))
          .map((integration) => [
            integration.id.slice("widget-".length),
            integration,
          ]),
      ),
    [data.integrations],
  );
  const capabilities = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return data.widgetCapabilities.filter((capability) => {
      const app = appsById.get(capability.appId);
      if (!app) return false;
      const matchesFilter =
        filter === "all" ||
        (filter === "active"
          ? app.widgetEnabled
          : filter === "issues"
            ? widgetIntegrationsByName.get(app.technicalName)?.state !==
              "connected"
            : capability.recommended || app.widgetEnabled);
      const matchesQuery =
        !needle ||
        `${capability.label} ${capability.description} ${capability.features.join(" ")}`
          .toLowerCase()
          .includes(needle);
      return matchesFilter && matchesQuery;
    });
  }, [
    appsById,
    data.widgetCapabilities,
    filter,
    query,
    widgetIntegrationsByName,
  ]);
  const shownCapabilities = capabilities.slice(0, visibleCount);

  return (
    <section className="widget-studio" aria-labelledby="widget-studio-heading">
      <header className="widget-studio-heading">
        <span className="studio-mark">
          <Sparkles size={18} />
        </span>
        <span>
          <strong id="widget-studio-heading">Paneelstudio</strong>
          <small>
            Activeer ieder gewenst serverpaneel en stel daarna grootte en
            informatielagen in. Dockertelemetrie werkt direct; uitgebreide
            providers worden automatisch benut zodra ze verbonden zijn.
          </small>
        </span>
        <span className="studio-capacity">
          {data.widgetCapabilities.length} beschikbaar · {activeCount} actief
        </span>
        <button
          type="button"
          className="secondary-button widget-audit-button"
          onClick={() =>
            void perform(async () => {
              await api.enableAllWidgets();
              return api.sync();
            }, `${data.widgetCapabilities.length} serverpanelen geactiveerd`)
          }
        >
          <PanelsTopLeft size={14} /> Alles activeren
        </button>
        <button
          type="button"
          className="secondary-button widget-audit-button"
          onClick={() =>
            void perform(
              () => api.auditWidgets(),
              `${data.widgetCapabilities.length} widgetkoppelingen getest`,
            )
          }
        >
          <RefreshCw size={14} /> Alle koppelingen testen
        </button>
      </header>
      <div className="widget-data-contract">
        <strong>Alleen-lezen, volledig aanpasbaar</strong>
        <span>
          DockDeck gebruikt automatisch beschikbare servicegegevens en vult die
          veilig aan met Dockertelemetrie. Na activatie verschijnen alle
          inhoudsopties rechtstreeks onder het gekozen paneel.
        </span>
      </div>
      <ol className="studio-steps" aria-label="Paneelstudio stappen">
        <li>
          <span>1</span>
          <strong>Kies een service</strong>
          <small>Zoek of filter in de catalogus.</small>
        </li>
        <li>
          <span>2</span>
          <strong>Voeg het paneel toe</strong>
          <small>Maximaal acht tegelijk.</small>
        </li>
        <li>
          <span>3</span>
          <strong>Stem de inhoud af</strong>
          <small>Kies grootte, metingen en grafiek.</small>
        </li>
      </ol>
      <div className="widget-studio-toolbar">
        <label>
          <Search size={14} />
          <span className="sr-only">Paneelmogelijkheden zoeken</span>
          <input
            name="widgetSearch"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setVisibleCount(24);
            }}
            placeholder="Zoek een paneel of meting"
            aria-label="Paneelmogelijkheden zoeken"
          />
        </label>
        <div
          className="studio-filters"
          role="group"
          aria-label="Paneelcatalogus filteren"
        >
          {(["all", "recommended", "active", "issues"] as const).map(
            (option) => (
              <button
                key={option}
                className={filter === option ? "active" : ""}
                aria-pressed={filter === option}
                onClick={() => {
                  setFilter(option);
                  setVisibleCount(24);
                }}
              >
                {option === "all"
                  ? "Alles"
                  : option === "recommended"
                    ? "Aanbevolen"
                    : option === "active"
                      ? "Actief"
                      : "Aandacht nodig"}
              </button>
            ),
          )}
        </div>
      </div>
      <div className="widget-catalog">
        {shownCapabilities.map((capability, index) => {
          const app = appsById.get(capability.appId);
          if (!app) return null;
          const integration = widgetIntegrationsByName.get(app.technicalName);
          return (
            <article
              className={
                app.widgetEnabled ? "widget-option active" : "widget-option"
              }
              key={capability.appId}
            >
              <header>
                <ServiceIcon
                  name={app.displayName}
                  icon={app.icon}
                  index={index}
                  className="widget-option-icon"
                />
                <span>
                  <strong>{capability.label}</strong>
                  <small>{app.displayName}</small>
                </span>
                <span
                  className={`capability-source ${capability.source}`}
                  title={
                    capability.source === "provider"
                      ? "Ondersteunt uitgebreide providerdata"
                      : capability.source === "custom-get"
                        ? "Ondersteunt een instelbaar GET-endpoint"
                        : "Gebruikt gerichte Docker-telemetrie"
                  }
                >
                  {capability.source === "provider"
                    ? "Rich API"
                    : capability.source === "custom-get"
                      ? "GET + Docker"
                      : "Docker+"}
                </span>
              </header>
              <p>{capability.description}</p>
              <div className="capability-features">
                {capability.features.map((feature) => (
                  <span key={feature}>{feature}</span>
                ))}
              </div>
              <footer>
                <span
                  className={`widget-connection ${
                    capability.source === "tailored-docker"
                      ? app.status === "online"
                        ? "connected"
                        : "degraded"
                      : (integration?.state ?? "untested")
                  }`}
                  title={
                    capability.source === "tailored-docker"
                      ? "Read-only gekoppeld via de Docker/AppOps-inventaris"
                      : (integration?.message ??
                        "Deze providerkoppeling is nog niet getest in deze sessie")
                  }
                >
                  {capability.source === "tailored-docker"
                    ? app.status === "online"
                      ? "Docker gekoppeld"
                      : "Container offline"
                    : integration?.state === "connected"
                      ? "Verbonden"
                      : integration?.state === "degraded"
                        ? "Niet bereikbaar"
                        : integration?.state === "disabled"
                          ? "Configuratie nodig"
                          : "Niet getest"}
                </span>
                <span
                  className={`credential-mode ${capability.credentialMode}`}
                >
                  {capability.credentialMode === "none" ? (
                    <>
                      <Sparkles size={11} /> Directe data
                    </>
                  ) : capability.credentialMode === "optional" ? (
                    <>
                      <KeyRound size={11} /> Optioneel data-endpoint
                    </>
                  ) : (
                    <>
                      <KeyRound size={11} /> API-inloggegeven
                    </>
                  )}
                </span>
                <button
                  className={
                    app.widgetEnabled
                      ? "secondary-button active"
                      : "secondary-button"
                  }
                  aria-pressed={app.widgetEnabled}
                  onClick={() =>
                    perform(
                      async () => {
                        await api.updateApp(app.id, {
                          widgetEnabled: !app.widgetEnabled,
                        });
                        await api.sync();
                      },
                      app.widgetEnabled
                        ? `${capability.label}-paneel verwijderd`
                        : `${capability.label}-paneel ingeschakeld`,
                    )
                  }
                >
                  <PanelsTopLeft size={13} />
                  {app.widgetEnabled ? "Actief" : "Paneel toevoegen"}
                </button>
              </footer>
              {app.widgetEnabled && (
                <>
                  <WidgetConfigurator
                    label={app.displayName}
                    size={app.widgetSize}
                    sections={appWidgetSections(app)}
                    onSizeChange={(widgetSize) =>
                      void perform(
                        () => api.updateApp(app.id, { widgetSize }),
                        `${app.displayName}-paneel ingesteld op ${widgetSize}`,
                      )
                    }
                    onSectionChange={(id, enabled) => {
                      const patch =
                        id === "summary"
                          ? { widgetShowSummary: enabled }
                          : id === "metrics"
                            ? { widgetShowMetrics: enabled }
                            : id === "infrastructure"
                              ? { widgetShowInfrastructure: enabled }
                              : { widgetShowProgress: enabled };
                      void perform(
                        () => api.updateApp(app.id, patch),
                        `Inhoud van ${app.displayName}-paneel bijgewerkt`,
                      );
                    }}
                  />
                  <WidgetAdvancedConfigurator
                    app={app}
                    availableMetrics={[
                      ...capability.metrics,
                      ...(data.widgetMetrics[
                        app.technicalName
                      ]?.provider?.stats.flatMap((stat) =>
                        capability.metrics.some(
                          (metric) => metric.label === stat.label,
                        )
                          ? []
                          : [
                              {
                                label: stat.label,
                                description: `Live ${stat.label.toLowerCase()} uit de gekoppelde app-API`,
                                group: "activity" as const,
                                defaultVisible: true,
                                defaultStyle: "value" as const,
                                chartable: stat.numericValue !== undefined,
                                unit: "count" as const,
                              },
                            ],
                      ) ?? []),
                    ]}
                    onChange={(patch, message) =>
                      void perform(() => api.updateApp(app.id, patch), message)
                    }
                  />
                  {integration &&
                    (integration.credentialFields?.length ?? 0) > 0 && (
                      <div className="widget-inline-connection">
                        <strong>App-datakoppeling</strong>
                        <small>
                          Koppel de gedocumenteerde API of een alleen-lezen
                          JSON-endpoint voor metingen. Secrets blijven op de
                          server.
                        </small>
                        <IntegrationCredentials
                          integration={integration}
                          perform={perform}
                        />
                      </div>
                    )}
                </>
              )}
            </article>
          );
        })}
      </div>
      {shownCapabilities.length < capabilities.length && (
        <button
          className="secondary-button catalog-more"
          type="button"
          onClick={() => setVisibleCount((value) => value + 24)}
        >
          Meer panelen tonen ({capabilities.length - shownCapabilities.length})
        </button>
      )}
      {capabilities.length === 0 && (
        <div className="soft-empty compact-empty">
          <Search size={20} />
          <strong>Geen passend paneel</strong>
          <span>Probeer een andere service of mogelijkheid.</span>
        </div>
      )}
    </section>
  );
}
