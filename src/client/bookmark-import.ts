import { decodeHTML } from "entities";

export const MAX_BOOKMARK_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_BOOKMARKS = 500;
export const MAX_BOOKMARK_NODES = 20_000;
export const MAX_BOOKMARK_FOLDER_DEPTH = 8;
export const MAX_BOOKMARK_URL_LENGTH = 2_048;
export const MAX_BOOKMARK_TITLE_LENGTH = 80;
export const MAX_BOOKMARK_CATEGORY_LENGTH = 48;

export interface ParsedBookmark {
  id: string;
  title: string;
  url: string | null;
  normalizedUrl: string | null;
  folderPath: string[];
  categoryName: string | null;
  error: string | null;
}

export interface BookmarkParseResult {
  bookmarks: ParsedBookmark[];
  warnings: string[];
  truncated: boolean;
}

type HtmlToken =
  | { type: "text"; value: string }
  | {
      type: "tag";
      name: string;
      closing: boolean;
      selfClosing: boolean;
      attributes: Record<string, string>;
    };

interface TokenizeResult {
  tokens: HtmlToken[];
  truncated: boolean;
}

interface FolderFrame {
  name: string;
  invalid: boolean;
}

interface ListFrame {
  pushedFolder: boolean;
  invalidDepth: boolean;
}

interface ActiveText {
  kind: "bookmark" | "folder";
  chunks: string[];
  length: number;
  tooLong: boolean;
  href?: string;
  folderPath?: FolderFrame[];
  invalidFolder?: boolean;
}

function readTagEnd(source: string, start: number): number {
  let quote = "";
  for (let index = start; index < source.length; index += 1) {
    const character = source[index];
    if (quote) {
      if (character === quote) quote = "";
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === ">") {
      return index;
    }
  }
  return -1;
}

function parseAttributes(source: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  let index = 0;
  let count = 0;

  while (index < source.length && count < 256) {
    while (/\s/.test(source[index] ?? "")) index += 1;
    if (source[index] === "/") break;

    const nameStart = index;
    while (index < source.length && !/[\s=/>]/.test(source[index] ?? "")) {
      index += 1;
    }
    if (nameStart === index) {
      index += 1;
      continue;
    }

    const name = source.slice(nameStart, index).toLowerCase();
    while (/\s/.test(source[index] ?? "")) index += 1;
    let value = "";
    if (source[index] === "=") {
      index += 1;
      while (/\s/.test(source[index] ?? "")) index += 1;
      const quote = source[index] === '"' || source[index] === "'";
      if (quote) {
        const delimiter = source[index]!;
        index += 1;
        const valueStart = index;
        const closingQuote = source.indexOf(delimiter, index);
        if (closingQuote === -1) {
          value = source.slice(valueStart);
          index = source.length;
        } else {
          value = source.slice(valueStart, closingQuote);
          index = closingQuote + 1;
        }
      } else {
        const valueStart = index;
        while (index < source.length && !/[\s>]/.test(source[index] ?? "")) {
          index += 1;
        }
        value = source.slice(valueStart, index);
      }
    }

    if (!(name in attributes)) attributes[name] = decodeHTML(value);
    count += 1;
  }

  return attributes;
}

function findRawTextClosingTag(
  source: string,
  lowercaseSource: string,
  tagName: string,
  start: number,
): number {
  const closingPrefix = `</${tagName}`;
  let candidate = lowercaseSource.indexOf(closingPrefix, start);
  while (candidate !== -1) {
    const next = lowercaseSource[candidate + closingPrefix.length] ?? "";
    if (!next || /[\s/>]/.test(next)) return candidate;
    candidate = lowercaseSource.indexOf(closingPrefix, candidate + 2);
  }
  return source.length;
}

