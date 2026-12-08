import { describe, expect, it, vi } from "vitest";
import {
  appOpsContainerToDocker,
  DiscoveryService,
  metricFromAppOps,
  parseUnraidTemplate,
} from "../server/integrations/discovery.js";

describe("discovery adapters", () => {
  it("normalizes AppOps inventory and measured stats without a Docker socket", () => {
    const item = {
      id: "appops-1",
      name: "DockDeck",
      state: "running",
      health: "healthy",
      image: "dockdeck:local",
      ports: ["1218:3000", "1218:3000"],
      cpu: "1.7%",
      ram: "90 MiB / 62 GiB",
      metricsStatus: "measured",
    };
    expect(appOpsContainerToDocker(item)).toMatchObject({
      Id: "appops-1",
      Names: ["/DockDeck"],
      State: "running",
      Ports: [{ PublicPort: 1218, PrivatePort: 3000, Type: "tcp" }],
    });
    expect(metricFromAppOps(item)).toMatchObject({
      statusText: "running · healthy",
      cpuPercent: 1.7,
      memoryUsageBytes: 90 * 1024 ** 2,
      memoryLimitBytes: 62 * 1024 ** 3,
      pids: null,
      freshness: "fresh",
    });
  });

  it("parses Unraid template WebUI and icon metadata", () => {
    const template = parseUnraidTemplate(
      "<Container><Name>Jellyfin</Name><WebUI>http://[IP]:[PORT:8096]</WebUI><Icon><![CDATA[https://example.test/icon.png]]></Icon></Container>",
    );
    expect(template).toEqual({
      name: "Jellyfin",
      webUi: "http://[IP]:[PORT:8096]",
      icon: "https://example.test/icon.png",
    });
  });

  it("provides deterministic mock inventory and graceful optional NPM state", async () => {
    const discovery = new DiscoveryService();
    const result = await discovery.discover(true, ["Plex-Media-Server"]);
    expect(result.apps.map((app) => app.technicalName)).toContain(
      "Plex-Media-Server",
    );
    expect(
      result.apps.find((app) => app.technicalName === "home-assistant")?.status,
    ).toBe("offline");
    expect(result.integrations.find((item) => item.id === "npm")?.state).toBe(
      "connected",
    );
    expect(discovery.getWidgetMetrics()["Plex-Media-Server"]).toMatchObject({
      cpuPercent: 1.4,
      pids: 24,
      networkRxBytesPerSecond: 3 * 1024 ** 2,
      networkTxBytesPerSecond: 180 * 1024,
      freshness: "fresh",
      history: [expect.objectContaining({ cpuPercent: 1.4 })],
    });
    expect(discovery.getServerWidget()).toMatchObject({
      hostName: "Tower",
      containers: 4,
      containersRunning: 3,
      freshness: "fresh",
      native: expect.objectContaining({
        arrayState: "Started",
        parityStatus: "healthy",
      }),
      history: expect.objectContaining({
        "Running containers": [expect.objectContaining({ value: 3 })],
        "Storage used": [
          expect.objectContaining({ value: expect.any(Number) }),
        ],
        "Hottest temperature": [expect.objectContaining({ value: 42 })],
      }),
    });
    await discovery.discover(true, ["Plex-Media-Server"]);
    expect(
      discovery.getServerWidget()?.history?.["Running containers"],
    ).toHaveLength(2);
  });

  it("suggests first-party projects from AppOps metadata and rejects third-party local tags", async () => {
    const inventory = [
      {
        id: "itworx-1",
        name: "ITWorx-Pulse",
        state: "running",
        image: "itworx/pulse:latest",
      },
      {
        id: "local-1",
        name: "Auralist-API-1",
        state: "running",
        image: "local/auralist-api:latest",
      },
      {
        id: "postgres-1",
        name: "postgres",
        state: "running",
        image: "postgres:local",
      },
      {
        id: "sonarr-1",
        name: "sonarr",
        state: "running",
        image: "lscr.io/linuxserver/sonarr:local",
      },
    ];
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("APPOPS_URL", "http://appops.test");
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify(inventory)));

    try {
      const result = await new DiscoveryService().discover();
      expect(
        result.apps.map(({ technicalName, personalProject }) => [
          technicalName,
          personalProject,
        ]),
      ).toEqual([
        ["ITWorx-Pulse", true],
        ["Auralist-API-1", true],
        ["postgres", false],
        ["sonarr", false],
      ]);
    } finally {
      fetchMock.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it("marks a truncated Docker proxy inventory as non-authoritative", async () => {
    const inventory = Array.from({ length: 501 }, (_, index) => ({
      Id: `container-${index}`,
      Names: [`/app-${index}`],
      Image: `example/app-${index}:latest`,
      State: "running",
      Status: "Up",
      Labels: {},
      Ports: [],
    }));
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("APPOPS_URL", "");
    vi.stubEnv("DOCKER_PROXY_URL", "http://dockerproxy.test:2375");
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input) =>
        String(input).includes("/containers/json")
          ? new Response(JSON.stringify(inventory))
          : new Response("{}", { status: 404 }),
      );

    try {
      const result = await new DiscoveryService().discover();
      const docker = result.integrations.find((item) => item.id === "docker");
      expect(result.apps).toHaveLength(500);
      expect(docker?.state).toBe("degraded");
      expect(docker?.message).toContain("500");
    } finally {
      fetchMock.mockRestore();
      vi.unstubAllEnvs();
    }
  });
});
