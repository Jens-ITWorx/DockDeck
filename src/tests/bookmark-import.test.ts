import { describe, expect, it } from "vitest";
import {
  MAX_BOOKMARKS,
  MAX_BOOKMARK_FILE_BYTES,
  MAX_BOOKMARK_FOLDER_DEPTH,
  MAX_BOOKMARK_NODES,
  normalizeBookmarkUrl,
  parseBookmarkHtml,
} from "../client/bookmark-import";

describe("Netscape bookmark HTML import parser", () => {
  it("reads folder paths, decodes entities, and canonicalizes safe HTTP URLs", () => {
    const parsed = parseBookmarkHtml(`
      <!DOCTYPE NETSCAPE-Bookmark-file-1>
      <DL><p>
        <DT><H3>Werk &amp; Thuis</H3>
        <DL><p>
          <DT><A HREF="https://EXAMPLE.com:443/docs?q=a&amp;x=b#top">Docs &amp; API</A>
        </DL><p>
      </DL>
    `);

    expect(parsed.bookmarks).toEqual([
      expect.objectContaining({
        title: "Docs & API",
        url: "https://example.com/docs?q=a&x=b#top",
        normalizedUrl: "https://example.com/docs?q=a&x=b",
        folderPath: ["Werk & Thuis"],
        categoryName: "Werk & Thuis",
        error: null,
      }),
    ]);
    expect(parsed.warnings).toEqual([]);
  });

  it("normalizes host casing, default ports, and fragments for duplicate checks", () => {
    const first = normalizeBookmarkUrl("https://EXAMPLE.com:443/docs#overview");
    const second = normalizeBookmarkUrl("https://example.com/docs#details");

    expect(first.url).toBe("https://example.com/docs#overview");
    expect(first.key).toBe(second.key);
  });

  it("requires the Netscape bookmark export signature", () => {
    expect(() =>
      parseBookmarkHtml(
        '<html><a href="https://example.com">History</a></html>',
      ),
    ).toThrow("geen Netscape Bookmark HTML-bestand");
  });

  it("ignores markup-looking text inside scripts and stops on incomplete tags", () => {
    const parsed = parseBookmarkHtml(
      `<!DOCTYPE NETSCAPE-Bookmark-file-1><script>"<A HREF='https://fake.example'>Fake</A>"</script><A HREF="https://real.example/">Real</A>`,
    );
    expect(parsed.bookmarks.map((bookmark) => bookmark.title)).toEqual([
      "Real",
    ]);

    expect(() =>
      parseBookmarkHtml(
        `<!DOCTYPE NETSCAPE-Bookmark-file-1>${"<".repeat(100_000)}`,
      ),
    ).not.toThrow();
  });

  it("reports malformed links, unsafe protocols, credentials, missing titles, and long URLs per item", () => {
    const parsed = parseBookmarkHtml(`
      <!DOCTYPE NETSCAPE-Bookmark-file-1>
      <DL>
        <A HREF="javascript:alert(1)">Unsafe</A>
        <A HREF="https://user:secret@example.com/">Credentials</A>
        <A HREF="https://missing-close.example/">No close
        <A HREF="https://good.example/">  </A>
        <A HREF="https://long.example/${"x".repeat(2_050)}">Too long</A>
      </DL>
    `);

    expect(parsed.bookmarks).toHaveLength(5);
    expect(parsed.bookmarks.map((bookmark) => bookmark.error)).toEqual([
      "Alleen HTTP- en HTTPS-bladwijzers worden geïmporteerd.",
      "URL's met gebruikersgegevens worden overgeslagen.",
      "De bladwijzer-tag is niet correct afgesloten.",
      "De bladwijzer heeft geen titel.",
      "De URL is langer dan 2.048 tekens.",
    ]);
    expect(parsed.bookmarks.every((bookmark) => bookmark.url === null)).toBe(
      true,
    );
  });

  it("reports bookmarks nested beyond the supported folder depth", () => {
    const folders = Array.from(
      { length: MAX_BOOKMARK_FOLDER_DEPTH + 1 },
      (_, index) => `<H3>${String.fromCharCode(65 + index)}</H3><DL>`,
    ).join("");
    const closes = "</DL>".repeat(MAX_BOOKMARK_FOLDER_DEPTH + 1);
    const parsed = parseBookmarkHtml(
      `<!DOCTYPE NETSCAPE-Bookmark-file-1><DL>${folders}<A HREF="https://deep.example/">Deep</A>${closes}</DL>`,
    );

    expect(parsed.bookmarks[0]?.error).toBe(
      `De bladwijzermap is dieper dan ${MAX_BOOKMARK_FOLDER_DEPTH} niveaus.`,
    );
  });

  it("restores the parent folder after nested folders and keeps siblings separate", () => {
    const parsed = parseBookmarkHtml(`
      <!DOCTYPE NETSCAPE-Bookmark-file-1>
      <DL>
        <H3>Parent</H3><DL>
          <A HREF="https://parent.example/">Parent</A>
          <H3>Child</H3><DL><A HREF="https://child.example/">Child</A></DL>
          <H3>Sibling</H3><DL><A HREF="https://sibling.example/">Sibling</A></DL>
        </DL>
      </DL>
    `);

    expect(parsed.bookmarks.map((bookmark) => bookmark.folderPath)).toEqual([
      ["Parent"],
      ["Parent", "Child"],
      ["Parent", "Sibling"],
    ]);
    expect(parsed.bookmarks.every((bookmark) => bookmark.error === null)).toBe(
      true,
    );
  });

  it("keeps a valid parent stack intact after an over-depth folder is skipped", () => {
    const folders = Array.from(
      { length: MAX_BOOKMARK_FOLDER_DEPTH },
      (_, index) => `<H3>${String.fromCharCode(65 + index)}</H3><DL>`,
    ).join("");
    const closes = "</DL>".repeat(MAX_BOOKMARK_FOLDER_DEPTH);
    const parsed = parseBookmarkHtml(
      `<!DOCTYPE NETSCAPE-Bookmark-file-1><DL>${folders}<H3>Too deep</H3><DL><A HREF="https://deep.example/">Deep</A></DL><A HREF="https://parent.example/">Parent level</A>${closes}</DL>`,
    );

    expect(parsed.bookmarks[0]?.error).toBe(
      `De bladwijzermap is dieper dan ${MAX_BOOKMARK_FOLDER_DEPTH} niveaus.`,
    );
    expect(parsed.bookmarks[1]).toMatchObject({
      title: "Parent level",
      folderPath: ["A", "B", "C", "D", "E", "F", "G", "H"],
      error: null,
    });
  });

  it("rejects oversized files before scanning their contents", () => {
    expect(() =>
      parseBookmarkHtml("x".repeat(MAX_BOOKMARK_FILE_BYTES + 1)),
    ).toThrow("maximaal 2 MB");
  });

  it("caps malformed HTML nodes and bookmark counts", () => {
    const nodeLimited = parseBookmarkHtml(
      `<!DOCTYPE NETSCAPE-Bookmark-file-1>${"<!-- filler -->".repeat(MAX_BOOKMARK_NODES + 10)}`,
    );
    expect(nodeLimited.truncated).toBe(true);
    expect(nodeLimited.warnings[0]).toContain("te veel HTML-elementen");

    const entries = Array.from(
      { length: MAX_BOOKMARKS + 5 },
      (_, index) => `<A HREF="https://site${index}.example/">Site ${index}</A>`,
    ).join("");
    const limited = parseBookmarkHtml(
      `<!DOCTYPE NETSCAPE-Bookmark-file-1><DL>${entries}</DL>`,
    );
    expect(limited.bookmarks).toHaveLength(MAX_BOOKMARKS);
    expect(limited.truncated).toBe(true);
    expect(limited.warnings).toContain(
      `Maximaal ${MAX_BOOKMARKS} bladwijzers worden verwerkt.`,
    );
  });
});
