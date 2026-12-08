import {
  ArrowUpRight,
  Boxes,
  Code2,
  Eye,
  EyeOff,
  Globe2,
  Link2,
  PanelsTopLeft,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DashboardPayload, DockApp } from "../../../shared/contracts";
import { api } from "../../api";
import type { Performer } from "./SettingsShared";
import { SectionHeader } from "./SettingsShared";
import { getInventoryStatusCheck, statusLabel } from "../../inventory-status";
import { ServiceIcon } from "../ServiceIcon";

export function AppsSettings({
  data,
  perform,
  initialFilter = "all",
}: {
  data: DashboardPayload;
  initialFilter?: "all" | "new";
  perform: Performer;
}) {
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const returnFocusRef = useRef<HTMLButtonElement | null>(null);
  const [filter, setFilter] = useState<
    "all" | "visible" | "hidden" | "new" | "personal"
  >(initialFilter);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchCategory, setBatchCategory] = useState("");
  const [batchSaving, setBatchSaving] = useState(false);
  const filteredApps = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return data.apps.filter((app) => {
      const matchesQuery =
        !normalizedQuery ||
        `${app.displayName} ${app.technicalName} ${app.image ?? ""}`
          .toLowerCase()
          .includes(normalizedQuery);
      const matchesFilter =
        filter === "all" ||
        (filter === "visible"
          ? app.visible
          : filter === "hidden"
            ? !app.visible
            : filter === "personal"
              ? app.personalProject
              : app.isNew);
      return matchesQuery && matchesFilter;
    });
  }, [data.apps, filter, query]);
  const pageSize = 20;
  const pageCount = Math.max(1, Math.ceil(filteredApps.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleApps = filteredApps.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const selected = selectedIds.filter((id) =>
    filteredApps.some((app) => app.id === id),
  );
  const pageIds = visibleApps.map((app) => app.id);
  const pageSelected =
    pageIds.length > 0 && pageIds.every((id) => selected.includes(id));
  const runBatch = async (
    action: Parameters<typeof api.reviewApps>[0]["action"],
  ) => {
    setBatchSaving(true);
    try {
      const saved = await perform(
        () => api.reviewApps({ ids: selected, action }),
        action.type === "review" ? "Apps beoordeeld" : "Categorie bijgewerkt",
      );
      if (saved && action.type === "review") setSelectedIds([]);
    } finally {
      setBatchSaving(false);
    }
  };
  const editingApp = data.apps.find((app) => app.id === editingId) ?? null;
  const closeEditor = useCallback(() => {
    setEditingId(null);
    window.setTimeout(() => returnFocusRef.current?.focus(), 0);
  }, []);

  return (
    <>
      <SectionHeader
        eyebrow="Instellingen  ›  Apps"
        title="App Beheer"
        copy="DockDeck leest beschikbare apps uit Unraid-metadata en haalt hun actuele status op via de alleen-lezen inventariskoppeling. Nieuwe apps zijn standaard verborgen."
      />
      <div className="settings-summary">
        <span>
          <Boxes size={18} /> {data.apps.length} ontdekt
        </span>
        <span>
          <Eye size={18} /> {data.apps.filter((app) => app.visible).length}{" "}
          zichtbaar
        </span>
        <span>
          <Code2 size={18} />{" "}
          {data.apps.filter((app) => app.personalProject).length} eigen
          projecten
        </span>
        <span>
          <PanelsTopLeft size={18} />{" "}
          {data.apps.filter((app) => app.widgetEnabled).length} panelen
        </span>
      </div>
      <div className="management-toolbar">
        <label className="settings-search">
          <span className="sr-only">Apps zoeken</span>
          <Search size={16} />
          <input
            name="appSearch"
            value={query}
            onChange={(event) => {
              setSelectedIds([]);
              setQuery(event.target.value);
              setPage(1);
            }}
            placeholder="Zoek op naam, container of image"
            aria-label="Apps zoeken"
          />
        </label>
        <div className="filter-pills" aria-label="Apps filteren">
          {(["all", "visible", "hidden", "new", "personal"] as const).map(
            (option) => (
              <button
                key={option}
                className={filter === option ? "active" : ""}
                aria-pressed={filter === option}
                onClick={() => {
                  setSelectedIds([]);
                  setFilter(option);
                  setPage(1);
                }}
              >
                {option === "all"
                  ? "Alles"
                  : option === "visible"
                    ? "Zichtbaar"
                    : option === "hidden"
                      ? "Verborgen"
                      : option === "personal"
                        ? "Eigen projecten"
                        : `Nieuw ontdekt (${data.apps.filter((app) => app.isNew).length})`}
              </button>
            ),
          )}
        </div>
      </div>
      <p className="results-note">
        {filteredApps.length} van {data.apps.length} apps
      </p>
      {filter === "new" && visibleApps.length > 0 && (
        <fieldset
          className="app-batch-tools"
          disabled={batchSaving}
          aria-label="Acties voor geselecteerde apps"
        >
          <label>
            <input
              type="checkbox"
              checked={pageSelected}
              onChange={() =>
                setSelectedIds(
                  pageSelected
                    ? selected.filter((id) => !pageIds.includes(id))
                    : [...new Set([...selected, ...pageIds])],
                )
              }
            />
            Selecteer deze pagina
          </label>
          <span role="status">{selected.length} geselecteerd</span>
          <select
            aria-label="Categorie voor geselecteerde apps"
            value={batchCategory}
            onChange={(event) => setBatchCategory(event.target.value)}
          >
            <option value="">Categorie kiezen</option>
            <option value="uncategorized">Geen categorie</option>
            {data.categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="secondary-button"
            disabled={!selected.length || !batchCategory}
            onClick={() =>
              void runBatch({
                type: "categorize",
                categoryId:
                  batchCategory === "uncategorized" ? null : batchCategory,
              })
            }
          >
            Categorie toepassen
          </button>
          <button
            type="button"
            className="primary-button"
            disabled={!selected.length}
            onClick={() => void runBatch({ type: "review" })}
          >
            Markeer als beoordeeld
          </button>
        </fieldset>
      )}
      <div className="management-table-head" aria-hidden="true">
        <span>App</span>
        <span>Status</span>
        <span>Categorie</span>
        <span>Zichtbaarheid</span>
        <span>Actie</span>
      </div>
      <div className="management-list">
        {filteredApps.length === 0 && (
          <div className="soft-empty compact-empty">
            <Search size={22} />
            <strong>Geen passende apps</strong>
            <span>Probeer een andere naam of zichtbaarheidsfilter.</span>
          </div>
        )}
        {visibleApps.map((app) => (
          <article className="app-management-row" key={app.id}>
            <div className="management-title">
              {filter === "new" && (
                <input
                  type="checkbox"
                  aria-label={`Selecteer ${app.displayName}`}
                  disabled={batchSaving}
                  checked={selected.includes(app.id)}
                  onChange={(event) =>
                    setSelectedIds(
                      event.target.checked
                        ? [...selected, app.id]
                        : selected.filter((id) => id !== app.id),
                    )
                  }
                />
              )}
              <ServiceIcon name={app.displayName} icon={app.icon} index={0} />
              <span>
                <strong>{app.displayName}</strong>
                <small>
                  {app.technicalName}
                  {app.personalProject && (
                    <span className="new-app-badge">Eigen project</span>
                  )}
                  {app.isNew && <span className="new-app-badge">Nieuw</span>}
                </small>
              </span>
            </div>
            <span className={`inline-status ${app.status}`}>
              <span />
              {statusLabel(app.status)}
            </span>
            <span className="category-badge">
              {data.categories.find(
                (category) => category.id === app.categoryId,
              )?.name ?? "Geen categorie"}
            </span>
            <div className="app-row-actions">
              <button
                type="button"
                className={`visibility-toggle ${app.visible ? "on" : ""}`}
                onClick={() =>
                  perform(
                    () => api.updateApp(app.id, { visible: !app.visible }),
                    app.visible
                      ? "App verborgen"
                      : "App aan dashboard toegevoegd",
                  )
                }
                role="switch"
                aria-checked={app.visible}
                aria-label={`${app.visible ? "Verberg" : "Toon"} ${app.displayName}`}
              >
                <span className="visibility-toggle-track" aria-hidden="true">
                  <span />
                </span>
                <span className="visibility-toggle-label">
                  {app.visible ? <Eye size={16} /> : <EyeOff size={16} />}
                  {app.visible ? "Zichtbaar" : "Verborgen"}
                </span>
              </button>
              <button
                type="button"
                className="edit-app-button"
                onClick={(event) => {
                  returnFocusRef.current = event.currentTarget;
                  setEditingId(app.id);
                }}
              >
                Bewerken <ArrowUpRight size={15} />
              </button>
            </div>
          </article>
        ))}
      </div>
      {pageCount > 1 && (
        <nav className="pagination" aria-label="Apps pagineren">
          <button
            type="button"
            disabled={currentPage === 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            Vorige
          </button>
          <span>
            Pagina {currentPage} van {pageCount}
          </span>
          <button
            type="button"
            disabled={currentPage === pageCount}
            onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
          >
            Volgende
          </button>
        </nav>
      )}
      {editingApp && (
        <AppEditorDrawer
          app={editingApp}
          categories={data.categories}
          perform={perform}
          onClose={closeEditor}
        />
      )}
    </>
  );
}

function AppEditorDrawer({
  app,
  categories,
  perform,
  onClose,
}: {
  app: DockApp;
  categories: DashboardPayload["categories"];
  perform: Performer;
  onClose: () => void;
}) {
  const inventoryCheck = getInventoryStatusCheck(app.lastChecked);
  const drawerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const drawer = drawerRef.current;
    if (!drawer) return;
    const focusable = Array.from(
      drawer.querySelectorAll<HTMLElement>(
        'button, input, select, [href], [tabindex]:not([tabindex="-1"])',
      ),
    );
    focusable[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key !== "Tab" || focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="drawer-layer">
      <button
        type="button"
        className="drawer-backdrop"
        aria-label="App-editor sluiten"
        onClick={onClose}
      />
      <aside
        className="app-editor-drawer"
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="app-editor-title"
      >
        <header>
          <div className="drawer-app-title">
            <ServiceIcon name={app.displayName} icon={app.icon} index={0} />
            <span>
              <small>APP BEWERKEN</small>
              <h2 id="app-editor-title">{app.displayName}</h2>
            </span>
          </div>
          <button
            className="icon-button"
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
          >
            <X size={20} />
          </button>
        </header>

        <div className="drawer-content">
          <section className="drawer-section">
            <h3>Statusdetails</h3>
            <p>
              {statusLabel(app.status)} ·{" "}
              {inventoryCheck ? (
                <time dateTime={inventoryCheck.dateTime}>
                  Gecontroleerd op {inventoryCheck.exactTime}
                </time>
              ) : (
                "Tijdstip van de laatste controle onbekend"
              )}
            </p>
          </section>
          <section className="drawer-section">
            <div>
              <h3>Algemene informatie</h3>
              <p>De naam en het icoon waarmee je deze app herkent.</p>
            </div>
            <label>
              <span>Weergavenaam</span>
              <input
                name="displayName"
                defaultValue={app.displayName}
                onBlur={(event) =>
                  event.target.value !== app.displayName &&
                  perform(
                    () =>
                      api.updateApp(app.id, {
                        displayName: event.target.value,
                      }),
                    "Appnaam bijgewerkt",
                  )
                }
              />
            </label>
            <label>
              <span>Icoon-URL</span>
              <div className="input-with-icon">
                <Link2 size={15} />
                <input
                  name="icon"
                  type="url"
                  defaultValue={app.icon ?? ""}
                  placeholder="https://voorbeeld.nl/icoon.png"
                  onBlur={(event) => {
                    const value = event.target.value.trim();
                    if (value !== (app.icon ?? ""))
                      void perform(
                        () => api.updateApp(app.id, { icon: value || null }),
                        "Appicoon bijgewerkt",
                      );
                  }}
                />
              </div>
            </label>
          </section>

          <section className="drawer-section two-column">
            <div>
              <h3>Zichtbaarheid en categorie</h3>
              <p>
                Nieuwe apps blijven verborgen tot je ze zelf zichtbaar maakt.
              </p>
            </div>
            <button
              className={`drawer-visibility ${app.visible ? "on" : ""}`}
              type="button"
              role="switch"
              aria-checked={app.visible}
              onClick={() =>
                void perform(
                  () => api.updateApp(app.id, { visible: !app.visible }),
                  app.visible
                    ? "App verborgen"
                    : "App aan dashboard toegevoegd",
                )
              }
            >
              <span>
                <strong>Tonen op dashboard</strong>
                <small>Maak deze app zichtbaar op je startscherm</small>
              </span>
              <i />
            </button>
            <button
              className={`drawer-visibility ${app.personalProject ? "on" : ""}`}
              type="button"
              role="switch"
              aria-checked={app.personalProject}
              onClick={() =>
                void perform(
                  () =>
                    api.updateApp(app.id, {
                      personalProject: !app.personalProject,
                    }),
                  app.personalProject
                    ? "Markering eigen project verwijderd"
                    : "Als eigen project gemarkeerd",
                )
              }
            >
              <span>
                <strong>Eigen project</strong>
                <small>
                  Gebruik deze container in de snelle dashboardfilter
                </small>
              </span>
              <i />
            </button>
            <label>
              <span>Categorie</span>
              <select
                name="categoryId"
                value={app.categoryId ?? ""}
                onChange={(event) =>
                  void perform(
                    () =>
                      api.updateApp(app.id, {
                        categoryId: event.target.value || null,
                      }),
                    "Categorie bijgewerkt",
                  )
                }
              >
                <option value="">Geen categorie</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Volgorde</span>
              <input
                name="sortOrder"
                type="number"
                min="0"
                defaultValue={app.sortOrder}
                onBlur={(event) =>
                  Number(event.target.value) !== app.sortOrder &&
                  perform(
                    () =>
                      api.updateApp(app.id, {
                        sortOrder: Number(event.target.value),
                      }),
                    "Volgorde bijgewerkt",
                  )
                }
              />
            </label>
          </section>

          <section className="drawer-section">
            <div>
              <h3>Lokale URL</h3>
              <p>
                De automatisch ontdekte waarde blijft actief totdat je deze
                overschrijft.
              </p>
            </div>
            <p className="discovered-value">
              <span>Automatisch ontdekt</span>
              <code>{app.localUrl ?? "Niet beschikbaar"}</code>
            </p>
            <label>
              <span>Handmatige URL</span>
              <div className="input-with-icon">
                <Link2 size={15} />
                <input
                  name="localUrlOverride"
                  type="url"
                  defaultValue={app.localUrlOverride ?? ""}
                  placeholder={app.localUrl ?? "http://host.local:8080"}
                  onBlur={(event) => {
                    const value = event.target.value.trim();
                    if (value !== (app.localUrlOverride ?? ""))
                      void perform(
                        () =>
                          api.updateApp(app.id, {
                            localUrlOverride: value || null,
                          }),
                        value
                          ? "Lokale URL bijgewerkt"
                          : "Automatische lokale URL hersteld",
                      );
                  }}
                />
              </div>
            </label>
          </section>

          <section className="drawer-section">
            <div>
              <h3>Externe URL</h3>
              <p>
                Wordt alleen gebruikt wanneer externe toegang is ingeschakeld.
              </p>
            </div>
            <label>
              <span>Handmatige externe URL</span>
              <div className="input-with-icon">
                <Globe2 size={15} />
                <input
                  name="externalUrlOverride"
                  type="url"
                  defaultValue={
                    app.externalUrlOverride ?? app.externalUrl ?? ""
                  }
                  placeholder="https://app.voorbeeld.nl"
                  onBlur={(event) => {
                    const value = event.target.value.trim();
                    if (
                      value !==
                      (app.externalUrlOverride ?? app.externalUrl ?? "")
                    )
                      void perform(
                        () =>
                          api.updateApp(app.id, {
                            externalUrlOverride: value || null,
                          }),
                        "Externe URL bijgewerkt",
                      );
                  }}
                />
              </div>
            </label>
          </section>
        </div>

        <footer>
          <button
            type="button"
            className="danger-button"
            onClick={() => {
              if (
                window.confirm(
                  `${app.displayName} uit DockDeck verwijderen? De Docker-container blijft onaangeraakt.`,
                )
              )
                void perform(
                  () => api.deleteApp(app.id),
                  `${app.displayName} is uit DockDeck verwijderd`,
                ).then((removed) => removed && onClose());
            }}
          >
            <Trash2 size={16} /> Uit DockDeck verwijderen
          </button>
          <button type="button" className="primary-button" onClick={onClose}>
            <Save size={16} /> Klaar
          </button>
        </footer>
      </aside>
    </div>
  );
}
