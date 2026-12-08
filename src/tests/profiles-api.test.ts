import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../client/api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("dashboard profile API client", () => {
  it("uses the typed profile routes for snapshot creation, apply, rename, and delete", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "profile-1" })))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ applied: true }), { status: 200 }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "profile-1" })))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await api.createDashboardProfile({ name: "Werk" });
    await api.applyDashboardProfile("profile-1");
    await api.updateDashboardProfile("profile-1", { name: "Avond" });
    await api.deleteDashboardProfile("profile-1");

    expect(fetchMock.mock.calls).toEqual([
      [
        "/api/profiles",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ name: "Werk" }),
        }),
      ],
      [
        "/api/profiles/profile-1/apply",
        expect.objectContaining({ method: "POST" }),
      ],
      [
        "/api/profiles/profile-1",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ name: "Avond" }),
        }),
      ],
      [
        "/api/profiles/profile-1",
        expect.objectContaining({ method: "DELETE" }),
      ],
    ]);
  });
});
