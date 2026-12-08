import { describe, expect, it } from "vitest";
import type { Category, DockApp, Favorite } from "../shared/contracts.js";
import {
  appMonogram,
  favoriteIconUrl,
  friendlyAppName,
  googleSearchUrl,
  groupFavoritesIntoFolders,
  inferAppCategoryName,
  inferServiceKind,
  matchNpmHost,
  normalizeUrl,
  resolveContainerHost,
  resolveUnraidIcon,
  resolveUnraidWebUi,
  searchItems,
  sortByPosition,
} from "../shared/domain.js";

const app: DockApp = {
  id: "1",
  technicalName: "paperless-ngx",
  displayName: "Paperless",
  image: null,
  icon: null,
  status: "online",
  localUrl: "http://host.local:8010",
  localUrlOverride: null,
  externalUrl: null,
  externalUrlOverride: null,
  visible: true,
  personalProject: false,
  widgetEnabled: false,
  widgetSize: "standard",
  widgetShowSummary: true,
  widgetShowMetrics: true,
  widgetShowInfrastructure: true,
  widgetShowProgress: true,
  widgetShowSparkline: true,
  widgetChartMetric: "auto",
  widgetChartType: "line",
  widgetChartSamples: 20,
  widgetShowLegend: true,
  widgetMetricStyles: {},
  widgetStatLimit: 6,
  widgetOrder: 0,
  widgetMetricOrder: [],
  widgetHiddenMetrics: [],
  widgetPrimaryMetric: null,
  widgetCustomLabel: null,
  widgetWarningMetric: "cpu",
  widgetWarningDirection: "above",
  widgetWarningThreshold: null,
  widgetRefreshIntervalMs: 30000,
  categoryId: null,
  sortOrder: 10,
  detectionSource: "test",
  lastChecked: null,
  discoveredAt: null,
  isNew: false,
};
const favorite: Favorite = {
  id: "f1",
  name: "GitHub",
  url: "https://github.com",
  icon: null,
  categoryId: null,
  sortOrder: 0,
};

describe("URL rules", () => {
  it("normalizes host-like values and rejects invalid values", () => {
    expect(normalizeUrl("host.local:8080")).toBe("http://host.local:8080");
    expect(normalizeUrl("not a url")).toBeNull();
  });

  it("resolves Unraid port templates against published Docker ports", () => {
    expect(
      resolveUnraidWebUi("http://[IP]:[PORT:8000]/", "host.local", [
        { PrivatePort: 8000, PublicPort: 8010 },
      ]),
    ).toBe("http://host.local:8010");
    expect(
      resolveUnraidWebUi("http://[IP]:[PORT:8080]/", "192.0.2.10", [
        { PrivatePort: 8075, PublicPort: 8075 },
        { PrivatePort: 8075, PublicPort: 8075 },
        { PrivatePort: 8080 },
      ]),
    ).toBe("http://192.0.2.10:8075");
    expect(
      resolveContainerHost("192.0.2.10", {
        br0: { IPAddress: "192.0.2.3" },
      }),
    ).toBe("192.0.2.3");
  });

  it("serves local Unraid DockerMan icons through DockDeck", () => {
    expect(
      resolveUnraidIcon(
        "/boot/config/plugins/dockerMan/images/media codec-icon.png",
        "192.0.2.10",
      ),
    ).toBe("/api/icons/media%20codec-icon.png");
    expect(resolveUnraidIcon("/plugins/docker/icon.png", "host.local")).toBe(
      "http://host.local/plugins/docker/icon.png",
    );
  });

  it("matches only an unambiguous NPM hostname", () => {
    expect(matchNpmHost("paperless-ngx", ["paperless.home.test"])).toBe(
      "https://paperless.home.test",
    );
    expect(
      matchNpmHost("plex", ["plex.home.test", "plex.example.test"]),
    ).toBeNull();
  });

  it("derives first-party favorite favicons without an external service", () => {
    expect(favoriteIconUrl(favorite)).toBe("https://github.com/favicon.ico");
    expect(
      favoriteIconUrl({ ...favorite, icon: "https://cdn.test/custom.svg" }),
    ).toBe("https://cdn.test/custom.svg");
  });
});

