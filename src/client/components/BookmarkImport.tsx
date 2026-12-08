import { useMemo, useRef, useState, type DragEvent } from "react";
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  CircleCheck,
  CircleX,
  FileUp,
  Folder,
  ShieldCheck,
  Upload,
} from "lucide-react";
import type { Category, Favorite } from "../../shared/contracts";
import { api } from "../api";
import { nextAvailableCategoryIcon } from "../categoryIcons";
import {
  MAX_BOOKMARK_FILE_BYTES,
  normalizeBookmarkUrl,
  parseBookmarkHtml,
  type ParsedBookmark,
} from "../bookmark-import";

type ImportStatus = "ready" | "duplicate" | "error" | "imported";

interface ImportRow extends ParsedBookmark {
  status: ImportStatus;
  statusMessage: string;
}

type Performer = (
  action: () => Promise<unknown>,
  message: string,
) => Promise<boolean>;

interface Props {
  categories: Category[];
  favorites: Favorite[];
  perform: Performer;
}

function categoryKey(name: string): string {
  return name.trim().toLocaleLowerCase("nl");
}

function lastSortOrder(items: readonly { sortOrder: number }[]): number {
  return items.reduce((maximum, item) => Math.max(maximum, item.sortOrder), 0);
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Deze bladwijzer kon niet worden opgeslagen.";
}

