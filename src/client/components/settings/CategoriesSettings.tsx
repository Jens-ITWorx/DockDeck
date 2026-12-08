import { Plus, Sparkles, Trash2 } from "lucide-react";
import { type FormEvent } from "react";
import type { DashboardPayload } from "../../../shared/contracts";
import { sortByPosition } from "../../../shared/domain";
import { api } from "../../api";
import { persistSortOrder } from "../../persist-sort-order";
import {
  categoryIconOptions,
  nextAvailableCategoryIcon,
} from "../../categoryIcons";
import type { Performer } from "./SettingsShared";
import { SectionHeader } from "./SettingsShared";
import { CategoryIcon } from "../CategoryIcon";
import { SortableList } from "../SortableList";

export function CategoriesSettings({
  data,
  perform,
}: {
  data: DashboardPayload;
  perform: Performer;
}) {
  const itemCount = (categoryId: string) =>
    data.apps.filter((app) => app.categoryId === categoryId).length +
    data.favorites.filter((favorite) => favorite.categoryId === categoryId)
      .length;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    perform(
      () =>
        api.createCategory({
          name: String(formData.get("name")),
          icon: nextAvailableCategoryIcon(
            data.categories.map((category) => category.icon),
          ),
          sortOrder: data.categories.length * 10,
        }),
      "Categorie aangemaakt",
    ).then((saved) => saved && form.reset());
  };
  return (
    <>
      <SectionHeader
        eyebrow="ORGANISATIE"
        title="Categorieën"
        copy="Maak rustige, gerichte verzamelingen. Sleep categorieën om de volgorde op je dashboard en in de favorietenbalk aan te passen. De knoppen omhoog en omlaag blijven bruikbaar met het toetsenbord."
      />
      <div className="category-organizer">
        <span className="studio-mark" aria-hidden="true">
          <Sparkles size={18} />
        </span>
        <span>
          <strong>Slim indelen op servicetype</strong>
          <small>
            Herkent onder meer media, downloads, monitoring, databases en
            beheerapps. Onbekende containers en favorieten blijven ongewijzigd.
          </small>
        </span>
        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            if (
              !window.confirm(
                "Bekende containers opnieuw indelen? Onbekende apps en favorieten blijven ongewijzigd.",
              )
            )
              return;
            void perform(
              () => api.organizeCategories(),
              "Bekende containers zijn opnieuw ingedeeld",
            );
          }}
        >
          <Sparkles size={16} /> Slim herindelen
        </button>
      </div>
      <form className="create-row" onSubmit={submit}>
        <input
          name="name"
          required
          placeholder="Naam van nieuwe categorie"
          aria-label="Naam van nieuwe categorie"
        />
        <button className="primary-button" type="submit">
          <Plus size={17} /> Aanmaken
        </button>
      </form>
      <SortableList
        items={sortByPosition(data.categories)}
        label="Categorieënvolgorde"
        className="management-list compact-list category-card-grid"
        emptyMessage="Maak een categorie aan om je dashboard en favorietenmappen te ordenen."
        orientation="grid"
        getItemLabel={(category) => category.name}
        onReorder={(items) =>
          perform(
            () => persistSortOrder("category", items),
            "Categorievolgorde bijgewerkt",
          )
        }
        renderItem={(category, index, controls) => (
          <article className="management-card row-card">
            <div className="sortable-card-tools category-sort-tools">
              {controls.dragHandle}
              {controls.moveUpButton}
              {controls.moveDownButton}
            </div>
            <span className="category-icon-preview" aria-hidden="true">
              <CategoryIcon name={category.icon} size={21} />
            </span>
            <span className="category-item-count">
              {itemCount(category.id)}{" "}
              {itemCount(category.id) === 1 ? "item" : "items"}
            </span>
            <label className="grow">
              <span>Naam</span>
              <input
                name={`categoryName-${category.id}`}
                defaultValue={category.name}
                onBlur={(event) =>
                  event.target.value !== category.name &&
                  perform(
                    () =>
                      api.updateCategory(category.id, {
                        name: event.target.value,
                      }),
                    "Categorie hernoemd",
                  )
                }
              />
            </label>
            <label className="icon-field">
              <span>Pictogram</span>
              <select
                name={`categoryIcon-${category.id}`}
                value={category.icon}
                onChange={(event) =>
                  perform(
                    () =>
                      api.updateCategory(category.id, {
                        icon: event.target.value,
                      }),
                    "Pictogram van categorie bijgewerkt",
                  )
                }
              >
                {!categoryIconOptions.some(
                  (option) => option.id === category.icon,
                ) && <option value={category.icon}>Aangepast</option>}
                {categoryIconOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="small-field">
              <span>Volgorde</span>
              <input
                name={`categoryOrder-${category.id}`}
                type="number"
                min="0"
                defaultValue={category.sortOrder}
                onBlur={(event) =>
                  Number(event.target.value) !== category.sortOrder &&
                  perform(
                    () =>
                      api.updateCategory(category.id, {
                        sortOrder: Number(event.target.value),
                      }),
                    "Volgorde van categorie bijgewerkt",
                  )
                }
              />
            </label>
            <button
              type="button"
              className="danger-icon"
              onClick={() =>
                perform(
                  () => api.deleteCategory(category.id),
                  "Categorie verwijderd",
                )
              }
              aria-label={`${category.name} verwijderen`}
            >
              <Trash2 size={17} />
            </button>
            <span
              className="category-position"
              aria-label={`Positie ${index + 1}`}
            >
              {String(index + 1).padStart(2, "0")}
            </span>
          </article>
        )}
      />
    </>
  );
}
