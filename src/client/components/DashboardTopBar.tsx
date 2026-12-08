import { RefreshCw, Settings } from "lucide-react";
import type {
  Category,
  DockApp,
  Favorite,
  ServerWidgetMetric,
} from "../../shared/contracts";
import type { LaunchKey } from "../launch-history";
import { Brand } from "./Brand";
import { SearchOverlay } from "./SearchOverlay";
import { WeatherBadge } from "./WeatherBadge";

interface DashboardTopBarProps {
  apps: DockApp[];
  favorites: Favorite[];
  categories: Category[];
  server: ServerWidgetMetric | null;
  externalAccess: boolean;
  weatherEnabled: boolean;
  weatherLocation: string;
  syncing: boolean;
  onSync: () => void;
  onSettings: () => void;
  onLaunch?: (key: LaunchKey) => void;
}

export function DashboardTopBar({
  apps,
  favorites,
  categories,
  server,
  externalAccess,
  weatherEnabled,
  weatherLocation,
  syncing,
  onSync,
  onSettings,
  onLaunch,
}: DashboardTopBarProps) {
  const scrollTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  return (
    <header className="dashboard-topbar">
      <div className="dashboard-topbar-inner">
        <button
          className="brand-button"
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Naar boven"
        >
          <Brand compact />
        </button>
        <div className="topbar-search">
          <SearchOverlay
            apps={apps}
            favorites={favorites}
            categories={categories}
            server={server}
            externalAccess={externalAccess}
            onLaunch={onLaunch}
          />
        </div>
        <nav aria-label="Dashboardnavigatie">
          <button
            type="button"
            className="active"
            onClick={() => scrollTo("dashboard-home")}
          >
            Dashboard
          </button>
          <button type="button" onClick={onSettings}>
            Instellingen
          </button>
        </nav>
        <div className="topbar-actions">
          <WeatherBadge enabled={weatherEnabled} location={weatherLocation} />
          <button
            className="icon-button sync-status-button"
            type="button"
            onClick={onSync}
            disabled={syncing}
            title="Statussen vernieuwen"
            aria-label="Statussen vernieuwen"
          >
            <RefreshCw size={19} className={syncing ? "spin" : ""} />
            <span className="sync-online-dot" />
          </button>
          <button
            className="icon-button"
            type="button"
            onClick={onSettings}
            title="Instellingen"
            aria-label="Instellingen openen"
          >
            <Settings size={21} />
          </button>
        </div>
      </div>
    </header>
  );
}
