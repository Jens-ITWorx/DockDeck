import {
  Check,
  ChevronRight,
  Code2,
  Link,
  Move,
  PanelsTopLeft,
  Plug,
  Settings2,
  Star,
} from "lucide-react";
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { DashboardPayload } from "../../shared/contracts";
import {
  effectiveAppUrl,
  sortByPosition,
  friendlyAppName,
} from "../../shared/domain";
import { AppTile, EmptyIcon, FavoriteTile } from "./AppTile";
import { CategoryIcon } from "./CategoryIcon";
import { RefreshFailure } from "./RefreshFailure";
import { DashboardShortcuts } from "./DashboardShortcuts";
import { DashboardHero } from "./DashboardHero";
import {
  DashboardLaunchHistory,
  type LaunchHistoryItem,
} from "./DashboardLaunchHistory";
import { ServiceWidgets } from "./ServiceWidgets";
import { DashboardTopBar } from "./DashboardTopBar";
import { SearchOverlay } from "./SearchOverlay";
import { DashboardSidebar } from "./DashboardSidebar";
import { SortableList } from "./SortableList";
import { useStoredBoolean } from "../useStoredBoolean";
import type { SortableEntity } from "../persist-sort-order";
import { reorderWithinSlots } from "../sortable-order";
import {
  makeLaunchKey,
  selectLaunchHistory,
  type LaunchKey,
} from "../launch-history";
import { useLaunchHistory } from "../useLaunchHistory";
import "../styles/dashboard-first-use.css";

interface Props {
  data: DashboardPayload;
  syncing: boolean;
  refreshError?: string | null;
  onSync: () => Promise<void>;
  onReorder: (
    entity: SortableEntity,
    items: readonly { id: string }[],
  ) => Promise<boolean | void>;
  onSettings: (
    section?: "general" | "apps" | "favorites" | "integrations",
    appsFilter?: "all" | "new",
  ) => void;
}

const featureCategory = (name: string) =>
  /smart|home|domotica|netwerk|network|security|beveilig/i.test(name);

const compactService = (technicalName: string) =>
  /homeassistant|authentik|vaultwarden|nginxproxymanager/i.test(
    technicalName.replace(/[^a-z0-9]/gi, ""),
  );

// Mixing large feature cards and compact cards in one row gives uneven widths,
// so a group uses feature cards only when every app in it qualifies.
const featureGroup = (
  categoryName: string,
  apps: ReadonlyArray<{ technicalName: string }>,
) =>
  featureCategory(categoryName) &&
  apps.length > 0 &&
  apps.every((app) => !compactService(app.technicalName));

