import { Globe2, ServerCog } from "lucide-react";
import type { DashboardPayload } from "../../../shared/contracts";
import { api } from "../../api";
import type { Performer } from "./SettingsShared";
import { SectionHeader } from "./SettingsShared";
import { IntegrationCredentials } from "./IntegrationCredentials";

export function IntegrationsSettings({
  data,
  perform,
}: {
  data: DashboardPayload;
  perform: Performer;
}) {
  const activeWidgetNames = new Set(
    data.apps
      .filter((app) => app.widgetEnabled)
      .map((app) => app.technicalName),
  );
  const relevantIntegrations = data.integrations.filter(
    (integration) =>
      !integration.id.startsWith("widget-") ||
      activeWidgetNames.has(integration.id.slice("widget-".length)),
  );

  return (
    <>
      <SectionHeader
        eyebrow="ALLEEN-LEZEN KOPPELINGEN"
        title="Integraties"
        copy="DockDeck leest alleen metadata. Inloggegevens blijven op de server en Docker-beheeracties bestaan niet."
      />
      <div className="security-callout">
        <ServerCog size={20} />
        <span>
          <strong>Ontworpen als alleen-lezen</strong>
          <small>
            De DockDeck-container krijgt nooit rechtstreeks toegang tot de
            Docker-socket. De bestaande AppOps-inventaris wordt via
            GET-verzoeken gelezen; een geïsoleerde, beperkte proxy blijft alleen
            beschikbaar als terugvaloptie.
          </small>
        </span>
      </div>
      <div className="integration-section-heading">
        <strong>Actieve koppelingen</strong>
        <small>
          App-specifieke koppelingen verschijnen zodra je hun paneel activeert
          in Algemeen → Dashboardpanelen.
        </small>
      </div>
      <div className="integration-list integration-settings-list">
        {relevantIntegrations.map((integration) => (
          <article key={integration.id}>
            <span className={`integration-mark ${integration.state}`}>
              <Globe2 size={19} />
            </span>
            <span>
              <strong>{integration.label}</strong>
              <small>{integration.message}</small>
              {integration.requiredEnvironment &&
                integration.state !== "connected" && (
                  <span className="environment-keys">
                    {integration.requiredEnvironment.map((key) => (
                      <code key={key}>{key}</code>
                    ))}
                  </span>
                )}
              <IntegrationCredentials
                integration={integration}
                perform={perform}
              />
            </span>
            <span className={`state-badge ${integration.state}`}>
              {integration.state === "connected"
                ? "verbonden"
                : integration.state === "degraded"
                  ? "beperkt"
                  : "uitgeschakeld"}
            </span>
          </article>
        ))}
      </div>
      <div className="external-toggle">
        <span>
          <strong>Externe URL's verkiezen</strong>
          <small>
            Gebruik gekoppelde Nginx Proxy Manager-hosts wanneer die beschikbaar
            zijn. Lokale URL's blijven de terugvaloptie.
          </small>
        </span>
        <button
          className={`switch ${data.preferences.externalAccess ? "on" : ""}`}
          role="switch"
          aria-checked={data.preferences.externalAccess}
          onClick={() =>
            perform(
              () =>
                api.updatePreferences({
                  externalAccess: !data.preferences.externalAccess,
                }),
              data.preferences.externalAccess
                ? "Externe URL's uitgeschakeld"
                : "Externe URL's ingeschakeld",
            )
          }
        >
          <span />
        </button>
      </div>
    </>
  );
}
