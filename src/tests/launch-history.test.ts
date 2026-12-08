import { describe, expect, it } from "vitest";
import {
  LAUNCH_HISTORY_STORAGE_KEY,
  MAX_LAUNCH_COUNT,
  MAX_LAUNCH_HISTORY_ENTRIES,
  MAX_LAUNCH_ID_LENGTH,
  loadLaunchHistory,
  parseLaunchHistory,
  recordLaunchHistory,
  retainAvailableLaunches,
  saveLaunchHistory,
  selectLaunchHistory,
  type LaunchHistoryStorage,
} from "../client/launch-history";

const now = Date.now() - 10_000;

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  const storage: LaunchHistoryStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  return { storage, values };
}

describe("browser-local launch history", () => {
  it("stores only a launch identifier, timestamp, and bounded count", () => {
    const { storage, values } = memoryStorage();
    const entry = recordLaunchHistory([], "app:plex", now)[0]!;

    saveLaunchHistory(storage, [entry]);

    expect([...values.keys()]).toEqual([LAUNCH_HISTORY_STORAGE_KEY]);
    const persisted = JSON.parse(values.get(LAUNCH_HISTORY_STORAGE_KEY)!);
    expect(persisted).toEqual([
      { key: "app:plex", lastOpenedAt: now, count: 1 },
    ]);
    expect(Object.keys(persisted[0]).sort()).toEqual([
      "count",
      "key",
      "lastOpenedAt",
    ]);
    expect(loadLaunchHistory(storage)).toEqual([entry]);
  });

  it("rejects malformed, oversized, future-dated, and extra-field input", () => {
    const serialized = JSON.stringify([
      { key: "app:kept", lastOpenedAt: now, count: 2 },
      {
        key: "favorite:too-many",
        lastOpenedAt: now,
        count: Number.MAX_SAFE_INTEGER + 1,
      },
      {
        key: `app:${"x".repeat(MAX_LAUNCH_ID_LENGTH + 1)}`,
        lastOpenedAt: now,
        count: 1,
      },
      { key: "app:future", lastOpenedAt: Date.now() + 10 * 60_000, count: 1 },
      { key: "app:label-leak", lastOpenedAt: now, count: 1, name: "Plex" },
      {
        key: "favorite:high-count",
        lastOpenedAt: now,
        count: MAX_LAUNCH_COUNT + 500,
      },
    ]);

    expect(parseLaunchHistory(serialized)).toEqual([
      { key: "app:kept", lastOpenedAt: now, count: 2 },
      {
        key: "favorite:high-count",
        lastOpenedAt: now,
        count: MAX_LAUNCH_COUNT,
      },
    ]);
    expect(parseLaunchHistory("{")).toEqual([]);
    expect(parseLaunchHistory("x".repeat(64_001))).toEqual([]);
  });

  it("increments a bounded count and keeps a bounded newest-first history", () => {
    const saturated = recordLaunchHistory(
      [{ key: "app:popular", lastOpenedAt: now - 1, count: MAX_LAUNCH_COUNT }],
      "app:popular",
      now,
    );
    expect(saturated[0]).toEqual({
      key: "app:popular",
      lastOpenedAt: now,
      count: MAX_LAUNCH_COUNT,
    });

    let entries = saturated;
    for (let index = 0; index < MAX_LAUNCH_HISTORY_ENTRIES + 25; index += 1) {
      entries = recordLaunchHistory(
        entries,
        `favorite:item-${index}`,
        now + index,
      );
    }
    expect(entries).toHaveLength(MAX_LAUNCH_HISTORY_ENTRIES);
    expect(entries[0]?.key).toBe(
      `favorite:item-${MAX_LAUNCH_HISTORY_ENTRIES + 24}`,
    );
    expect(entries.at(-1)?.key).toBe("favorite:item-25");
  });

  it("ignores hidden or deleted targets and sorts Recent and Veel gebruikt separately", () => {
    const entries = [
      { key: "app:visible", lastOpenedAt: now - 30, count: 2 },
      { key: "favorite:current", lastOpenedAt: now - 20, count: 5 },
      { key: "app:hidden", lastOpenedAt: now - 10, count: 99 },
      { key: "favorite:deleted", lastOpenedAt: now, count: 40 },
    ] as const;
    const available = new Set(["app:visible", "favorite:current"]);

    expect(
      selectLaunchHistory(entries, available, "recent").map((item) => item.key),
    ).toEqual(["favorite:current", "app:visible"]);
    expect(
      selectLaunchHistory(entries, available, "most-used").map(
        (item) => item.key,
      ),
    ).toEqual(["favorite:current", "app:visible"]);
    expect(retainAvailableLaunches(entries, available)).toEqual(
      entries.slice(0, 2),
    );
  });

  it("clears browser history without retaining an empty record", () => {
    const { storage, values } = memoryStorage();
    saveLaunchHistory(storage, [
      { key: "favorite:google", lastOpenedAt: now, count: 1 },
    ]);

    saveLaunchHistory(storage, []);

    expect(values.has(LAUNCH_HISTORY_STORAGE_KEY)).toBe(false);
    expect(loadLaunchHistory(storage)).toEqual([]);
  });
});