function tokenizeBookmarkHtml(source: string): TokenizeResult {
  const tokens: HtmlToken[] = [];
  const lowercaseSource = source.toLowerCase();
  let index = 0;
  let nodes = 0;
  let rawTextTag: string | null = null;

  while (index < source.length && nodes < MAX_BOOKMARK_NODES) {
    if (rawTextTag) {
      index = findRawTextClosingTag(source, lowercaseSource, rawTextTag, index);
      rawTextTag = null;
      if (index >= source.length) break;
    }

    if (source[index] !== "<") {
      const nextTag = source.indexOf("<", index);
      const end = nextTag === -1 ? source.length : nextTag;
      tokens.push({ type: "text", value: source.slice(index, end) });
      index = end;
      nodes += 1;
      continue;
    }

    if (source.startsWith("<!--", index)) {
      const commentEnd = source.indexOf("-->", index + 4);
      index = commentEnd === -1 ? source.length : commentEnd + 3;
      nodes += 1;
      continue;
    }

    const tagEnd = readTagEnd(source, index + 1);
    if (tagEnd === -1) {
      tokens.push({ type: "text", value: source.slice(index) });
      index = source.length;
      nodes += 1;
      break;
    }

    const contents = source.slice(index + 1, tagEnd);
    index = tagEnd + 1;
    nodes += 1;

    const trimmed = contents.trim();
    if (!trimmed || trimmed.startsWith("!") || trimmed.startsWith("?")) {
      continue;
    }

    const closing = trimmed.startsWith("/");
    const tagContents = closing ? trimmed.slice(1).trimStart() : trimmed;
    let nameEnd = 0;
    while (
      nameEnd < tagContents.length &&
      !/[\s/>]/.test(tagContents[nameEnd] ?? "")
    ) {
      nameEnd += 1;
    }
    if (nameEnd === 0) continue;

    const name = tagContents.slice(0, nameEnd).toLowerCase();
    const remainder = tagContents.slice(nameEnd);
    const selfClosing = !closing && /\/\s*$/.test(remainder);
    tokens.push({
      type: "tag",
      name,
      closing,
      selfClosing,
      attributes: closing ? {} : parseAttributes(remainder),
    });
    if (!closing && !selfClosing && (name === "script" || name === "style")) {
      rawTextTag = name;
    }
  }

  return {
    tokens,
    truncated: nodes >= MAX_BOOKMARK_NODES && index < source.length,
  };
}

