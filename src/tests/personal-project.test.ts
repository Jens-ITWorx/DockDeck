import { describe, expect, it } from "vitest";
import { DockDeckRepository, type DiscoveredApp } from "../server/database.js";
import { inferPersonalProject } from "../shared/personal-project.js";

const discovered: DiscoveredApp = {
  id: "container-1",
  technicalName: "example",
  displayName: "Example",
  image: "example",
  icon: null,
  status: "online",
  localUrl: "http://host.local:8080",
  externalUrl: null,
  detectionSource: "test",
  lastChecked: "2026-09-23T00:00:00.000Z",
};

describe("personal-project discovery", () => {
  it("recognizes explicit first-party namespaces and strong unqualified names", () => {
    expect(
      inferPersonalProject({
        technicalName: "ITWorx-Pulse-Web",
        displayName: "ITWorx Pulse Web",
        image: "ghcr.io/itworx/pulse-web:latest",
      }),
    ).toBe(true);
    expect(
      inferPersonalProject({
        technicalName: "auralist-api-1",
        displayName: "Auralist API",
        image: "local/auralist-api:latest",
      }),
    ).toBe(true);
    expect(
      inferPersonalProject({
        technicalName: "DockDeck",
        displayName: "DockDeck",
        image: "dockdeck:local",
      }),
    ).toBe(true);
    expect(
      inferPersonalProject({
        technicalName: "evidencevault",
        displayName: "EvidenceVault",
        image: "evidencevault:0.2.0",
      }),
    ).toBe(true);
  });

  it("rejects third-party services and unrelated local tags", () => {
    for (const service of [
      "postgres",
      "redis",
      "valkey",
      "mariadb",
      "mysql",
      "nginx",
      "caddy",
      "node",
      "python",
      "grafana",
      "prometheus",
      "traefik",
      "adminer",
    ]) {
      expect(
        inferPersonalProject({
          technicalName: service,
          displayName: service,
          image: `${service}:local`,
        }),
      ).toBe(false);
    }

    expect(
      inferPersonalProject({
        technicalName: "sonarr",
        displayName: "Sonarr",
        image: "lscr.io/linuxserver/sonarr:local",
      }),
    ).toBe(false);
    expect(
      inferPersonalProject({
        technicalName: "itworx-postgres",
        displayName: "ITWorx Postgres",
        image: "postgres:local",
      }),
    ).toBe(false);
    expect(
      inferPersonalProject({
        technicalName: "my-service",
        displayName: "My Service",
        image: "ghcr.io/example/my-service:local",
      }),
    ).toBe(false);
    expect(
      inferPersonalProject({
        technicalName: "api",
        displayName: "API",
        image: "api:local",
      }),
    ).toBe(false);
  });

  it("keeps a manual choice across later discovery, including container replacement", () => {
    const repository = new DockDeckRepository(":memory:");
    const suggested = {
      ...discovered,
      technicalName: "itworx-demo",
      displayName: "ITWorx Demo",
      image: "itworx/demo:latest",
      personalProject: true,
    };
    const unclassified = {
      ...discovered,
      id: "container-2",
      technicalName: "postgres",
      displayName: "Postgres",
      image: "postgres:local",
      personalProject: false,
    };

    repository.syncDiscovered([suggested, unclassified]);
    repository.updateApp(suggested.id, { personalProject: false });
    repository.updateApp(unclassified.id, { personalProject: true });
    repository.syncDiscovered([
      { ...suggested, id: "replacement-itworx-id" },
      { ...unclassified, id: "replacement-postgres-id" },
    ]);

    expect(repository.getApps()).toHaveLength(2);
    expect(
      repository.getApps().find((app) => app.technicalName === "itworx-demo")
        ?.personalProject,
    ).toBe(false);
    expect(
      repository.getApps().find((app) => app.technicalName === "postgres")
        ?.personalProject,
    ).toBe(true);
    repository.close();
  });
});
