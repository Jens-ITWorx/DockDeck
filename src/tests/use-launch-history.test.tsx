/* @vitest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LAUNCH_HISTORY_STORAGE_KEY } from "../client/launch-history";
import { useLaunchHistory } from "../client/useLaunchHistory";

function HistoryHarness() {
  const history = useLaunchHistory();
  return (
    <>
      <button onClick={() => history.record("app:plex")}>Open app</button>
      <button onClick={history.clear}>Clear history</button>
      <output data-testid="entries">{JSON.stringify(history.entries)}</output>
    </>
  );
}

describe("useLaunchHistory", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("writes to localStorage only and clears the key on request", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    render(<HistoryHarness />);

    fireEvent.click(screen.getByRole("button", { name: "Open app" }));
    await waitFor(() => {
      expect(
        window.localStorage.getItem(LAUNCH_HISTORY_STORAGE_KEY),
      ).not.toBeNull();
    });

    const persisted = JSON.parse(
      window.localStorage.getItem(LAUNCH_HISTORY_STORAGE_KEY)!,
    );
    expect(Object.keys(persisted[0]).sort()).toEqual([
      "count",
      "key",
      "lastOpenedAt",
    ]);
    expect(persisted[0]).toMatchObject({ key: "app:plex", count: 1 });
    expect(fetchSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Clear history" }));
    await waitFor(() => {
      expect(
        window.localStorage.getItem(LAUNCH_HISTORY_STORAGE_KEY),
      ).toBeNull();
    });
  });
});
