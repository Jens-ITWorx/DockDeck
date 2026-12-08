import {
  ArrowUpRight,
  FolderKanban,
  Plus,
  Save,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import type { DashboardPayload } from "../../../shared/contracts";
import { sortByPosition } from "../../../shared/domain";
import { api } from "../../api";
import { nextAvailableCategoryIcon } from "../../categoryIcons";
import { favoriteIconUrl } from "../../../shared/domain";
import { persistSortOrder } from "../../persist-sort-order";
import type { Performer } from "./SettingsShared";
import { SectionHeader } from "./SettingsShared";
import { ServiceIcon } from "../ServiceIcon";
import { SortableList } from "../SortableList";

export function FavoritesSettings({
  data,
  perform,
}: {
  data: DashboardPayload;
  perform: Performer;
}) {
  const [adding, setAdding] = useState(data.favorites.length === 0);
  const [addingFolder, setAddingFolder] = useState(false);
  const submitFolder = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    perform(
      () =>
        api.createCategory({
          name: String(formData.get("folderName")),
          icon: nextAvailableCategoryIcon(
            data.categories.map((category) => category.icon),
          ),
          sortOrder: data.categories.length * 10,
        }),
      "Favorietenmap aangemaakt",
    ).then((saved) => {
      if (!saved) return;
      form.reset();
      setAddingFolder(false);
    });
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    perform(
      () =>
        api.createFavorite({
          name: String(form.get("name")),
          url: String(form.get("url")),
          icon: String(form.get("icon")).trim() || null,
          categoryId: String(form.get("categoryId")) || null,
          sortOrder: data.favorites.length * 10,
        }),
      "Favoriet toegevoegd",
    ).then((saved) => saved && setAdding(false));
  };
  return (
    <>
      <SectionHeader
        eyebrow="SNELLE LINKS"
        title="Favorieten"
        copy="Voeg websites toe en deel ze via categorieën in uitklapbare mappen in de zijbalk in. DockDeck haalt hun favicon automatisch op; een eigen pictogram-URL is alleen een optionele overschrijving."
      />
      <div className="management-toolbar" aria-label="Favorieten beheren">
        <button
          className="primary-button add-button"
          type="button"
          onClick={() => setAdding(!adding)}
          aria-expanded={adding}
        >
          {adding ? <X size={17} /> : <Plus size={17} />}
          {adding ? "Annuleren" : "Favoriet toevoegen"}
        </button>
        <button
          className="secondary-button add-button"
          type="button"
          onClick={() => setAddingFolder(!addingFolder)}
          aria-expanded={addingFolder}
        >
          <FolderKanban size={17} /> Nieuwe map
        </button>
      </div>
      {addingFolder && (
        <form className="create-row" onSubmit={submitFolder}>
          <input
            name="folderName"
            required
            autoFocus
            placeholder="Naam van nieuwe favorietenmap"
            aria-label="Naam van nieuwe favorietenmap"
          />
          <button className="primary-button" type="submit">
            <Save size={16} /> Map opslaan
          </button>
        </form>
      )}
      <p className="results-note">
        Favorietenmappen gebruiken DockDeck-categorieën. Alleen mappen met
        minstens één favoriet verschijnen in de favorietenbalk.
      </p>
      {adding && (
        <form className="inline-form favorite-form" onSubmit={submit}>
          <label>
            <span>Naam</span>
            <input name="name" required autoFocus placeholder="GitHub" />
          </label>
          <label>
            <span>URL</span>
            <input
              name="url"
              type="url"
              required
              placeholder="https://github.com"
            />
          </label>
          <label>
            <span>Map (categorie)</span>
            <select name="categoryId">
              <option value="">Zonder categorie</option>
              {data.categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Eigen pictogram-URL (optioneel)</span>
            <input
              name="icon"
              type="url"
              placeholder="Wordt automatisch van de website geladen"
            />
          </label>
          <button className="primary-button" type="submit">
            <Save size={16} /> Favoriet opslaan
          </button>
        </form>
      )}
      {data.favorites.length === 0 && !adding && (
        <div className="management-list compact-list">
          <div className="soft-empty">
            <Star size={24} />
            <strong>Nog geen favorieten</strong>
            <div className="integration-copy">
              Voeg een externe website toe om die vanaf je dashboard te zoeken.
            </div>
          </div>
        </div>
      )}
      {data.favorites.length > 0 && (
        <SortableList
          items={sortByPosition(data.favorites)}
          label="Favorietenvolgorde"
          className="management-list compact-list"
          getItemLabel={(favorite) => favorite.name}
          onReorder={(items) =>
            perform(
              () => persistSortOrder("favorite", items),
              "Favorietenvolgorde bijgewerkt",
            )
          }
          renderItem={(favorite, _index, controls) => (
            <article className="management-card favorite-management">
              <div className="sortable-card-tools favorite-sort-tools">
                {controls.dragHandle}
                {controls.moveUpButton}
                {controls.moveDownButton}
              </div>
              <div className="management-title">
                <ServiceIcon
                  name={favorite.name}
                  icon={favoriteIconUrl(favorite)}
                  className="mini-service-icon"
                />
                <span>
                  <strong>{favorite.name}</strong>
                  <small>{favorite.url}</small>
                </span>
                <button
                  className="danger-icon"
                  onClick={() =>
                    perform(
                      () => api.deleteFavorite(favorite.id),
                      "Favoriet verwijderd",
                    )
                  }
                  aria-label={`${favorite.name} verwijderen`}
                >
                  <Trash2 size={17} />
                </button>
                <a
                  className="favorite-visit-link"
                  href={favorite.url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`${favorite.name} openen`}
                >
                  Website openen <ArrowUpRight size={14} />
                </a>
              </div>
              <details className="favorite-editor">
                <summary>Bewerken</summary>
                <div className="field-grid favorite-fields">
                  <label>
                    <span>Naam</span>
                    <input
                      name={`favoriteName-${favorite.id}`}
                      defaultValue={favorite.name}
                      onBlur={(event) =>
                        event.target.value !== favorite.name &&
                        perform(
                          () =>
                            api.updateFavorite(favorite.id, {
                              name: event.target.value,
                            }),
                          "Favoriet bijgewerkt",
                        )
                      }
                    />
                  </label>
                  <label>
                    <span>Map (categorie)</span>
                    <select
                      name={`favoriteCategory-${favorite.id}`}
                      value={favorite.categoryId ?? ""}
                      onChange={(event) =>
                        perform(
                          () =>
                            api.updateFavorite(favorite.id, {
                              categoryId: event.target.value || null,
                            }),
                          "Categorie van favoriet bijgewerkt",
                        )
                      }
                    >
                      <option value="">Zonder categorie</option>
                      {data.categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Volgorde</span>
                    <input
                      name={`favoriteOrder-${favorite.id}`}
                      type="number"
                      min="0"
                      defaultValue={favorite.sortOrder}
                      onBlur={(event) =>
                        Number(event.target.value) !== favorite.sortOrder &&
                        perform(
                          () =>
                            api.updateFavorite(favorite.id, {
                              sortOrder: Number(event.target.value),
                            }),
                          "Volgorde van favoriet bijgewerkt",
                        )
                      }
                    />
                  </label>
                  <label className="wide">
                    <span>URL</span>
                    <input
                      name={`favoriteUrl-${favorite.id}`}
                      type="url"
                      defaultValue={favorite.url}
                      onBlur={(event) =>
                        event.target.value !== favorite.url &&
                        perform(
                          () =>
                            api.updateFavorite(favorite.id, {
                              url: event.target.value,
                            }),
                          "URL van favoriet bijgewerkt",
                        )
                      }
                    />
                  </label>
                  <label className="wide">
                    <span>Eigen pictogram-URL (optioneel)</span>
                    <input
                      name={`favoriteIcon-${favorite.id}`}
                      type="url"
                      defaultValue={favorite.icon ?? ""}
                      placeholder="Wordt automatisch van de website geladen"
                      onBlur={(event) => {
                        const value = event.target.value.trim();
                        if (value !== (favorite.icon ?? ""))
                          perform(
                            () =>
                              api.updateFavorite(favorite.id, {
                                icon: value || null,
                              }),
                            "Pictogram van favoriet bijgewerkt",
                          );
                      }}
                    />
                  </label>
                </div>
              </details>
            </article>
          )}
        />
      )}
    </>
  );
}
