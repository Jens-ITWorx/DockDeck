export const LAUNCH_HISTORY_STORAGE_KEY = "dockdeck.launch-history.v1";
export const MAX_LAUNCH_HISTORY_ENTRIES = 200;
export const MAX_LAUNCH_COUNT = 9_999;
export const MAX_LAUNCH_ID_LENGTH = 160;

const MAX_SERIALIZED_LENGTH = 64_000;
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1_000;

export type LaunchKind = "app" | "favorite";
export type LaunchKey = `${LaunchKind}:${string}`;
export type LaunchHistoryMode = "recent" | "most-used";

export interface LaunchHistoryEntry {
  key: LaunchKey;
  lastOpenedAt: number;
  count: number;
}

export interface LaunchHistoryStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function makeLaunchKey(kind: LaunchKind, id: string): LaunchKey {
  return `${kind}:${id}`;
}

export function isLaunchKey(value: unknown): value is LaunchKey {
  if (typeof value !== "string") return false;
  const separator = value.indexOf(":");
  if (separator < 1) return false;

  const kind = value.slice(0, separator);
  const id = value.slice(separator + 1);
  return (
    (kind === "app" || kind === "favorite") &&
    id.length > 0 &&
    id.length <= MAX_LAUNCH_ID_LENGTH
  );
}

function isBoundedTimestamp(value: unknown, now: number): value is number {
  return (
    Number.isSafeInteger(value) &&
    typeof value === "number" &&
    value >= 0 &&
    value <= now + MAX_FUTURE_SKEW_MS
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyEntryFields(value: Record<string, unknown>) {
  const keys = Object.keys(value);
  return (
    keys.length === 3 &&
    keys.includes("key") &&
    keys.includes("lastOpenedAt") &&
    keys.includes("count")
  );
}

export function parseLaunchHistory(
  serialized: string | null,
  now = Date.now(),
): LaunchHistoryEntry[] {
  if (!serialized || serialized.length > MAX_SERIALIZED_LENGTH) return [];

  try {
    const parsed: unknown = JSON.parse(serialized);
    if (!Array.isArray(parsed)) return [];

    const entries = new Map<LaunchKey, LaunchHistoryEntry>();
    for (const item of parsed) {
      if (!isRecord(item) || !hasOnlyEntryFields(item)) continue;
      if (!isLaunchKey(item.key)) continue;
      if (!isBoundedTimestamp(item.lastOpenedAt, now)) continue;
      if (
        !Number.isSafeInteger(item.count) ||
        typeof item.count !== "number" ||
        item.count < 1
      ) {
        continue;
      }

      const entry: LaunchHistoryEntry = {
        key: item.key,
        lastOpenedAt: item.lastOpenedAt,
        count: Math.min(item.count, MAX_LAUNCH_COUNT),
      };
      const previous = entries.get(entry.key);
      if (!previous) {
        entries.set(entry.key, entry);
      } else if (entry.lastOpenedAt > previous.lastOpenedAt) {
        entries.set(entry.key, {
          ...entry,
          count: Math.max(previous.count, entry.count),
        });
      } else {
        entries.set(entry.key, {
          ...previous,
          count: Math.max(previous.count, entry.count),
        });
      }
    }

    return [...entries.values()]
      .sort((left, right) => right.lastOpenedAt - left.lastOpenedAt)
      .slice(0, MAX_LAUNCH_HISTORY_ENTRIES);
  } catch {
    return [];
  }
}

export function serializeLaunchHistory(entries: readonly LaunchHistoryEntry[]) {
  const now = Date.now();
  return JSON.stringify(
    entries
      .filter(
        (entry) =>
          isLaunchKey(entry.key) &&
          isBoundedTimestamp(entry.lastOpenedAt, now) &&
          Number.isSafeInteger(entry.count) &&
          entry.count >= 1,
      )
      .slice(0, MAX_LAUNCH_HISTORY_ENTRIES)
      .map(({ key, lastOpenedAt, count }) => ({
        key,
        lastOpenedAt,
        count: Math.min(Math.max(1, count), MAX_LAUNCH_COUNT),
      })),
  );
}

export function loadLaunchHistory(storage: LaunchHistoryStorage) {
  try {
    return parseLaunchHistory(storage.getItem(LAUNCH_HISTORY_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function saveLaunchHistory(
  storage: LaunchHistoryStorage,
  entries: readonly LaunchHistoryEntry[],
) {
  try {
    if (entries.length === 0) {
      storage.removeItem(LAUNCH_HISTORY_STORAGE_KEY);
      return;
    }
    storage.setItem(
      LAUNCH_HISTORY_STORAGE_KEY,
      serializeLaunchHistory(entries),
    );
  } catch {
    // Launch history is a best-effort browser convenience.
  }
}

export function recordLaunchHistory(
  entries: readonly LaunchHistoryEntry[],
  key: string,
  lastOpenedAt = Date.now(),
): LaunchHistoryEntry[] {
  const now = Date.now();
  if (!isLaunchKey(key) || !isBoundedTimestamp(lastOpenedAt, now)) {
    return [...entries];
  }

  const existing = entries.find((entry) => entry.key === key);
  const existingCount =
    existing && Number.isSafeInteger(existing.count) && existing.count > 0
      ? Math.min(existing.count, MAX_LAUNCH_COUNT)
      : 0;
  return [
    {
      key,
      lastOpenedAt,
      count: Math.min(existingCount + 1, MAX_LAUNCH_COUNT),
    },
    ...entries.filter((entry) => entry.key !== key),
  ].slice(0, MAX_LAUNCH_HISTORY_ENTRIES);
}

export function retainAvailableLaunches(
  entries: readonly LaunchHistoryEntry[],
  availableKeys: ReadonlySet<string>,
) {
  return entries.filter((entry) => availableKeys.has(entry.key));
}

export function selectLaunchHistory(
  entries: readonly LaunchHistoryEntry[],
  availableKeys: ReadonlySet<string>,
  mode: LaunchHistoryMode,
  limit = 6,
) {
  const indexed = entries
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => availableKeys.has(entry.key));

  indexed.sort((left, right) => {
    if (mode === "most-used" && left.entry.count !== right.entry.count) {
      return right.entry.count - left.entry.count;
    }
    if (left.entry.lastOpenedAt !== right.entry.lastOpenedAt) {
      return right.entry.lastOpenedAt - left.entry.lastOpenedAt;
    }
    return left.index - right.index;
  });

  return indexed.slice(0, Math.max(0, limit)).map(({ entry }) => entry);
}
