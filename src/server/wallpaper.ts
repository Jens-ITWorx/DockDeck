import {
  mkdirSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { WallpaperDescriptor } from "../shared/contracts.js";

const variants = [
  { extension: "png", contentType: "image/png" },
  { extension: "jpg", contentType: "image/jpeg" },
  { extension: "webp", contentType: "image/webp" },
] as const;

export class WallpaperStore {
  constructor(private readonly directory: string) {}

  private existing() {
    for (const variant of variants) {
      const path = join(this.directory, `wallpaper.${variant.extension}`);
      try {
        const stat = statSync(path);
        return { ...variant, path, stat };
      } catch {
        // No file for this supported format.
      }
    }
    return null;
  }

  describe(): WallpaperDescriptor | null {
    const file = this.existing();
    if (!file) return null;
    return {
      url: `/api/wallpaper?v=${Math.floor(file.stat.mtimeMs)}`,
      updatedAt: file.stat.mtime.toISOString(),
    };
  }

  read() {
    const file = this.existing();
    return file
      ? { body: readFileSync(file.path), contentType: file.contentType }
      : null;
  }

  save(body: Buffer): WallpaperDescriptor {
    if (body.length === 0 || body.length > 8 * 1024 * 1024)
      throw new Error("Wallpaper moet tussen 1 byte en 8 MB groot zijn");
    const format = this.detect(body);
    if (!format)
      throw new Error("Gebruik een geldige PNG-, JPEG- of WebP-afbeelding");
    mkdirSync(this.directory, { recursive: true });
    this.remove();
    writeFileSync(join(this.directory, `wallpaper.${format.extension}`), body, {
      mode: 0o600,
    });
    return this.describe()!;
  }

  remove() {
    for (const variant of variants) {
      try {
        unlinkSync(join(this.directory, `wallpaper.${variant.extension}`));
      } catch {
        // Removing a missing variant is intentionally idempotent.
      }
    }
  }

  private detect(body: Buffer) {
    if (
      body.length >= 8 &&
      body.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    )
      return variants[0];
    if (
      body.length >= 3 &&
      body[0] === 0xff &&
      body[1] === 0xd8 &&
      body[2] === 0xff
    )
      return variants[1];
    if (
      body.length >= 12 &&
      body.toString("ascii", 0, 4) === "RIFF" &&
      body.toString("ascii", 8, 12) === "WEBP"
    )
      return variants[2];
    return null;
  }
}
