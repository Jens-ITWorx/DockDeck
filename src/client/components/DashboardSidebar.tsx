import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Folder,
  PanelsTopLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { DashboardPayload } from "../../shared/contracts";
import { makeLaunchKey, type LaunchKey } from "../launch-history";
import {
  favoriteIconUrl,
  groupFavoritesIntoFolders,
} from "../../shared/domain";
import { ServiceIcon } from "./ServiceIcon";

interface DashboardSidebarProps {
  data: DashboardPayload;
  syncing: boolean;
  onSync: () => void;
  onSettings: (section: "general" | "favorites") => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onLaunch?: (key: LaunchKey) => void;
}

export function DashboardSidebar({
  data,
  syncing,
  onSync,
  onSettings,
  collapsed,
  onToggleCollapsed,
  onLaunch,
}: DashboardSidebarProps) {
  const [now, setNow] = useState(() => new Date());
  const [openFolders, setOpenFolders] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const favoriteFolders = useMemo(
    () => groupFavoritesIntoFolders(data.favorites, data.categories),
    [data.categories, data.favorites],
  );
  const visibleApps = data.apps.filter((app) => app.visible);
  const onlineApps = visibleApps.filter((app) => app.status === "online");
  const onlinePercent = visibleApps.length
    ? Math.round((onlineApps.length / visibleApps.length) * 100)
    : 0;
  const widgetCount =
    data.apps.filter((app) => app.widgetEnabled).length +
    Number(data.preferences.showServerWidget);

  return (
    <aside
      className={`dashboard-rail ${collapsed ? "is-collapsed" : ""}`}
      aria-label="Favorieten en deckstatus"
    >
      <section className="rail-intro">
        <div className="rail-intro-copy">
          <span>
            {now.toLocaleDateString("nl-BE", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </span>
          <strong>
            {now.toLocaleTimeString("nl-BE", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </strong>
        </div>
        <button
          className="rail-collapse-button"
          type="button"
          onClick={onToggleCollapsed}
          aria-label={
            collapsed ? "Linkerzijbalk uitklappen" : "Linkerzijbalk inklappen"
          }
          title={
            collapsed ? "Linkerzijbalk uitklappen" : "Linkerzijbalk inklappen"
          }
          aria-expanded={!collapsed}
        >
          {collapsed ? (
            <PanelLeftOpen size={18} />
          ) : (
            <PanelLeftClose size={18} />
          )}
        </button>
      </section>

      <section className="rail-favorites" id="favorite-sidebar">
        <header>
          <span>
            <Star size={15} /> Favorieten
          </span>
          <button
            type="button"
            onClick={() => onSettings("favorites")}
            aria-label="Favorieten en mappen beheren"
            title="Favorieten en mappen beheren"
          >
            <Plus size={16} />
          </button>
        </header>
        {favoriteFolders.length > 0 ? (
          <nav aria-label="Favorietenmappen">
            {favoriteFolders.map((folder, folderIndex) => {
              const isOpen = openFolders.has(folder.id);
              return (
                <section className="rail-favorite-folder" key={folder.id}>
                  <button
                    type="button"
                    className="rail-folder-toggle"
                    aria-expanded={isOpen}
                    aria-controls={`favorite-folder-${folder.id}`}
                    onClick={() =>
                      setOpenFolders((current) => {
                        const next = new Set(current);
                        if (next.has(folder.id)) next.delete(folder.id);
                        else next.add(folder.id);
                        return next;
                      })
                    }
                  >
                    <Folder size={16} aria-hidden="true" />
                    <span>{folder.name}</span>
                    <small>{folder.favorites.length}</small>
                    <ChevronDown size={15} aria-hidden="true" />
                  </button>
                  {isOpen && (
                    <div
                      className="rail-folder-links"
                      id={`favorite-folder-${folder.id}`}
                    >
                      {folder.favorites.map((favorite, favoriteIndex) => (
                        <a
                          key={favorite.id}
                          href={favorite.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() =>
                            onLaunch?.(makeLaunchKey("favorite", favorite.id))
                          }
                        >
                          <ServiceIcon
                            name={favorite.name}
                            icon={favorite.icon}
                            fallbackIcon={favoriteIconUrl(favorite)}
                            hint={favorite.url}
                            index={folderIndex + favoriteIndex}
                            className="rail-app-icon"
                          />
                          <span>
                            <strong>{favorite.name}</strong>
                            <small>{new URL(favorite.url).hostname}</small>
                          </span>
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </a>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </nav>
        ) : (
          <button
            className="rail-empty-action"
            type="button"
            onClick={() => onSettings("favorites")}
          >
            <Star size={18} />
            <span>
              <strong>Maak je eerste favoriet of map</strong>
              <small>
                Groepeer je snelle links rechtstreeks in de favorietenbalk
              </small>
            </span>
          </button>
        )}
      </section>

      <section className="rail-deck-health" aria-label="Deckstatus">
        <header>
          <span>
            <Sparkles size={14} /> Deckstatus
          </span>
          <strong>{onlinePercent}%</strong>
        </header>
        <div className="rail-health-bar" aria-hidden="true">
          <span style={{ width: `${onlinePercent}%` }} />
        </div>
        <p>
          <CheckCircle2 size={13} /> {onlineApps.length} van{" "}
          {visibleApps.length} zichtbare apps online
        </p>
        <button type="button" onClick={onSync} disabled={syncing}>
          <RefreshCw size={13} className={syncing ? "spin" : ""} />
          {syncing ? "Status ophalen" : "Nu vernieuwen"}
        </button>
      </section>

      <button
        className="rail-widget-link"
        type="button"
        onClick={() => onSettings("general")}
      >
        <span className="rail-widget-icon">
          <PanelsTopLeft size={19} />
        </span>
        <span>
          <strong>Widgets</strong>
          <small>
            {widgetCount > 0
              ? `${widgetCount} livepane${widgetCount === 1 ? "el" : "len"}`
              : "Kies je livepanelen"}
          </small>
        </span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </aside>
  );
}