describe("dashboard rules", () => {
  it("searches all current app metadata and follows renamed apps", () => {
    expect(searchItems("paper", [app], [favorite])).toEqual([
      {
        id: "1",
        name: "Paperless",
        url: app.localUrl,
        kind: "app",
        detail: "paperless-ngx",
        hidden: false,
      },
    ]);
    expect(
      searchItems("paperless-ngx", [{ ...app, visible: false }], [favorite]),
    ).toEqual([expect.objectContaining({ name: "Paperless", hidden: true })]);
    expect(
      searchItems("archive", [{ ...app, displayName: "Archive" }], [favorite]),
    ).toEqual([expect.objectContaining({ name: "Archive" })]);
    expect(searchItems("git", [app], [favorite])[0]?.name).toBe("GitHub");
  });

  it("builds an encoded Google fallback and applies stable sort rules", () => {
    expect(googleSearchUrl("unraid dashboard")).toBe(
      "https://www.google.com/search?q=unraid%20dashboard",
    );
    expect(
      sortByPosition([
        { name: "B", sortOrder: 0 },
        { name: "A", sortOrder: 0 },
        { name: "C", sortOrder: 5 },
      ]).map((x) => x.name),
    ).toEqual(["A", "B", "C"]);
  });

  it("groups favorites into ordered sidebar folders without losing unknown categories", () => {
    const categories: Category[] = [
      { id: "work", name: "Werk", icon: "Briefcase", sortOrder: 20 },
      { id: "media", name: "Media", icon: "Play", sortOrder: 10 },
    ];
    const folders = groupFavoritesIntoFolders(
      [
        {
          ...favorite,
          id: "work-2",
          name: "B",
          categoryId: "work",
          sortOrder: 20,
        },
        { ...favorite, id: "media-1", name: "Plex", categoryId: "media" },
        {
          ...favorite,
          id: "work-1",
          name: "A",
          categoryId: "work",
          sortOrder: 10,
        },
        { ...favorite, id: "orphan", name: "Los", categoryId: "missing" },
      ],
      categories,
    );

    expect(folders.map((folder) => folder.name)).toEqual([
      "Media",
      "Werk",
      "Losse favorieten",
    ]);
    expect(folders[1]?.favorites.map((item) => item.name)).toEqual(["A", "B"]);
    expect(folders[2]?.favorites.map((item) => item.name)).toEqual(["Los"]);
  });

  it("classifies common homelab services for useful widget treatments", () => {
    expect(inferServiceKind("AdGuard Home")).toBe("dns");
    expect(inferServiceKind("binhex-plexpass")).toBe("media");
    expect(inferServiceKind("Immich")).toBe("photos");
    expect(inferServiceKind("Glances")).toBe("monitoring");
    expect(inferServiceKind("Ollama")).toBe("ai");
    expect(inferServiceKind("Paperless-ngx")).toBe("documents");
    expect(inferServiceKind("Vaultwarden")).toBe("security");
  });

  it("suggests canonical categories without guessing unknown services", () => {
    const categorized = (technicalName: string) =>
      inferAppCategoryName({
        ...app,
        technicalName,
        displayName: technicalName,
      });
    expect(categorized("binhex-deluge")).toBe("Downloads");
    expect(categorized("JDownloader2")).toBe("Downloads");
    expect(categorized("Glances")).toBe("Monitoring");
    expect(categorized("NginxProxyManager")).toBe("Network & Admin");
    expect(categorized("organizrv2")).toBe("Tools & Productivity");
    expect(categorized("projectbrain")).toBe("Development & Projects");
    expect(categorized("unknown-personal-service")).toBeNull();
  });
});

describe("presentation names", () => {
  it("turns untouched technical names into readable labels", () => {
    expect(friendlyAppName("binhex-sonarr", "binhex-sonarr")).toBe("Sonarr");
    expect(friendlyAppName("binhex-plexpass", "binhex-plexpass")).toBe("Plex");
    expect(friendlyAppName("lidarr", "lidarr")).toBe("Lidarr");
    expect(friendlyAppName("paperless-ngx", "paperless-ngx")).toBe(
      "Paperless-ngx",
    );
    expect(friendlyAppName("homeassistant", "homeassistant")).toBe(
      "Home Assistant",
    );
    expect(friendlyAppName("vulnweave-web", "vulnweave-web")).toBe(
      "Vulnweave Web",
    );
    expect(friendlyAppName("itworx-db-1", "itworx-db-1")).toBe("ITWorx DB");
    expect(friendlyAppName("demo-api", "demo-api")).toBe("Demo API");
  });

  it("keeps names the operator or template already chose", () => {
    expect(friendlyAppName("Media Codec Dashboard", "media-codec")).toBe(
      "Media Codec Dashboard",
    );
    expect(friendlyAppName("AdGuard-Home", "AdGuard-Home")).toBe(
      "AdGuard-Home",
    );
  });

  it("treats inherited object keys as ordinary app names and words", () => {
    expect(friendlyAppName("constructor", "constructor")).toBe("Constructor");
    expect(friendlyAppName("my-constructor", "my-constructor")).toBe(
      "My Constructor",
    );
  });

  it("builds a two-letter monogram from a readable name", () => {
    expect(appMonogram("Vulnweave Web")).toBe("VW");
    expect(appMonogram("widefrog")).toBe("WI");
    expect(appMonogram("ITWorx Forge API")).toBe("IF");
    expect(appMonogram("")).toBe("?");
  });
});
