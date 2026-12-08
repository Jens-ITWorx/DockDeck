import { ChevronRight, RefreshCw, Sparkles } from "lucide-react";

interface DashboardHeroProps {
  showHero: boolean;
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
  newApps,
  syncing,
  onSync,
  onSettings,
}: DashboardHeroProps) {
  if (!showHero)
    return (
      <header className="dashboard-toolbar">
        <div>
          <p className="eyebrow">JOUW DOCK</p>
          <h1>Dashboard</h1>
        </div>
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
        <p className="hero-intro">
          Welkom terug bij je digitale hoofdkwartier.
        </p>
      </div>
      {newApps > 0 && (
        <button className="discovery-banner" type="button" onClick={onSettings}>
          <Sparkles size={21} />
          <strong>
            {newApps} {newApps === 1 ? "nieuwe app" : "nieuwe apps"} ontdekt
          </strong>
          <ChevronRight size={18} />
        </button>
      )}
    </header>
  );
}
