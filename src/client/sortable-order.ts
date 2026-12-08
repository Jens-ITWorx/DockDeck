export function reorderWithinSlots<T extends { id: string }>(
  completeOrder: readonly T[],
  movableIds: readonly string[],
  reorderedItems: readonly T[],
) {
  const movable = new Set(movableIds);
  let nextIndex = 0;
  return completeOrder.map((item) =>
    movable.has(item.id) ? (reorderedItems[nextIndex++] ?? item) : item,
  );
}

export function isSortableDropTarget(target: Element, list: Element) {
  return target.closest(".sortable-list") === list;
}

export const MAX_SORTABLE_ITEMS = 10_001;

export function sortOrderForPosition(index: number, itemCount: number) {
  if (
    !Number.isInteger(itemCount) ||
    itemCount < 1 ||
    itemCount > MAX_SORTABLE_ITEMS
  ) {
    throw new RangeError(
      `Sortable order supports between 1 and ${MAX_SORTABLE_ITEMS} items.`,
    );
  }
  if (!Number.isInteger(index) || index < 0 || index >= itemCount) {
    throw new RangeError("Sortable position is outside the item list.");
  }
  return itemCount === 1 ? 0 : Math.round((index * 10_000) / (itemCount - 1));
}
