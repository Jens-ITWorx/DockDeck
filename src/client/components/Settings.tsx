import {
  BookmarkPlus,
  Boxes,
  DatabaseBackup,
  FolderKanban,
  Layers3,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  ServerCog,
  Settings2,
  Settings as SettingsIcon,
  Star,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { DashboardPayload } from "../../shared/contracts";
import { useStoredBoolean } from "../useStoredBoolean";
import { AppearanceSettings } from "./AppearanceSettings";
import { BookmarkImport } from "./BookmarkImport";
import { Brand } from "./Brand";
import { WeatherBadge } from "./WeatherBadge";
import { RefreshFailure } from "./RefreshFailure";
import { AppsSettings } from "./settings/AppsSettings";
import { BackupSettings } from "./settings/BackupSettings";
import { CategoriesSettings } from "./settings/CategoriesSettings";
import { FavoritesSettings } from "./settings/FavoritesSettings";
import { GeneralSettings } from "./settings/GeneralSettings";
import { IntegrationsSettings } from "./settings/IntegrationsSettings";
import { ProfilesSettings } from "./settings/ProfilesSettings";

export type SettingsSection =
  | "general"
  | "apps"
  | "favorites"
  | "bookmarks"
  | "categories"
  | "appearance"
  | "profiles"
  | "integrations"
  | "backup";

const sections: { id: SettingsSection; label: string; icon: typeof Boxes }[] = [
  { id: "general", label: "Algemeen", icon: Settings2 },
  { id: "apps", label: "Apps", icon: Boxes },
  { id: "favorites", label: "Favorieten", icon: Star },
  { id: "bookmarks", label: "Bladwijzerimport", icon: BookmarkPlus },
  { id: "categories", label: "Categorieën", icon: FolderKanban },
  { id: "appearance", label: "Weergave", icon: Palette },
  { id: "profiles", label: "Profielen", icon: Layers3 },
  { id: "integrations", label: "Integraties", icon: ServerCog },
  { id: "backup", label: "Back-up en herstel", icon: DatabaseBackup },
];

const sectionSearchTerms: Record<SettingsSection, string> = {
  general:
    "algemeen dashboard panelen widgets server unraid status diagnostiek presets volgorde",
  apps: "apps services containers zichtbaar verborgen eigen project persoonlijk url icoon categorie bewerken",
  favorites: "favorieten snelle links websites favicon url categorie volgorde",
  bookmarks:
    "bladwijzers bookmarks browser import html netscape favorieten mappen categorie",
  categories: "categorieën groepen organiseren icoon volgorde apps favorieten",
  appearance:
    "weergave uiterlijk thema donker licht haven accent dichtheid modus achtergrond beweging verversen interval status",
  profiles:
    "profielen dashboard opslaan toepassen wisselen indeling widgets favorieten presentatie",
  integrations:
    "integraties docker unraid nginx proxy manager api credentials inloggegevens extern alleen-lezen",
  backup:
    "back-up herstel backup export import json sqlite configuratie downloaden uploaden",
};

interface Props {
  data: DashboardPayload;
  initialSection?: SettingsSection;
  appsFilter?: "all" | "new";
  onBack: () => void;
  syncing: boolean;
  refreshError?: string | null;
  onSync: () => Promise<void>;
  onChanged: () => Promise<void>;
  notify: (message: string) => void;
}

export function Settings({
  data,
  initialSection = "apps",
  appsFilter = "all",
  onBack,
  syncing,
  refreshError,
  onSync,
  onChanged,
  notify,
}: Props) {
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [saving, setSaving] = useState(false);
  const [settingsQuery, setSettingsQuery] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useStoredBoolean(
    "dockdeck.ui.v1.settings.sidebarCollapsed",
    () => false,
  );
  const settingsNavRef = useRef<HTMLElement>(null);
  const normalizedSettingsQuery = settingsQuery.trim().toLocaleLowerCase("nl");
  const filteredSections = useMemo(
    () =>
      normalizedSettingsQuery
        ? sections.filter((item) =>
            `${item.label} ${sectionSearchTerms[item.id]}`
              .toLocaleLowerCase("nl")
              .includes(normalizedSettingsQuery),
          )
        : sections,
    [normalizedSettingsQuery],
  );

  useEffect(() => {
    if (
      normalizedSettingsQuery &&
      filteredSections.length > 0 &&
      !filteredSections.some((item) => item.id === section)
    ) {
      setSection(filteredSections[0]!.id);
    }
  }, [filteredSections, normalizedSettingsQuery, section]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    if (window.matchMedia("(max-width: 900px)").matches) {
      settingsNavRef.current
        ?.querySelector<HTMLElement>(`[data-settings-section="${section}"]`)
        ?.scrollIntoView({ block: "nearest", inline: "center" });
    }
  }, [section]);

  const perform = async (action: () => Promise<unknown>, message: string) => {
    setSaving(true);
    try {
      await action();
      await onChanged();
      notify(message);
      return true;
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "DockDeck kon deze wijziging niet opslaan.",
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="settings-page" id="main-content" data-section={section}>
      <header className="settings-topbar dashboard-topbar">
        <div className="dashboard-topbar-inner">
          <button
            className="brand-button settings-brand"
            type="button"
            onClick={onBack}
            aria-label="DockDeck dashboard"
          >
            <Brand compact />
          </button>
          <div className="topbar-search settings-search-slot">
            <div className="settings-global-search">
              <Search size={18} />
              <input
                name="settingsSearch"
                type="search"
                value={settingsQuery}
                placeholder="Zoek instellingen…"
                aria-label="Instellingen zoeken"
                onChange={(event) => setSettingsQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setSettingsQuery("");
                }}
              />
              {settingsQuery && (
                <button
                  type="button"
                  aria-label="Zoekopdracht wissen"
                  onClick={() => setSettingsQuery("")}
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </div>
          <nav aria-label="Hoofdnavigatie">
            <button type="button" onClick={onBack}>
              Dashboard
            </button>
            <button type="button" className="active" aria-current="page">
              Instellingen
            </button>
          </nav>
          <div className="topbar-actions">
            <WeatherBadge
              enabled={data.preferences.weatherEnabled}
              location={data.preferences.weatherLocation}
            />
            <span className={saving ? "saving visible" : "saving"}>
              <RefreshCw size={14} className="spin" /> Opslaan
            </span>
            <button
              className="icon-button sync-status-button"
              type="button"
              onClick={() => void onSync()}
              disabled={syncing}
              title="Containerstatus vernieuwen"
              aria-label="Containerstatus vernieuwen"
            >
              <RefreshCw size={19} className={syncing ? "spin" : ""} />
              <span className="sync-online-dot" />
            </button>
            <button
              className="icon-button active"
              type="button"
              title="App-instellingen"
              aria-label="App-instellingen openen"
              aria-current="page"
              onClick={() => setSection("apps")}
            >
              <SettingsIcon size={21} />
            </button>
          </div>
        </div>
      </header>
      <div
        className={`settings-layout ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}
      >
        <aside
          className={`settings-sidebar ${sidebarCollapsed ? "is-collapsed" : ""}`}
          aria-label="Instellingennavigatie"
        >
          <header className="settings-sidebar-header">
            <div className="settings-sidebar-header-copy">
              <p className="eyebrow">INSTELLINGEN</p>
              <h1>DockDeck configuratie</h1>
            </div>
            <button
              className="settings-sidebar-collapse"
              type="button"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              aria-label={
                sidebarCollapsed
                  ? "Instellingenzijbalk uitklappen"
                  : "Instellingenzijbalk inklappen"
              }
              title={
                sidebarCollapsed
                  ? "Instellingenzijbalk uitklappen"
                  : "Instellingenzijbalk inklappen"
              }
              aria-expanded={!sidebarCollapsed}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen size={18} />
              ) : (
                <PanelLeftClose size={18} />
              )}
            </button>
          </header>
          <nav aria-label="Instellingensecties" ref={settingsNavRef}>
            {filteredSections.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  data-settings-section={item.id}
                  className={section === item.id ? "active" : ""}
                  aria-current={section === item.id ? "page" : undefined}
                  onClick={() => {
                    setSection(item.id);
                    setSettingsQuery("");
                  }}
                  title={item.label}
                >
                  <Icon size={18} />
                  <span className="settings-nav-label">{item.label}</span>
                </button>
              );
            })}
            {filteredSections.length === 0 && (
              <p className="settings-search-empty">
                Geen instelling gevonden. Probeer bijvoorbeeld “thema”, “widget”
                of “back-up”.
              </p>
            )}
          </nav>
          <p className="local-note">
            <span /> Je configuratie blijft op deze server.
          </p>
        </aside>
        <section className="settings-content">
          {refreshError && (
            <RefreshFailure
              message={refreshError}
              syncing={syncing}
              onSync={onSync}
            />
          )}
          {section === "general" && (
            <GeneralSettings data={data} perform={perform} />
          )}
          {section === "apps" && (
            <AppsSettings
              data={data}
              initialFilter={appsFilter}
              perform={perform}
            />
          )}
          {section === "favorites" && (
            <FavoritesSettings data={data} perform={perform} />
          )}
          {section === "bookmarks" && (
            <BookmarkImport
              categories={data.categories}
              favorites={data.favorites}
              perform={perform}
            />
          )}
          {section === "categories" && (
            <CategoriesSettings data={data} perform={perform} />
          )}
          {section === "appearance" && (
            <AppearanceSettings data={data} perform={perform} />
          )}
          {section === "profiles" && (
            <ProfilesSettings data={data} perform={perform} />
          )}
          {section === "integrations" && (
            <IntegrationsSettings data={data} perform={perform} />
          )}
          {section === "backup" && <BackupSettings perform={perform} />}
        </section>
      </div>
    </main>
  );
}