export function BookmarkImport({ categories, favorites, perform }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [applying, setApplying] = useState(false);

  const counts = useMemo(
    () =>
      rows.reduce(
        (total, row) => ({ ...total, [row.status]: total[row.status] + 1 }),
        { ready: 0, duplicate: 0, error: 0, imported: 0 },
      ),
    [rows],
  );

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setRows([]);
    setWarnings([]);
    setParseError(null);

    if (file.size > MAX_BOOKMARK_FILE_BYTES) {
      setParseError("Het bladwijzerbestand mag maximaal 2 MB groot zijn.");
      return;
    }

    try {
      const parsed = parseBookmarkHtml(await file.text());
      const knownCategories = new Map(
        categories.map((category) => [categoryKey(category.name), category]),
      );
      const existingByUrl = new Map<string, string>();
      for (const favorite of favorites) {
        try {
          existingByUrl.set(
            normalizeBookmarkUrl(favorite.url).key,
            favorite.name,
          );
        } catch {
          // Existing favorites are validated by the API; skip unexpected legacy values.
        }
      }

      const seenUrls = new Set<string>();
      const previewRows = parsed.bookmarks.map<ImportRow>((bookmark) => {
        if (bookmark.error || !bookmark.normalizedUrl || !bookmark.url) {
          return {
            ...bookmark,
            status: "error",
            statusMessage: bookmark.error ?? "De bladwijzer is ongeldig.",
          };
        }

        const existingName = existingByUrl.get(bookmark.normalizedUrl);
        if (existingName) {
          return {
            ...bookmark,
            status: "duplicate",
            statusMessage: `Deze URL bestaat al als ${existingName}.`,
          };
        }
        if (seenUrls.has(bookmark.normalizedUrl)) {
          return {
            ...bookmark,
            status: "duplicate",
            statusMessage: "Deze URL staat al eerder in dit bestand.",
          };
        }
        seenUrls.add(bookmark.normalizedUrl);

        const categoryExists =
          bookmark.categoryName !== null &&
          knownCategories.has(categoryKey(bookmark.categoryName));
        return {
          ...bookmark,
          status: "ready",
          statusMessage: bookmark.categoryName
            ? categoryExists
              ? `Map: ${knownCategories.get(categoryKey(bookmark.categoryName))!.name}`
              : `Nieuwe map: ${bookmark.categoryName}`
            : "Zonder map",
        };
      });

      setRows(previewRows);
      setWarnings(parsed.warnings);
      if (previewRows.length === 0) {
        setParseError(
          "In dit bestand zijn geen Netscape-bladwijzers gevonden.",
        );
      }
    } catch (error) {
      setParseError(errorMessage(error));
    }
  };

  const applyImport = async () => {
    const readyRows = rows.filter((row) => row.status === "ready");
    if (readyRows.length === 0 || applying) return;
    setApplying(true);
    try {
      await perform(async () => {
        const categoryIds = new Map<string, string>();
        const categoryErrors = new Map<string, string>();
        let favoriteSortOrder = lastSortOrder(favorites);
        const favoriteSlots = Math.max(0, 10_000 - favoriteSortOrder);
        const rowsWithOrder = readyRows.slice(0, favoriteSlots);
        const outcomes = new Map<string, ImportRow>();
        for (const row of readyRows.slice(favoriteSlots)) {
          outcomes.set(row.id, {
            ...row,
            status: "error",
            statusMessage: "Er is geen ruimte meer voor een favorietvolgorde.",
          });
        }
        for (const category of categories) {
          categoryIds.set(categoryKey(category.name), category.id);
        }

        const categoryNames = [
          ...new Set(
            rowsWithOrder
              .map((row) => row.categoryName)
              .filter((name): name is string => Boolean(name)),
          ),
        ];
        const usedIcons = categories.map((category) => category.icon);
        let categorySortOrder = lastSortOrder(categories);

        for (const name of categoryNames) {
          const key = categoryKey(name);
          if (categoryIds.has(key)) continue;
          categorySortOrder += 1;
          if (categorySortOrder > 10_000) {
            categoryErrors.set(
              key,
              "Er is geen ruimte meer voor een nieuwe map.",
            );
            continue;
          }
          const icon = nextAvailableCategoryIcon(usedIcons);
          usedIcons.push(icon);
          try {
            const category = await api.createCategory({
              name,
              icon,
              sortOrder: categorySortOrder,
            });
            categoryIds.set(key, category.id);
          } catch (error) {
            categoryErrors.set(key, errorMessage(error));
          }
        }

        for (const row of rowsWithOrder) {
          const key = row.categoryName ? categoryKey(row.categoryName) : null;
          if (key && categoryErrors.has(key)) {
            outcomes.set(row.id, {
              ...row,
              status: "error",
              statusMessage: `Map niet aangemaakt: ${categoryErrors.get(key)}`,
            });
            continue;
          }
          favoriteSortOrder += 1;
          try {
            await api.createFavorite({
              name: row.title,
              url: row.url!,
              icon: null,
              categoryId: key ? (categoryIds.get(key) ?? null) : null,
              sortOrder: favoriteSortOrder,
            });
            outcomes.set(row.id, {
              ...row,
              status: "imported",
              statusMessage: "Geïmporteerd",
            });
          } catch (error) {
            outcomes.set(row.id, {
              ...row,
              status: "error",
              statusMessage: errorMessage(error),
            });
          }
        }

        setRows((current) => current.map((row) => outcomes.get(row.id) ?? row));
      }, "Bladwijzerimport afgerond");
    } finally {
      setApplying(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    void readFile(event.dataTransfer.files[0]);
  };

  const clearPreview = () => {
    setFileName(null);
    setRows([]);
    setWarnings([]);
    setParseError(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <>
      <header className="settings-heading">
        <p className="eyebrow">FAVORIETEN EN LINKS</p>
        <h2>Bladwijzers importeren</h2>
        <p>
          Importeer een Netscape Bookmark HTML-export. Mappen worden categorieën
          en bladwijzers worden favorieten. Bekijk eerst wat wordt toegevoegd.
        </p>
      </header>

      <div className="bookmark-privacy-note">
        <ShieldCheck size={19} />
        <span>
          <strong>Het bestand blijft in deze browser</strong>
          <small>
            DockDeck bezoekt, controleert of crawlt de geïmporteerde URL’s niet.
            Cookies, geschiedenis en wachtwoorden worden niet ingelezen.
          </small>
        </span>
      </div>

      <section
        className={`bookmark-upload ${dragging ? "is-dragging" : ""}`}
        aria-label="Bladwijzerbestand uploaden"
        onDragEnter={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          if (
            !event.currentTarget.contains(event.relatedTarget as Node | null)
          ) {
            setDragging(false);
          }
        }}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          className="bookmark-file-input"
          type="file"
          accept=".html,.htm,text/html,application/xhtml+xml"
          aria-label="Netscape Bookmark HTML-bestand kiezen"
          onChange={(event) => {
            void readFile(event.currentTarget.files?.[0]);
            event.currentTarget.value = "";
          }}
        />
        <span className="bookmark-upload-icon">
          <FileUp size={23} />
        </span>
        <strong>{fileName ?? "Kies een bookmarkbestand"}</strong>
        <span>
          Sleep het Netscape HTML-bestand hierheen of blader naar een bestand
        </span>
        <small>HTML · maximaal 2 MB · tot 500 bladwijzers</small>
        <button
          className="secondary-button"
          type="button"
          onClick={() => inputRef.current?.click()}
        >
          <Upload size={16} /> Bestand kiezen
        </button>
      </section>

      {parseError && (
        <p className="bookmark-import-message error" role="alert">
          <CircleX size={16} /> {parseError}
        </p>
      )}
      {warnings.map((warning) => (
        <p
          className="bookmark-import-message warning"
          role="status"
          key={warning}
        >
          <AlertCircle size={16} /> {warning}
        </p>
      ))}

      {rows.length > 0 && (
        <section
          className="bookmark-preview"
          aria-labelledby="bookmark-preview-title"
        >
          <header>
            <div>
              <p className="eyebrow">VOORBEELD</p>
              <h3 id="bookmark-preview-title">Controleer de import</h3>
              <p>
                Bestaande favorieten blijven behouden. Dubbelen en ongeldige
                items worden overgeslagen.
              </p>
            </div>
            <button
              type="button"
              className="secondary-button"
              onClick={clearPreview}
              disabled={applying}
            >
              Ander bestand kiezen
            </button>
          </header>

          <div className="bookmark-import-summary" aria-label="Importoverzicht">
            <span>
              <Check size={15} /> {counts.ready} klaar
            </span>
            <span>
              <AlertCircle size={15} /> {counts.duplicate} dubbelen
            </span>
            <span>
              <CircleX size={15} /> {counts.error} fouten
            </span>
            <span>
              <CircleCheck size={15} /> {counts.imported} toegevoegd
            </span>
          </div>

          <ol
            className="bookmark-preview-list"
            aria-label="Bladwijzers in de preview"
          >
            {rows.map((row) => (
              <li className={`bookmark-preview-row ${row.status}`} key={row.id}>
                <span className="bookmark-row-icon" aria-hidden="true">
                  {row.categoryName ? (
                    <Folder size={16} />
                  ) : (
                    <BookmarkPlus size={16} />
                  )}
                </span>
                <span className="bookmark-row-copy">
                  <strong>{row.title || "Zonder titel"}</strong>
                  {row.status === "error" ? (
                    <small>{row.statusMessage}</small>
                  ) : (
                    <>
                      <code>{row.url}</code>
                      <small>{row.statusMessage}</small>
                    </>
                  )}
                </span>
                <span className={`bookmark-row-status ${row.status}`}>
                  {row.status === "ready"
                    ? "Klaar"
                    : row.status === "duplicate"
                      ? "Dubbel"
                      : row.status === "imported"
                        ? "Toegevoegd"
                        : "Fout"}
                </span>
              </li>
            ))}
          </ol>

          <footer className="bookmark-preview-footer">
            <span>
              {counts.ready > 0
                ? `${counts.ready} favorieten worden toegevoegd na bevestiging.`
                : "Er staan geen nieuwe geldige favorieten klaar."}
            </span>
            <button
              className="primary-button"
              type="button"
              onClick={() => void applyImport()}
              disabled={counts.ready === 0 || applying}
            >
              <Check size={16} />
              {applying
                ? "Importeren…"
                : `${counts.ready} favorieten toevoegen`}
            </button>
          </footer>
        </section>
      )}
    </>
  );
}