export function Dashboard({
  data,
  syncing,
  refreshError,
  onSync,
  onReorder,
  onSettings,
}: Props) {
  const [selectedCategory, setActiveCategory] = useState<string>("all");
  const [editingLayout, setEditingLayout] = useState(false);
  const [leftRailCollapsed, setLeftRailCollapsed] = useStoredBoolean(
    "dockdeck.ui.v1.dashboard.leftRailCollapsed",
    () => false,
  );
  const [widgetPanelOpen, setWidgetPanelOpen] = useStoredBoolean(
    "dockdeck.ui.v1.dashboard.widgetPanelOpen",
    () => window.matchMedia("(min-width: 2200px)").matches,
  );
  const [personalProjectsOnly, setPersonalProjectsOnly] = useStoredBoolean(
    "dockdeck.ui.v1.dashboard.personalProjectsOnly",
    () => false,
  );
  const {
    entries: launchEntries,
    record: recordLaunchHistory,
    clear: clearLaunchHistory,
    retainAvailable,
  } = useLaunchHistory();
  const recordLaunch = useCallback(
    (key: LaunchKey) => {
      // Let the anchor's native target=_blank action run before rerendering its
      // parent. This keeps tracked launches behaving like ordinary links.
      window.setTimeout(() => recordLaunchHistory(key), 0);
    },
    [recordLaunchHistory],
  );
  const focusedApps = useMemo(
    () =>
      personalProjectsOnly
        ? data.apps.filter((app) => app.personalProject)
        : data.apps,
    [data.apps, personalProjectsOnly],
  );
  const focusedData = personalProjectsOnly
    ? { ...data, apps: focusedApps }
    : data;
  const visibleApps = useMemo(
    () => sortByPosition(focusedApps.filter((app) => app.visible)),
    [focusedApps],
  );
  const categories = sortByPosition(data.categories);
  const grouped = categories
    .map((category) => ({
      category,
      apps: visibleApps.filter((app) => app.categoryId === category.id),
    }))
    .filter((group) => group.apps.length);
  const ungroupedApps = visibleApps.filter((app) => !app.categoryId);
  const allGroups = [
    ...grouped,
    ...(ungroupedApps.length
      ? [
          {
            category: {
              id: "uncategorized",
              name: "Overig",
              icon: "Box",
              sortOrder: 9999,
            },
            apps: ungroupedApps,
          },
        ]
      : []),
  ];
  const activeCategory = allGroups.some(
    ({ category }) => category.id === selectedCategory,
  )
    ? selectedCategory
    : "all";
  const chooseCategory = (id: string) => {
    setActiveCategory(id);
    const start = document.getElementById("category-navigation");
    if (start && start.getBoundingClientRect().top < 72) {
      start.scrollIntoView({ block: "start" });
    }
  };
  const shownGroups =
    activeCategory === "all"
      ? allGroups
      : allGroups.filter((group) => group.category.id === activeCategory);
  const degraded = data.integrations.filter(
    (integration) => integration.state === "degraded",
  );
  const onlineApps = visibleApps.filter(
    (app) => app.status === "online",
  ).length;
  const newApps = data.apps.filter((app) => app.isNew).length;
  const personalProjectCount = data.apps.filter(
    (app) => app.visible && app.personalProject,
  ).length;
  const hasVisibleApps = data.apps.some((app) => app.visible);
  const firstUse = data.apps.length === 0 && data.favorites.length === 0;
  const emptyProjectFilter = personalProjectsOnly && hasVisibleApps;
  const widgetCount =
    focusedApps.filter((app) => app.widgetEnabled).length +
    Number(data.preferences.showServerWidget);
  const sortedFavorites = sortByPosition(data.favorites);
  const visibleFavorites =
    activeCategory === "all"
      ? sortedFavorites
      : sortedFavorites.filter(
          (favorite) => favorite.categoryId === activeCategory,
        );
  const availableLaunchKeys = useMemo(
    () =>
      new Set<string>([
        ...data.apps
          .filter(
            (app) =>
              app.visible &&
              effectiveAppUrl(app, data.preferences.externalAccess) !== null,
          )
          .map((app) => makeLaunchKey("app", app.id)),
        ...data.favorites.map((favorite) =>
          makeLaunchKey("favorite", favorite.id),
        ),
      ]),
    [data.apps, data.favorites, data.preferences.externalAccess],
  );
  useEffect(() => {
    retainAvailable(availableLaunchKeys);
  }, [availableLaunchKeys, retainAvailable]);

  const historyItems = useMemo(() => {
    const launchables = new Map<
      LaunchKey,
      Omit<LaunchHistoryItem, "count" | "lastOpenedAt">
    >();
    for (const app of visibleApps) {
      const href = effectiveAppUrl(app, data.preferences.externalAccess);
      if (!href) continue;
      const key = makeLaunchKey("app", app.id);
      launchables.set(key, {
        key,
        name: friendlyAppName(app.displayName, app.technicalName),
        href,
        icon: app.icon,
        hint: `${app.technicalName} ${app.image ?? ""}`,
      });
    }
    for (const favorite of data.favorites) {
      const key = makeLaunchKey("favorite", favorite.id);
      launchables.set(key, {
        key,
        name: favorite.name,
        href: favorite.url,
        icon: favorite.icon,
        hint: favorite.url,
      });
    }

    const currentKeys = new Set(launchables.keys());
    const select = (mode: "recent" | "most-used") =>
      selectLaunchHistory(launchEntries, currentKeys, mode).flatMap((entry) => {
        const launchable = launchables.get(entry.key);
        return launchable ? [{ ...entry, ...launchable }] : [];
      });

    return { recent: select("recent"), mostUsed: select("most-used") };
  }, [
    data.favorites,
    data.preferences.externalAccess,
    launchEntries,
    visibleApps,
  ]);

  return (
    <main
      className={`dashboard ${data.wallpaper ? "has-wallpaper" : ""}`}
      id="main-content"
      style={
        data.wallpaper
          ? ({
              "--dashboard-wallpaper-fit": data.preferences.wallpaperFit,
              "--dashboard-wallpaper-position-x": `${data.preferences.wallpaperPositionX}%`,
              "--dashboard-wallpaper-position-y": `${data.preferences.wallpaperPositionY}%`,
              "--dashboard-wallpaper-zoom": String(
                data.preferences.wallpaperZoom / 100,
              ),
            } as CSSProperties)
          : undefined
      }
    >
      <DashboardTopBar
        apps={focusedApps}
        favorites={data.favorites}
        categories={data.categories}
        server={data.serverWidget}
        externalAccess={data.preferences.externalAccess}
        weatherEnabled={data.preferences.weatherEnabled}
        weatherLocation={data.preferences.weatherLocation}
        syncing={syncing}
        onSync={() => void onSync()}
        onSettings={() => onSettings("apps")}
        onLaunch={recordLaunch}
      />
      {data.wallpaper && (
        <div className="dashboard-wallpaper-stage" aria-hidden="true">
          <img
            className="dashboard-wallpaper-ambient"
            src={data.wallpaper.url}
            alt=""
          />
          <img
            className="dashboard-wallpaper-image"
            src={data.wallpaper.url}
            alt=""
          />
        </div>
      )}
      <div
        className={`dashboard-workspace ${leftRailCollapsed ? "rail-collapsed" : ""}`}
      >
        <DashboardSidebar
          data={focusedData}
          syncing={syncing}
          onSync={() => void onSync()}
          onSettings={onSettings}
          collapsed={leftRailCollapsed}
          onToggleCollapsed={() => setLeftRailCollapsed(!leftRailCollapsed)}
          onLaunch={recordLaunch}
        />
        <div className="dashboard-canvas" id="dashboard-home">
          <DashboardHero
            showHero={data.preferences.showHero}
            newApps={newApps}
            visibleApps={visibleApps.length}
            favorites={data.favorites.length}
            syncing={syncing}
            onSync={() => void onSync()}
            onSettings={() => onSettings("apps", "new")}
          />
          {firstUse && (
            <section
              className="dashboard-first-use"
              id="dashboard-setup"
              aria-labelledby="first-use-heading"
            >
              <span className="first-use-icon" aria-hidden="true">
                <Link size={22} />
              </span>
              <div>
                <h2 id="first-use-heading">Voeg je eerste snelkoppeling toe</h2>
                <p>
                  Bewaar een website als favoriet of verbind je server om apps
                  te ontdekken.
                </p>
                <div className="first-use-actions">
                  <button
                    className="primary-button"
                    type="button"
                    onClick={() => onSettings("favorites")}
                  >
                    <Star size={16} /> Favoriet toevoegen
                  </button>
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => onSettings("integrations")}
                  >
                    <Plug size={16} /> Integraties openen
                  </button>
                </div>
              </div>
            </section>
          )}
          {availableLaunchKeys.size > 0 && (
            <DashboardShortcuts
              apps={data.apps}
              favorites={data.favorites}
              externalAccess={data.preferences.externalAccess}
              onLaunch={recordLaunch}
            />
          )}
          {(hasVisibleApps || data.favorites.length > 0) && (
            <DashboardLaunchHistory
              recent={historyItems.recent}
              mostUsed={historyItems.mostUsed}
              hasHistory={launchEntries.length > 0}
              onLaunch={recordLaunch}
              onClear={clearLaunchHistory}
            />
          )}
          <div className="mobile-dashboard-search">
            <SearchOverlay
              apps={focusedApps}
              favorites={data.favorites}
              categories={data.categories}
              server={data.serverWidget}
              externalAccess={data.preferences.externalAccess}
              enableShortcut={false}
              ariaLabel="Zoek apps en favorieten mobiel"
              placeholder="Snel zoeken in services..."
              onLaunch={recordLaunch}
            />
          </div>

          {refreshError && (
            <RefreshFailure
              message={refreshError}
              syncing={syncing}
              onSync={onSync}
            />
          )}
          {!refreshError && degraded.length > 0 && (
            <div className="degraded-banner" role="status">
              <span className="status-pulse" />
              <span>
                <strong>Beperkte livegegevens.</strong>{" "}
                {degraded.map((item) => item.label).join(", ")} is niet
                bereikbaar; je opgeslagen apps blijven bruikbaar.
              </span>
              <button
                type="button"
                disabled={syncing}
                onClick={() => void onSync()}
              >
                Opnieuw proberen
              </button>
            </div>
          )}

          {hasVisibleApps && (
            <>
              <div id="category-navigation" />
              <div
                className="category-filter-bar"
                role="group"
                aria-label="Categorieën"
              >
                <label className="mobile-category-picker">
                  <span className="sr-only">Categorie kiezen</span>
                  <select
                    value={activeCategory}
                    onChange={(event) => chooseCategory(event.target.value)}
                  >
                    <option value="all">Alle categorieën</option>
                    {allGroups.map(({ category }) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="category-tabs">
                  <button
                    className={personalProjectsOnly ? "active" : ""}
                    aria-pressed={personalProjectsOnly}
                    onClick={() => {
                      setPersonalProjectsOnly(!personalProjectsOnly);
                      chooseCategory("all");
                    }}
                  >
                    <Code2 size={14} />
                    Mijn projecten
                    <span>{personalProjectCount}</span>
                  </button>
                  <button
                    aria-pressed={activeCategory === "all"}
                    className={activeCategory === "all" ? "active" : ""}
                    onClick={() => chooseCategory("all")}
                  >
                    <CategoryIcon name="Layers3" size={14} />
                    Alles
                  </button>
                  {allGroups.map((group) => (
                    <button
                      key={group.category.id}
                      aria-pressed={activeCategory === group.category.id}
                      className={
                        activeCategory === group.category.id ? "active" : ""
                      }
                      onClick={() => chooseCategory(group.category.id)}
                    >
                      <CategoryIcon name={group.category.icon} size={14} />
                      {group.category.name}
                      <span>{group.apps.length}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {widgetCount > 0 && (
            <details
              className={`dashboard-insights-panel ${widgetPanelOpen ? "is-expanded" : "is-collapsed"}`}
              id="dashboard-widgets"
              open={widgetPanelOpen}
              onToggle={(event) => setWidgetPanelOpen(event.currentTarget.open)}
            >
              <summary>
                <span className="insights-summary-icon">
                  <PanelsTopLeft size={18} />
                </span>
                <span>
                  <strong>Live inzicht</strong>
                  <small>
                    {widgetCount} {widgetCount === 1 ? "paneel" : "panelen"} ·
                    alleen-lezen
                  </small>
                </span>
                <ChevronRight className="insights-chevron" size={18} />
              </summary>
              <div className="dashboard-widgets">
                <ServiceWidgets
                  data={focusedData}
                  syncing={syncing}
                  onSync={onSync}
                />
              </div>
            </details>
          )}

          {(data.favorites.length > 0 || allGroups.length > 0) && (
            <div className="layout-edit-bar">
              <button
                type="button"
                className={editingLayout ? "active" : ""}
                aria-pressed={editingLayout}
                onClick={() => setEditingLayout(!editingLayout)}
              >
                {editingLayout ? <Check size={16} /> : <Move size={16} />}
                {editingLayout ? "Klaar met indelen" : "Indeling bewerken"}
              </button>
            </div>
          )}

          {data.favorites.length > 0 && (
            <section className="favorites-section" id="favorites-section">
              <header>
                <h2>
                  <Star size={22} /> Favorieten
                </h2>
              </header>
              {visibleFavorites.length > 0 ? (
                <SortableList
                  items={visibleFavorites}
                  label="Favorietenvolgorde"
                  className="favorite-grid"
                  orientation="grid"
                  getItemLabel={(favorite) => favorite.name}
                  onReorder={(items) => {
                    const fullOrder = reorderWithinSlots(
                      sortedFavorites,
                      visibleFavorites.map((favorite) => favorite.id),
                      items,
                    );
                    return onReorder("favorite", fullOrder);
                  }}
                  renderItem={(favorite, index, controls) => (
                    <div className="dashboard-sortable-card favorite-sortable-card">
                      {editingLayout && (
                        <div className="sortable-card-tools dashboard-sort-tools">
                          {controls.dragHandle}
                          {controls.moveUpButton}
                          {controls.moveDownButton}
                        </div>
                      )}
                      <FavoriteTile
                        favorite={favorite}
                        index={index}
                        onLaunch={recordLaunch}
                      />
                    </div>
                  )}
                />
              ) : (
                <div className="soft-empty compact-empty">
                  <Star size={20} />
                  <strong>Geen favorieten in deze categorie</strong>
                </div>
              )}
            </section>
          )}

          {data.apps.length > 0 && allGroups.length === 0 && (
            <section className="empty-state" id="dashboard-setup">
              <EmptyIcon />
              <p className="eyebrow">
                {emptyProjectFilter ? "FOCUSFILTER ACTIEF" : "ONTDEKTE APPS"}
              </p>
              <h2>
                {emptyProjectFilter
                  ? "Nog geen eigen projecten gemarkeerd."
                  : "Kies je zichtbare apps"}
              </h2>
              <p>
                {emptyProjectFilter
                  ? "Markeer je zelfgebouwde containers in Instellingen → Apps als eigen project."
                  : `${data.apps.length === 1 ? "Er is 1 app ontdekt" : `Er zijn ${data.apps.length} apps ontdekt`}. Kies welke je op je dashboard wilt zien.`}
              </p>
              <button
                className="primary-button"
                onClick={() => onSettings("apps")}
              >
                <Settings2 size={17} />
                {emptyProjectFilter ? "Eigen projecten kiezen" : "Apps kiezen"}
              </button>
            </section>
          )}
          {shownGroups.length > 0 && (
            <div className="dashboard-groups">
              {shownGroups.map((group) => (
                <section className="app-section" key={group.category.id}>
                  <header>
                    <h2>
                      <CategoryIcon name={group.category.icon} size={22} />
                      {group.category.name}
                    </h2>
                  </header>
                  <SortableList
                    items={group.apps}
                    label={`Apps in ${group.category.name}`}
                    className={`app-grid ${
                      featureGroup(group.category.name, group.apps)
                        ? "feature-grid"
                        : ""
                    }`}
                    orientation="grid"
                    getItemLabel={(app) =>
                      friendlyAppName(app.displayName, app.technicalName)
                    }
                    onReorder={(items) => {
                      const categoryId =
                        group.category.id === "uncategorized"
                          ? null
                          : group.category.id;
                      const fullCategoryOrder = sortByPosition(
                        data.apps.filter(
                          (app) => app.categoryId === categoryId,
                        ),
                      );
                      const orderedCategoryApps = reorderWithinSlots(
                        fullCategoryOrder,
                        group.apps.map((app) => app.id),
                        items,
                      );
                      return onReorder("app", orderedCategoryApps);
                    }}
                    renderItem={(app, index, controls) => (
                      <div className="dashboard-sortable-card">
                        {editingLayout && (
                          <div className="sortable-card-tools dashboard-sort-tools">
                            {controls.dragHandle}
                            {controls.moveUpButton}
                            {controls.moveDownButton}
                          </div>
                        )}
                        <AppTile
                          app={app}
                          externalAccess={data.preferences.externalAccess}
                          showStatus={data.preferences.showStatus}
                          pollingIntervalMs={data.preferences.pollingIntervalMs}
                          index={index}
                          categoryName={group.category.name}
                          onLaunch={recordLaunch}
                          variant={
                            featureGroup(group.category.name, group.apps)
                              ? "feature"
                              : "standard"
                          }
                        />
                      </div>
                    )}
                  />
                </section>
              ))}
            </div>
          )}

          <footer className="dashboard-footer">
            <span>
              <span className="online-mark" /> {onlineApps} apps online
            </span>
            <button onClick={() => onSettings("apps")}>
              Dashboard beheren <ChevronRight size={15} />
            </button>
          </footer>
        </div>
      </div>
    </main>
  );
}

export function DashboardSkeleton() {
  return (
    <main
      className="dashboard loading-screen"
      aria-busy="true"
      aria-label="DockDeck laden"
    >
      <div className="skeleton topbar" />
      <div className="skeleton title" />
      <div className="skeleton search" />
      <div className="skeleton section" />
      <div className="skeleton-grid">
        {[1, 2, 3, 4].map((item) => (
          <div className="skeleton card" key={item} />
        ))}
      </div>
    </main>
  );
}
