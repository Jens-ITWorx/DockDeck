import { ArrowUpRight, Pin, PinOff } from "lucide-react";
import { useState } from "react";
import type { DockApp, Favorite } from "../../shared/contracts";
import { effectiveAppUrl, friendlyAppName } from "../../shared/domain";
import { isLaunchKey, makeLaunchKey, type LaunchKey } from "../launch-history";
import { ServiceIcon } from "./ServiceIcon";

const storageKey = "dockdeck.ui.v1.dashboard.pinned";
const pinLimit = 6;

function readPins(): LaunchKey[] {
  try {
    const stored = window.localStorage.getItem(storageKey);
    const pins: unknown =
      stored && stored.length <= 2048 ? JSON.parse(stored) : [];
    return Array.isArray(pins)
      ? [...new Set(pins.filter(isLaunchKey))].slice(0, pinLimit)
      : [];
  } catch {
    return [];
  }
}

export function DashboardShortcuts({
  apps,
  favorites,
  externalAccess,
  onLaunch,
}: {
  apps: DockApp[];
  favorites: Favorite[];
  externalAccess: boolean;
  onLaunch: (key: LaunchKey) => void;
}) {
  const [pins, setPins] = useState(readPins);
  const [managing, setManaging] = useState(false);
  const [selection, setSelection] = useState("");
  const options = new Map(
    favorites.map(
      (favorite) =>
        [
          makeLaunchKey("favorite", favorite.id),
          { name: favorite.name, url: favorite.url, icon: favorite.icon },
        ] as const,
    ),
  );
  for (const app of apps) {
    if (!app.visible) continue;
    const url = effectiveAppUrl(app, externalAccess);
    if (url)
      options.set(makeLaunchKey("app", app.id), {
        name: friendlyAppName(app.displayName, app.technicalName),
        url,
        icon: app.icon,
      });
  }
  const visiblePins = pins.filter((key) => options.has(key));
  const choices = [...options]
    .filter(([key]) => !visiblePins.includes(key))
    .sort(([, a], [, b]) => a.name.localeCompare(b.name, "nl-BE"));
  const validSelection =
    isLaunchKey(selection) && choices.some(([key]) => key === selection);

  const update = (next: LaunchKey[]) => {
    setPins(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Pins remain usable while this dashboard is open.
    }
  };

  return (
    <section
      className="dashboard-shortcuts"
      aria-labelledby="dashboard-shortcuts-title"
    >
      <div className="shortcut-heading">
        <h2 id="dashboard-shortcuts-title">
          <Pin size={16} aria-hidden="true" /> Vastgezet
        </h2>
        <details
          className="shortcut-manager"
          onToggle={(event) => setManaging(event.currentTarget.open)}
        >
          <summary>Snelkoppelingen beheren</summary>
          {managing && (
            <>
              {visiblePins.length >= pinLimit ? (
                <p>Alle zes plekken zijn in gebruik.</p>
              ) : (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!validSelection || !isLaunchKey(selection)) return;
                    update([...visiblePins, selection]);
                    setSelection("");
                  }}
                >
                  <label>
                    <span>App of favoriet</span>
                    <select
                      value={validSelection ? selection : ""}
                      onChange={(event) => setSelection(event.target.value)}
                      required
                    >
                      <option value="">Kies een snelkoppeling</option>
                      {choices.map(([key, { name }]) => (
                        <option key={key} value={key}>
                          {name} ({key.startsWith("app:") ? "app" : "favoriet"})
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="secondary-button"
                    type="submit"
                    disabled={!validSelection}
                  >
                    Vastzetten
                  </button>
                </form>
              )}
              {visiblePins.length > 0 && (
                <ul className="shortcut-removals">
                  {visiblePins.map((key) => (
                    <li key={key}>
                      <button
                        className="secondary-button"
                        type="button"
                        onClick={() =>
                          update(visiblePins.filter((item) => item !== key))
                        }
                      >
                        <PinOff size={14} aria-hidden="true" />{" "}
                        {options.get(key)?.name} losmaken
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <small>
                Maximaal zes snelkoppelingen, opgeslagen in deze browser.
              </small>
            </>
          )}
        </details>
      </div>
      {visiblePins.length > 0 && (
        <ul className="shortcut-list">
          {visiblePins.map((key) => {
            const item = options.get(key)!;
            return (
              <li key={key}>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onLaunch(key)}
                >
                  <ServiceIcon
                    name={item.name}
                    icon={item.icon}
                    hint={item.url}
                  />
                  <span>{item.name}</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
