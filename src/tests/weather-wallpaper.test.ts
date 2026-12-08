import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WallpaperStore } from "../server/wallpaper.js";
import { WeatherService } from "../server/weather.js";

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});

describe("WeatherService", () => {
  it("returns and caches current Mol weather from Open-Meteo", async () => {
    const fetcher = vi.fn(async () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            current: {
              temperature_2m: 22.6,
              weather_code: 2,
              is_day: 1,
              time: "2026-07-22T14:30",
            },
          }),
          { status: 200 },
        ),
      ),
    );
    const weather = new WeatherService(fetcher as typeof fetch);

    const first = await weather.current("Mol", 51.191, 5.116);
    const second = await weather.current("Mol", 51.191, 5.116);

    expect(first).toMatchObject({
      location: "Mol",
      temperatureC: 22.6,
      weatherCode: 2,
      isDay: true,
      summary: "Bewolkt",
    });
    expect(second).toEqual(first);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe("WallpaperStore", () => {
  it("validates, stores, reads and removes a local wallpaper", () => {
    const directory = mkdtempSync(join(tmpdir(), "dockdeck-wallpaper-"));
    temporaryDirectories.push(directory);
    const store = new WallpaperStore(directory);
    const png = Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      Buffer.from("test-image"),
    ]);

    expect(store.save(png).url).toMatch(/^\/api\/wallpaper\?v=/);
    expect(store.read()).toMatchObject({ contentType: "image/png", body: png });
    store.remove();
    expect(store.describe()).toBeNull();
  });

  it("rejects unsupported content", () => {
    const directory = mkdtempSync(join(tmpdir(), "dockdeck-wallpaper-"));
    temporaryDirectories.push(directory);
    expect(() =>
      new WallpaperStore(directory).save(Buffer.from("text")),
    ).toThrow(/PNG-, JPEG- of WebP/);
  });
});
