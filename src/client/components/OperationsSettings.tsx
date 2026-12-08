import {
  Activity,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  WifiOff,
} from "lucide-react";
import { useState } from "react";
import type {
  DashboardPayload,
  SystemDiagnostics,
} from "../../shared/contracts";
import { api } from "../api";

interface OperationsSettingsProps {
  data: DashboardPayload;
}

export function OperationsSettings({ data }: OperationsSettingsProps) {
  const [diagnostics, setDiagnostics] = useState<SystemDiagnostics | null>(
    null,
  );
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setChecking(true);
    try {
      setDiagnostics(await api.diagnostics());
      setError(null);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Diagnostiek mislukt",
      );
    } finally {
      setChecking(false);
    }
  };
  return (
    <>
      <header className="settings-heading">
        <p className="eyebrow">STATUS EN TOEGANG</p>
        <h2>Systeemstatus</h2>
        <p>
          Voer een statuscontrole zonder secrets uit en controleer de
          deploymentgrens voordat DockDeck buiten je vertrouwde LAN bereikbaar
          wordt.
        </p>
      </header>
      <div className="operations-overview">
        <article>
          <Activity size={19} />
          <span>
            <strong>
              {data.apps.filter((app) => app.widgetEnabled).length}
            </strong>
            <small>actieve app-panelen</small>
          </span>
        </article>
        <article>
          <CheckCircle2 size={19} />
          <span>
            <strong>
              {
                data.integrations.filter((item) => item.state === "connected")
                  .length
              }
            </strong>
            <small>verbonden integraties</small>
          </span>
        </article>
        <article>
          <WifiOff size={19} />
          <span>
            <strong>
              {
                data.integrations.filter((item) => item.state === "degraded")
                  .length
              }
            </strong>
            <small>beperkte integraties</small>
          </span>
        </article>
      </div>
      <button
        className="primary-button diagnostics-run"
        onClick={() => void run()}
        disabled={checking}
      >
        <RefreshCw size={15} className={checking ? "spin" : ""} />
        {checking ? "Controleren" : "Diagnostiek uitvoeren"}
      </button>
      {error && <p className="diagnostics-error">{error}</p>}
      {diagnostics && (
        <section
          className={`diagnostics-result ${diagnostics.status}`}
          aria-live="polite"
        >
          <header>
            <ShieldCheck size={20} />
            <span>
              <strong>
                {diagnostics.status === "healthy" ? "gezond" : "beperkt"}
              </strong>
              <small>
                {new Date(diagnostics.generatedAt).toLocaleString()}
              </small>
            </span>
          </header>
          <dl>
            <div>
              <dt>Database</dt>
              <dd>{diagnostics.database}</dd>
            </div>
            <div>
              <dt>Unraid-runtime</dt>
              <dd>{diagnostics.unraidNative}</dd>
            </div>
            <div>
              <dt>Verouderde panelen</dt>
              <dd>{diagnostics.staleWidgets}</dd>
            </div>
            <div>
              <dt>Onbeschikbare panelen</dt>
              <dd>{diagnostics.unavailableWidgets}</dd>
            </div>
            <div>
              <dt>Offline-appshell</dt>
              <dd>{diagnostics.pwa}</dd>
            </div>
            <div>
              <dt>Versie</dt>
              <dd>{diagnostics.version}</dd>
            </div>
          </dl>
        </section>
      )}
      <div className="security-callout operations-security">
        <ShieldCheck size={20} />
        <span>
          <strong>Externe toegang vereist authenticatie</strong>
          <small>
            Behoud de standaard lokale binding of plaats DockDeck achter HTTPS
            en een reverse proxy met authenticatie, zoals Authentik. DockDeck
            heeft zelf geen accounts en stelt publieke toegang nooit automatisch
            in.
          </small>
        </span>
      </div>
    </>
  );
}
