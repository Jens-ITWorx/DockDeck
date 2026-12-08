import { useCallback, useState } from "react";

export function useStoredBoolean(key: string, fallback: () => boolean) {
  const [value, setValue] = useState(() => {
    try {
      const stored = window.localStorage.getItem(key);
      return stored === null ? fallback() : stored === "true";
    } catch {
      return fallback();
    }
  });

  const update = useCallback(
    (next: boolean) => {
      setValue(next);
      try {
        window.localStorage.setItem(key, String(next));
      } catch {
        // The preference remains available for this session when storage is blocked.
      }
    },
    [key],
  );

  return [value, update] as const;
}
