import { api } from "./api";
import { MAX_SORTABLE_ITEMS, sortOrderForPosition } from "./sortable-order";

export type SortableEntity = "app" | "category" | "favorite";

export async function persistSortOrder(
  entity: SortableEntity,
  items: readonly { id: string }[],
) {
  if (items.length > MAX_SORTABLE_ITEMS) {
    throw new RangeError(
      `Sortable order supports up to ${MAX_SORTABLE_ITEMS} items.`,
    );
  }
  const update =
    entity === "app"
      ? api.updateApp
      : entity === "category"
        ? api.updateCategory
        : api.updateFavorite;

  for (let start = 0; start < items.length; start += 8) {
    const batch = items.slice(start, start + 8);
    await Promise.all(
      batch.map((item, batchIndex) =>
        update(item.id, {
          sortOrder: sortOrderForPosition(start + batchIndex, items.length),
        }),
      ),
    );
  }
}