export function normalizeBookmarkUrl(value: string): {
  url: string;
  key: string;
} {
  const trimmed = value.trim();
  if (!trimmed) throw new Error("De bladwijzer heeft geen URL.");
  if (trimmed.length > MAX_BOOKMARK_URL_LENGTH) {
    throw new Error("De URL is langer dan 2.048 tekens.");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("De URL is ongeldig.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Alleen HTTP- en HTTPS-bladwijzers worden geïmporteerd.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("URL's met gebruikersgegevens worden overgeslagen.");
  }
  if (parsed.href.length > MAX_BOOKMARK_URL_LENGTH) {
    throw new Error("De URL is langer dan 2.048 tekens.");
  }

  const duplicateCheck = new URL(parsed.href);
  duplicateCheck.hash = "";
  return { url: parsed.href, key: duplicateCheck.href };
}

function makeBookmark(
  id: number,
  active: ActiveText,
  malformed: boolean,
  folders: readonly FolderFrame[],
  hasOverflow: boolean,
): ParsedBookmark {
  const title = decodeHTML(active.chunks.join("")).trim();
  const folderPath = (active.folderPath ?? folders).map(
    (folder) => folder.name,
  );
  const categoryName = folderPath.length > 0 ? folderPath.join(" / ") : null;
  let url: string | null = null;
  let normalizedUrl: string | null = null;
  let error: string | null = null;

  if (malformed) error = "De bladwijzer-tag is niet correct afgesloten.";
  else if (active.tooLong)
    error = "De bladwijzertitel is langer dan 80 tekens.";
  else if (!title) error = "De bladwijzer heeft geen titel.";
  else if (title.length > MAX_BOOKMARK_TITLE_LENGTH) {
    error = "De bladwijzertitel is langer dan 80 tekens.";
  } else if (!active.href) error = "De bladwijzer heeft geen URL.";
  else {
    try {
      const normalized = normalizeBookmarkUrl(active.href);
      url = normalized.url;
      normalizedUrl = normalized.key;
    } catch (urlError) {
      error =
        urlError instanceof Error ? urlError.message : "De URL is ongeldig.";
    }
  }

  if (!error && hasOverflow) {
    error = `De bladwijzermap is dieper dan ${MAX_BOOKMARK_FOLDER_DEPTH} niveaus.`;
  }
  if (
    !error &&
    (active.folderPath ?? folders).some((folder) => folder.invalid)
  ) {
    error = "Een mapnaam is langer dan 80 tekens.";
  }
  if (
    !error &&
    categoryName &&
    categoryName.length > MAX_BOOKMARK_CATEGORY_LENGTH
  ) {
    error = "De volledige mapnaam is langer dan 48 tekens.";
  }

  return {
    id: `bookmark-${id}`,
    title: title.slice(0, MAX_BOOKMARK_TITLE_LENGTH),
    url: error ? null : url,
    normalizedUrl: error ? null : normalizedUrl,
    folderPath,
    categoryName: error ? null : categoryName,
    error,
  };
}

export function parseBookmarkHtml(source: string): BookmarkParseResult {
  if (source.length > MAX_BOOKMARK_FILE_BYTES) {
    throw new Error("Het bladwijzerbestand mag maximaal 2 MB groot zijn.");
  }
  if (
    !/<!doctype\s+netscape-bookmark-file-1(?:\s|>)/i.test(source.slice(0, 4096))
  ) {
    throw new Error("Dit is geen Netscape Bookmark HTML-bestand.");
  }

  const tokenized = tokenizeBookmarkHtml(source);
  const bookmarks: ParsedBookmark[] = [];
  const warnings: string[] = [];
  const folders: FolderFrame[] = [];
  const listFrames: ListFrame[] = [];
  let active: ActiveText | null = null;
  let pendingFolder: FolderFrame | null = null;
  let truncated = tokenized.truncated;

  const finishActive = (malformed: boolean) => {
    if (!active) return;
    if (active.kind === "folder") {
      const name = decodeHTML(active.chunks.join("")).trim();
      if (name) {
        pendingFolder = {
          name: name.slice(0, MAX_BOOKMARK_TITLE_LENGTH),
          invalid: active.tooLong || name.length > MAX_BOOKMARK_TITLE_LENGTH,
        };
      }
      active = null;
      return;
    }

    bookmarks.push(
      makeBookmark(
        bookmarks.length,
        active,
        malformed,
        active.folderPath ?? folders,
        listFrames.some((frame) => frame.invalidDepth) ||
          Boolean(active.invalidFolder),
      ),
    );
    active = null;
    if (bookmarks.length >= MAX_BOOKMARKS) truncated = true;
  };

  for (const token of tokenized.tokens) {
    if (bookmarks.length >= MAX_BOOKMARKS) break;
    if (token.type === "text") {
      if (active && active.length <= MAX_BOOKMARK_TITLE_LENGTH) {
        const remaining = MAX_BOOKMARK_TITLE_LENGTH + 1 - active.length;
        const chunk = token.value.slice(0, remaining);
        active.chunks.push(chunk);
        active.length += chunk.length;
        if (chunk.length < token.value.length) active.tooLong = true;
      } else if (active) {
        active.tooLong = true;
      }
      continue;
    }

    if (active) {
      if (
        token.closing &&
        token.name === (active.kind === "folder" ? "h3" : "a")
      ) {
        finishActive(false);
        continue;
      }
      if (
        !token.closing &&
        token.name === (active.kind === "folder" ? "h3" : "a")
      ) {
        finishActive(true);
      } else if (
        active.kind === "folder" &&
        token.name === "dl" &&
        !token.closing
      ) {
        finishActive(true);
      } else {
        continue;
      }
    }

    if (token.closing && token.name === "dl") {
      const frame = listFrames.pop();
      if (frame?.pushedFolder) folders.pop();
      pendingFolder = null;
      continue;
    }

    if (!token.closing && token.name === "dl" && !token.selfClosing) {
      let pushedFolder = false;
      let invalidDepth = false;
      if (pendingFolder) {
        if (folders.length >= MAX_BOOKMARK_FOLDER_DEPTH) {
          invalidDepth = true;
        } else {
          folders.push(pendingFolder);
          pushedFolder = true;
        }
      } else if (listFrames.length >= MAX_BOOKMARK_FOLDER_DEPTH + 1) {
        invalidDepth = true;
      }
      listFrames.push({ pushedFolder, invalidDepth });
      pendingFolder = null;
      continue;
    }

    if (token.closing) continue;
    if (token.name === "h3" && !token.selfClosing) {
      pendingFolder = null;
      active = {
        kind: "folder",
        chunks: [],
        length: 0,
        tooLong: false,
      };
      continue;
    }
    if (token.name === "a" && !token.selfClosing) {
      active = {
        kind: "bookmark",
        chunks: [],
        length: 0,
        tooLong: false,
        href: token.attributes.href,
        folderPath: [...folders],
        invalidFolder: folders.some((folder) => folder.invalid),
      };
    }
  }

  if (active?.kind === "bookmark" && bookmarks.length < MAX_BOOKMARKS) {
    finishActive(true);
  }
  if (tokenized.truncated) {
    warnings.push(
      "Het bestand bevat te veel HTML-elementen; de preview is afgekapt.",
    );
  }
  if (bookmarks.length >= MAX_BOOKMARKS) {
    warnings.push(`Maximaal ${MAX_BOOKMARKS} bladwijzers worden verwerkt.`);
  }

  return { bookmarks, warnings, truncated };
}
