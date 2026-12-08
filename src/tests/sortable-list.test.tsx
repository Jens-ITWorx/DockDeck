// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SortableList } from "../client/components/SortableList";
import {
  isSortableDropTarget,
  reorderWithinSlots,
  sortOrderForPosition,
} from "../client/sortable-order";

interface Item {
  id: string;
  name: string;
}

const items: Item[] = [
  { id: "alpha", name: "Alpha" },
  { id: "beta", name: "Beta" },
  { id: "gamma", name: "Gamma" },
];

afterEach(cleanup);

describe("SortableList", () => {
  it("supports keyboard order changes with explicit move buttons", async () => {
    const onReorder = vi.fn().mockResolvedValue(true);
    render(
      <SortableList
        items={items}
        label="Testitems"
        className="test-list"
        getItemLabel={(item) => item.name}
        onReorder={onReorder}
        renderItem={(item, _index, controls) => (
          <article>
            <span>{item.name}</span>
            {controls.dragHandle}
            {controls.moveUpButton}
            {controls.moveDownButton}
          </article>
        )}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Gamma omhoog verplaatsen" }),
    );

    await waitFor(() => expect(onReorder).toHaveBeenCalledOnce());
    expect(onReorder.mock.calls[0]![0].map((item: Item) => item.id)).toEqual([
      "alpha",
      "gamma",
      "beta",
    ]);
  });

  it("keeps the drag handle separate from a linked item surface", () => {
    render(
      <SortableList
        items={items}
        label="Testitems"
        className="test-list"
        getItemLabel={(item) => item.name}
        onReorder={() => undefined}
        renderItem={(item, _index, controls) => (
          <article>
            <a href={`/${item.id}`}>{item.name}</a>
            {controls.dragHandle}
            {controls.moveUpButton}
            {controls.moveDownButton}
          </article>
        )}
      />,
    );

    const handle = screen.getByRole("button", {
      name: /Sleep Alpha/,
    });
    expect(handle.closest("a")).toBeNull();
  });

  it("keeps non-sortable items in their original slots", () => {
    const completeOrder = [
      { id: "hidden-a", name: "Hidden A" },
      { id: "shown-a", name: "Shown A" },
      { id: "shown-b", name: "Shown B" },
      { id: "hidden-b", name: "Hidden B" },
    ];

    expect(
      reorderWithinSlots(
        completeOrder,
        ["shown-a", "shown-b"],
        [completeOrder[2]!, completeOrder[1]!],
      ).map((item) => item.id),
    ).toEqual(["hidden-a", "shown-b", "shown-a", "hidden-b"]);
  });

  it("rejects drop targets owned by another sortable list", () => {
    const sourceList = document.createElement("div");
    sourceList.className = "sortable-list";
    const nestedList = document.createElement("div");
    nestedList.className = "sortable-list";
    const nestedItem = document.createElement("div");
    nestedItem.dataset.sortableId = "other-list-item";
    nestedList.append(nestedItem);
    sourceList.append(nestedList);

    expect(isSortableDropTarget(nestedItem, sourceList)).toBe(false);
    expect(isSortableDropTarget(nestedItem, nestedList)).toBe(true);
  });

  it("assigns unique bounded sort orders through the API limit", () => {
    const orders = Array.from({ length: 10_001 }, (_, index) =>
      sortOrderForPosition(index, 10_001),
    );

    expect(orders[0]).toBe(0);
    expect(orders.at(-1)).toBe(10_000);
    expect(new Set(orders).size).toBe(10_001);
    expect(() => sortOrderForPosition(0, 10_002)).toThrow(RangeError);
  });
});
