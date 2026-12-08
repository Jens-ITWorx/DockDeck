import {
  ArrowUpRight,
  CornerDownLeft,
  Search,
  Server,
  Sparkles,
} from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  Category,
  DockApp,
  Favorite,
  ServerWidgetMetric,
} from "../../shared/contracts";
import {
  effectiveAppUrl,
  favoriteIconUrl,
  googleSearchUrl,
  searchItems,
  friendlyAppName,
} from "../../shared/domain";
import { makeLaunchKey, type LaunchKey } from "../launch-history";
import { ServiceIcon } from "./ServiceIcon";

interface Props {
  apps: DockApp[];
  favorites: Favorite[];
  categories: Category[];
  server: ServerWidgetMetric | null;
  externalAccess: boolean;
  enableShortcut?: boolean;
  ariaLabel?: string;
  placeholder?: string;
  onLaunch?: (key: LaunchKey) => void;
}

export function SearchOverlay({
  apps,
  favorites,
  categories,
  server,
  externalAccess,
  enableShortcut = true,
  ariaLabel = "Zoek apps, favorieten of Google",
  placeholder = "Snel zoeken...",
  onLaunch,
}: Props) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(
    () =>
      searchItems(query, apps, favorites, externalAccess, categories, server),
    [query, apps, favorites, externalAccess, categories, server],
  );
  const appResults = results.filter((result) => result.kind === "app");
  const favoriteResults = results.filter(
    (result) => result.kind === "favorite",
  );
  const serverResults = results.filter((result) => result.kind === "server");
  const orderedResults = [...serverResults, ...appResults, ...favoriteResults];
  const selectableCount = query.trim() ? orderedResults.length + 1 : 0;
  const quickLinks = useMemo(
    () =>
      [
        ...favorites.slice(0, 4).map((favorite) => ({
          id: `favorite-${favorite.id}`,
          name: favorite.name,
          detail: "Favoriet",
          url: favorite.url,
          icon: favoriteIconUrl(favorite),
          hint: favorite.url,
          launchKey: makeLaunchKey("favorite", favorite.id),
        })),
        ...apps
          .filter((app) => app.visible && effectiveAppUrl(app, externalAccess))
          .slice(0, 4)
          .map((app) => ({
            id: `app-${app.id}`,
            name: friendlyAppName(app.displayName, app.technicalName),
            detail: app.status === "online" ? "Online" : "Service",
            url: effectiveAppUrl(app, externalAccess)!,
            icon: app.icon,
            hint: `${app.technicalName} ${app.image ?? ""}`,
            launchKey: makeLaunchKey("app", app.id),
          })),
      ].slice(0, 6),
    [apps, externalAccess, favorites],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        enableShortcut &&
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        setActive(true);
      }
      if (event.key === "Escape") {
        setActive(false);
        setQuery("");
        inputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enableShortcut]);

  useEffect(() => {
    if (active) inputRef.current?.focus();
  }, [active]);

  const openUrl = (url: string, launchKey?: LaunchKey) => {
    if (query.trim()) window.open(url, "_blank", "noopener,noreferrer");
    if (launchKey) onLaunch?.(launchKey);
    setActive(false);
    setQuery("");
  };

  const launchKeyForResult = (result: (typeof orderedResults)[number]) => {
    if (result.kind === "favorite") {
      return makeLaunchKey("favorite", result.id);
    }
    if (result.kind !== "app" || result.hidden) return undefined;

    const app = apps.find((candidate) => candidate.id === result.id);
    if (!app?.visible || effectiveAppUrl(app, externalAccess) !== result.url) {
      return undefined;
    }
    return makeLaunchKey("app", app.id);
  };

  const submit = () => {
    const result = orderedResults[selectedIndex];
    if (result) {
      openUrl(result.url, launchKeyForResult(result));
      return;
    }
    openUrl(googleSearchUrl(query));
  };

  const openGoogle = () => openUrl(googleSearchUrl(query));

  const searchShell = (
    <div
      className={`search-shell ${active ? "expanded" : ""}`}
      role={active ? "dialog" : undefined}
      aria-modal={active ? "true" : undefined}
      aria-label={active ? "Quick Launch" : undefined}
    >
      {active && (
        <button
          type="button"
          className="search-backdrop"
          aria-label="Quick Launch sluiten"
          onClick={() => {
            setActive(false);
            setQuery("");
          }}
        />
      )}
      <form
        className="search-bar"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Search size={21} aria-hidden="true" />
        <input
          name="quickLaunch"
          ref={inputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setSelectedIndex(0);
          }}
          onFocus={() => setActive(true)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" && selectableCount > 0) {
              event.preventDefault();
              setSelectedIndex((index) => (index + 1) % selectableCount);
            }
            if (event.key === "ArrowUp" && selectableCount > 0) {
              event.preventDefault();
              setSelectedIndex(
                (index) => (index - 1 + selectableCount) % selectableCount,
              );
            }
          }}
          placeholder={placeholder}
          aria-label={ariaLabel}
          aria-controls={active ? "quick-launch-results" : undefined}
          aria-activedescendant={
            active && query.trim() ? `quick-result-${selectedIndex}` : undefined
          }
        />
        <kbd>{active ? "ESC" : "Ctrl K"}</kbd>
      </form>
      {active && (
        <div
          className="search-results"
          id="quick-launch-results"
          role={query.trim() ? "listbox" : undefined}
        >
          {!query.trim() && (
            <div className="quick-launch-home">
              <div className="search-hint">
                <Sparkles size={18} />
                <span>
                  <strong>Quick Launch</strong>
                  <small>
                    Open een snelkoppeling of typ om alles te doorzoeken.
                  </small>
                </span>
              </div>
              {quickLinks.length > 0 && (
                <section
                  className="quick-links-section"
                  aria-labelledby="quick-links-heading"
                >
                  <h2 id="quick-links-heading">Snelkoppelingen</h2>
                  <div className="quick-links-grid">
                    {quickLinks.map((link, index) => (
                      <a
                        key={link.id}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          onLaunch?.(link.launchKey);
                          setActive(false);
                        }}
                      >
                        <span className="result-icon">
                          <ServiceIcon
                            name={link.name}
                            icon={link.icon}
                            hint={link.hint}
                            index={index}
                          />
                        </span>
                        <span>
                          <strong>{link.name}</strong>
                          <small>{link.detail}</small>
                        </span>
                        <ArrowUpRight size={15} aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
          {[
            { label: "Apps", items: [...serverResults, ...appResults] },
            { label: "Favorieten", items: favoriteResults },
          ].map((group) =>
            group.items.length > 0 ? (
              <section className="result-group" key={group.label}>
                <h2>{group.label}</h2>
                {group.items.map((result) => {
                  const index = orderedResults.indexOf(result);
                  const app =
                    result.kind === "app"
                      ? apps.find((candidate) => candidate.id === result.id)
                      : undefined;
                  const favorite =
                    result.kind === "favorite"
                      ? favorites.find(
                          (candidate) => candidate.id === result.id,
                        )
                      : undefined;
                  return (
                    <a
                      id={`quick-result-${index}`}
                      key={`${result.kind}-${result.id}`}
                      href={result.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      role="option"
                      aria-selected={selectedIndex === index}
                      className={selectedIndex === index ? "selected" : ""}
                      onClick={() => {
                        const launchKey = launchKeyForResult(result);
                        if (launchKey) onLaunch?.(launchKey);
                        setActive(false);
                        setQuery("");
                      }}
                      onMouseEnter={() => setSelectedIndex(index)}
                    >
                      <span className="result-icon">
                        {result.kind === "server" ? (
                          <Server size={17} />
                        ) : result.kind === "favorite" ? (
                          <ServiceIcon
                            name={result.name}
                            icon={favorite ? favoriteIconUrl(favorite) : null}
                            hint={favorite?.url}
                            index={index}
                          />
                        ) : (
                          <ServiceIcon
                            name={result.name}
                            icon={app?.icon ?? null}
                            index={index}
                          />
                        )}
                      </span>
                      <span>
                        <strong>{result.name}</strong>
                        <small>
                          {result.kind === "app"
                            ? `${result.hidden ? "Verborgen app" : app?.status === "online" ? "Online" : app?.status === "offline" ? "Offline" : "Status onbekend"} · ${result.detail}`
                            : result.kind === "server"
                              ? `Unraid-server · ${result.detail}`
                              : result.detail}
                        </small>
                      </span>
                      <ArrowUpRight size={16} />
                    </a>
                  );
                })}
              </section>
            ) : null,
          )}
          {query.trim() && (
            <section className="result-group google-group">
              <h2>Google</h2>
              <button
                id={`quick-result-${orderedResults.length}`}
                type="button"
                role="option"
                aria-selected={selectedIndex === orderedResults.length}
                className={`google-result ${selectedIndex === orderedResults.length ? "selected" : ""}`}
                onMouseEnter={() => setSelectedIndex(orderedResults.length)}
                onClick={openGoogle}
              >
                <span className="result-icon google">
                  <ServiceIcon name="Google" icon={null} index={0} />
                </span>
                <span>
                  <strong>Zoeken op Google naar “{query}”</strong>
                  <small>Opent in een nieuw tabblad</small>
                </span>
                <CornerDownLeft size={16} />
              </button>
            </section>
          )}
          <footer className="search-shortcuts">
            <span>
              <kbd>ENTER</kbd> Openen
            </span>
            <span>
              <kbd>ESC</kbd> Sluiten
            </span>
            <span>↑ ↓ Navigeren</span>
          </footer>
        </div>
      )}
    </div>
  );

  return active ? createPortal(searchShell, document.body) : searchShell;
}
