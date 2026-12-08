// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Category, Favorite } from "../shared/contracts";
import { BookmarkImport } from "../client/components/BookmarkImport";
import { api } from "../client/api";

vi.mock("../client/api", () => ({
  api: {
    createCategory: vi.fn(),
    createFavorite: vi.fn(),
  },
}));

const existingFavorites: Favorite[] = [
  {
    id: "favorite-existing",
    name: "Existing docs",
    url: "https://example.com/#old",
    icon: null,
    categoryId: null,
    sortOrder: 0,
  },
];

const categories: Category[] = [];

const html = `
  <!DOCTYPE NETSCAPE-Bookmark-file-1>
  <DL><p>
    <DT><A HREF="https://EXAMPLE.com:443/#new">Duplicate link</A>
    <DT><H3>Work &amp; Tools</H3><DL><p>
      <DT><A HREF="https://docs.example.com/path?a=1&amp;b=2">Docs &amp; API</A>
      <DT><A HREF="https://DOCS.example.com:443/path?a=1&amp;b=2#top">Docs duplicate</A>
      <DT><A HREF="javascript:alert(1)">Unsafe link</A>
    </DL><p>
  </DL>
`;

function makeFile(source: string): File {
  const file = new File([source], "bookmarks.html", { type: "text/html" });
  Object.defineProperty(file, "text", {
    value: vi.fn().mockResolvedValue(source),
  });
  return file;
}

afterEach(cleanup);

beforeEach(() => {
  vi.mocked(api.createCategory).mockReset();
  vi.mocked(api.createFavorite).mockReset();
});

describe("BookmarkImport", () => {
  it("previews duplicates and errors without writing, then applies only valid new bookmarks", async () => {
    vi.mocked(api.createCategory).mockResolvedValue({
      id: "category-work",
      name: "Work & Tools",
      icon: "Layers3",
      sortOrder: 1,
    });
    vi.mocked(api.createFavorite).mockResolvedValue({
      id: "favorite-docs",
      name: "Docs & API",
      url: "https://docs.example.com/path?a=1&b=2",
      icon: null,
      categoryId: "category-work",
      sortOrder: 1,
    });
    const onChanged = vi.fn().mockResolvedValue(undefined);
    const perform = vi.fn(async (action: () => Promise<unknown>) => {
      await action();
      await onChanged();
      return true;
    });

    render(
      <BookmarkImport
        categories={categories}
        favorites={existingFavorites}
        perform={perform}
      />,
    );

    const fileInput = screen.getByLabelText(
      "Netscape Bookmark HTML-bestand kiezen",
    );
    fireEvent.change(fileInput, { target: { files: [makeFile(html)] } });

    await screen.findByText("Docs & API");
    expect(
      screen.getByText("Deze URL bestaat al als Existing docs."),
    ).toBeTruthy();
    expect(
      screen.getByText("Deze URL staat al eerder in dit bestand."),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Alleen HTTP- en HTTPS-bladwijzers worden geïmporteerd.",
      ),
    ).toBeTruthy();
    expect(api.createCategory).not.toHaveBeenCalled();
    expect(api.createFavorite).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: "1 favorieten toevoegen" }),
    );

    await waitFor(() => expect(api.createFavorite).toHaveBeenCalledOnce());
    expect(api.createCategory).toHaveBeenCalledWith({
      name: "Work & Tools",
      icon: expect.any(String),
      sortOrder: 1,
    });
    expect(api.createFavorite).toHaveBeenCalledWith({
      name: "Docs & API",
      url: "https://docs.example.com/path?a=1&b=2",
      icon: null,
      categoryId: "category-work",
      sortOrder: 1,
    });
    expect(onChanged).toHaveBeenCalledOnce();
    expect(await screen.findByText("Toegevoegd")).toBeTruthy();
  });

  it("refuses an oversized local file before reading it", async () => {
    const perform = vi.fn().mockResolvedValue(true);
    render(<BookmarkImport categories={[]} favorites={[]} perform={perform} />);
    const file = new File(["small"], "too-large.html", { type: "text/html" });
    Object.defineProperty(file, "size", { value: 2 * 1024 * 1024 + 1 });
    const readText = vi.fn();
    Object.defineProperty(file, "text", { value: readText });

    fireEvent.change(
      screen.getByLabelText("Netscape Bookmark HTML-bestand kiezen"),
      {
        target: { files: [file] },
      },
    );

    expect((await screen.findByRole("alert")).textContent).toContain(
      "maximaal 2 MB",
    );
    expect(readText).not.toHaveBeenCalled();
    expect(perform).not.toHaveBeenCalled();
  });
});
