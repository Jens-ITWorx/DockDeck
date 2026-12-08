import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { IntegrationEnvironmentStore } from "../server/integration-environment.js";

const directories: string[] = [];

afterEach(() => {
  delete process.env.PLEX_URL;
  delete process.env.PLEX_TOKEN;
  for (const directory of directories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});

describe("integration environment store", () => {
  it("persists environment-formatted values and reloads them into the process", () => {
    const directory = mkdtempSync(join(tmpdir(), "dockdeck-integrations-"));
    directories.push(directory);
    const path = join(directory, "integrations.env");
    const opaqueValue = "opaque-test-value";

    new IntegrationEnvironmentStore(path).set({
      PLEX_URL: "http://plex.test",
      PLEX_TOKEN: opaqueValue,
    });

    const stored = readFileSync(path, "utf8");
    expect(stored).toContain('PLEX_URL="http://plex.test"');
    expect(stored).toContain(`PLEX_TOKEN="${opaqueValue}"`);
    if (process.platform !== "win32")
      expect(statSync(path).mode & 0o777).toBe(0o600);

    delete process.env.PLEX_URL;
    delete process.env.PLEX_TOKEN;
    new IntegrationEnvironmentStore(path);
    expect(process.env.PLEX_URL).toBe("http://plex.test");
    expect(process.env.PLEX_TOKEN).toBe(opaqueValue);
  });

  it("persists cleared values so deployment secrets cannot reappear after restart", () => {
    const directory = mkdtempSync(join(tmpdir(), "dockdeck-integrations-"));
    directories.push(directory);
    const path = join(directory, "integrations.env");
    const store = new IntegrationEnvironmentStore(path);
    store.set({ PLEX_TOKEN: "old-token" });
    store.clear(["PLEX_TOKEN"]);

    process.env.PLEX_TOKEN = "deployment-token";
    new IntegrationEnvironmentStore(path);
    expect(process.env.PLEX_TOKEN).toBe("");
  });
});
