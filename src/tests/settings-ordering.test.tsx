// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Category, DashboardPayload, Favorite } from "../shared/contracts";
import { api } from "../client/api";
import { CategoriesSettings } from "../client/components/settings/CategoriesSettings";
import { FavoritesSettings } from "../client/components/settings/FavoritesSettings";
import type { Performer } from "../client/components/settings/SettingsShared";

const categories: Category[] = [
  { id: "category-a", name: "Alpha", icon: "Layers3", sortOrder: 0 },
  { id: "category-b", name: "Beta", icon: "Layers3", sortOrder: 10 },
  { id: "category-c", name: "Gamma", icon: "Layers3", sortOrder: 20 },
];

const favorites: Favorite[] = [
  {
    id: "favorite-a",
    name: "Alpha favorite",
    url: "https://alpha.example",
    icon: null,
    categoryId: "category-a",
    sortOrder: 0,
  },
  {
    id: "favorite-b",
    name: "Beta favorite",
    url: "https://beta.example",
    icon: null,
    categoryId: "category-b",
    sortOrder: 10,
  },
  {
    id: "favorite-c",
    name: "Gamma favorite",
    url: "https://gamma.example",
    icon: null,
    categoryId: "category-c",
    sortOrder: 20,
  },
];

function payload(): DashboardPayload {
  return {
    apps: [],
    categories,
    favorites,
    preferences: {} as DashboardPayload["preferences"],
    integrations: [],
    widgetMetrics: {},
    widgetCapabilities: [],
    serverWidget: null,
    layoutPresets: [],
    profiles: [],
    wallpaper: null,
  };
}

const perform: Performer = async (action) => {
  await action();
  return true;
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("settings ordering", () => {
  it("persists accessible category ordering used by favorite folders", async () => {
    const updateCategory = vi
      .spyOn(api, "updateCategory")
      .mockImplementation(async (id, patch) => ({
        ...categories.find((category) => category.id === id)!,
        ...patch,
      }));

    render(<CategoriesSettings data={payload()} perform={perform} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Gamma omhoog verplaatsen" }),
    );

    await waitFor(() => expect(updateCategory).toHaveBeenCalledTimes(3));
    expect(updateCategory.mock.calls.map(([id]) => id)).toEqual([
      "category-a",
      "category-c",
      "category-b",
    ]);
    expect(
      updateCategory.mock.calls.map(([, patch]) => patch.sortOrder),
    ).toEqual([0, 5_000, 10_000]);
  });

  it("persists accessible favorite ordering", async () => {
    const updateFavorite = vi
      .spyOn(api, "updateFavorite")
      .mockImplementation(async (id, patch) => ({
        ...favorites.find((favorite) => favorite.id === id)!,
        ...patch,
      }));

    render(<FavoritesSettings data={payload()} perform={perform} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Gamma favorite omhoog verplaatsen" }),
    );

    await waitFor(() => expect(updateFavorite).toHaveBeenCalledTimes(3));
    expect(updateFavorite.mock.calls.map(([id]) => id)).toEqual([
      "favorite-a",
      "favorite-c",
      "favorite-b",
    ]);
    expect(
      updateFavorite.mock.calls.map(([, patch]) => patch.sortOrder),
    ).toEqual([0, 5_000, 10_000]);
  });
});
