// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  DashboardPayload,
  DashboardProfileSummary,
} from "../shared/contracts";
import { api } from "../client/api";
import { ProfilesSettings } from "../client/components/settings/ProfilesSettings";

vi.mock("../client/api", () => ({
  api: {
    createDashboardProfile: vi.fn(),
    applyDashboardProfile: vi.fn(),
    updateDashboardProfile: vi.fn(),
    deleteDashboardProfile: vi.fn(),
  },
}));

const profile: DashboardProfileSummary = {
  id: "profile-1",
  name: "Werk",
  createdAt: "2026-09-23T09:00:00.000Z",
  updatedAt: "2026-09-23T09:30:00.000Z",
};

const data = {
  profiles: [profile],
} as DashboardPayload;

function setup() {
  const perform = vi.fn(
    async (action: () => Promise<unknown>): Promise<boolean> => {
      await action();
      return true;
    },
  );
  render(<ProfilesSettings data={data} perform={perform} />);
  return { perform };
}

afterEach(cleanup);

beforeEach(() => {
  vi.mocked(api.createDashboardProfile)
    .mockReset()
    .mockResolvedValue({} as never);
  vi.mocked(api.applyDashboardProfile)
    .mockReset()
    .mockResolvedValue({ applied: true });
  vi.mocked(api.updateDashboardProfile)
    .mockReset()
    .mockResolvedValue({} as never);
  vi.mocked(api.deleteDashboardProfile)
    .mockReset()
    .mockResolvedValue(undefined);
  vi.stubGlobal("confirm", vi.fn().mockReturnValue(true));
});

describe("ProfilesSettings", () => {
  it("creates, applies, and renames a saved profile through Settings mutations", async () => {
    const { perform } = setup();

    expect(
      screen.getByText(
        /app- en favorietindeling.*widgetinstellingen.*presentatievoorkeuren/i,
      ),
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Naam van nieuw profiel"), {
      target: { value: "Avond" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Huidig dashboard opslaan" }),
    );
    await waitFor(() =>
      expect(api.createDashboardProfile).toHaveBeenCalledWith({
        name: "Avond",
      }),
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Profiel Werk toepassen" }),
    );
    expect(window.confirm).toHaveBeenCalledWith(
      expect.stringMatching(/presentatievoorkeuren/i),
    );
    await waitFor(() =>
      expect(api.applyDashboardProfile).toHaveBeenCalledWith("profile-1"),
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Profiel Werk hernoemen" }),
    );
    fireEvent.change(screen.getByLabelText("Nieuwe naam voor Werk"), {
      target: { value: "Thuis" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Naam opslaan" }));
    await waitFor(() =>
      expect(api.updateDashboardProfile).toHaveBeenCalledWith("profile-1", {
        name: "Thuis",
      }),
    );
    expect(perform).toHaveBeenCalledTimes(3);
  });

  it("requires confirmation before deleting a saved profile", async () => {
    setup();
    vi.mocked(window.confirm).mockReturnValueOnce(false);

    fireEvent.click(
      screen.getByRole("button", { name: "Profiel Werk verwijderen" }),
    );
    expect(api.deleteDashboardProfile).not.toHaveBeenCalled();

    vi.mocked(window.confirm).mockReturnValueOnce(true);
    fireEvent.click(
      screen.getByRole("button", { name: "Profiel Werk verwijderen" }),
    );
    await waitFor(() =>
      expect(api.deleteDashboardProfile).toHaveBeenCalledWith("profile-1"),
    );
  });
});
