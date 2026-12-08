import {
  ChevronRight,
  LayoutGrid,
  RefreshCw,
  Sparkles,
  Star,
} from "lucide-react";

interface DashboardHeroProps {
  showHero: boolean;
  visibleApps: number;
  favorites: number;
  newApps: number;
  syncing: boolean;
  onSync: () => void;
  onSettings: () => void;
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Goedemorgen";
  if (hour < 18) return "Goedemiddag";
  return "Goedenavond";
}

export function DashboardHero({
  showHero,
  visibleApps,
  favorites,
  newApps,
  syncing,
  onSync,
  onSettings,
}: DashboardHeroProps) {
  const discoveryAction = newApps > 0 && (
    <button className="discovery-banner" type="button" onClick={onSettings}>
      <Sparkles size={21} />
      <strong>
        {newApps} {newApps === 1 ? "nieuwe app" : "nieuwe apps"} ontdekt
      </strong>
      <ChevronRight size={18} />
    </button>
  );
  if (!showHero)
    return (
      <header className="dashboard-toolbar">
        <div>
          <h1>Dashboard</h1>
        </div>
        {discoveryAction}
        <button
          className="icon-button sync-button"
          onClick={onSync}
          disabled={syncing}
          title="Statussen vernieuwen"
          aria-label="Statussen vernieuwen"
        >
          <RefreshCw size={18} className={syncing ? "spin" : ""} />
        </button>
      </header>
    );

  return (
    <header className="dashboard-hero">
      <div className="hero-copy">
        <h1>{getGreeting()}</h1>
        <ul className="hero-inventory">
          <li>
            <LayoutGrid size={15} aria-hidden="true" />
            {visibleApps} {visibleApps === 1 ? "app" : "apps"}
          </li>
          <li>
            <Star size={15} aria-hidden="true" />
            {favorites} {favorites === 1 ? "favoriet" : "favorieten"}
          </li>
        </ul>
      </div>
      {discoveryAction}
    </header>
  );
}
