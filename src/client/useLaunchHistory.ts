import { useCallback, useEffect, useRef, useState } from "react";
import {
  LAUNCH_HISTORY_STORAGE_KEY,
  loadLaunchHistory,
  recordLaunchHistory,
  retainAvailableLaunches,
  saveLaunchHistory,
  type LaunchHistoryEntry,
  type LaunchHistoryStorage,
} from "./launch-history";

function getBrowserStorage(): LaunchHistoryStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function useLaunchHistory() {
  const storageRef = useRef<LaunchHistoryStorage | null>(getBrowserStorage());
  const [entries, setEntries] = useState<LaunchHistoryEntry[]>(() =>
    storageRef.current ? loadLaunchHistory(storageRef.current) : [],
  );
  const entriesRef = useRef(entries);

  useEffect(() => {
    if (storageRef.current) saveLaunchHistory(storageRef.current, entries);
  }, [entries]);

  useEffect(() => {
    const storage = storageRef.current;
    if (!storage || typeof window === "undefined") return;

    const reloadFromOtherTab = (event: StorageEvent) => {
      if (event.key !== LAUNCH_HISTORY_STORAGE_KEY) return;
      const next = loadLaunchHistory(storage);
      entriesRef.current = next;
      setEntries(next);
    };
    window.addEventListener("storage", reloadFromOtherTab);
    return () => window.removeEventListener("storage", reloadFromOtherTab);
  }, []);

  const record = useCallback((key: string) => {
    const next = recordLaunchHistory(entriesRef.current, key);
    entriesRef.current = next;
    setEntries(next);
  }, []);

  const clear = useCallback(() => {
    entriesRef.current = [];
    setEntries([]);
  }, []);

  const retainAvailable = useCallback((availableKeys: ReadonlySet<string>) => {
    const current = entriesRef.current;
    const next = retainAvailableLaunches(current, availableKeys);
    if (next.length === current.length) return;
    entriesRef.current = next;
    setEntries(next);
  }, []);

  return { entries, record, clear, retainAvailable };
}
