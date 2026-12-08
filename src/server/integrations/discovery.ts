import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type {
  IntegrationState,
  ServerWidgetMetric,
  WidgetMetric,
} from "../../shared/contracts.js";
import {
  matchNpmHost,
  normalizeUrl,
  resolveContainerHost,
  resolveUnraidIcon,
  resolveUnraidWebUi,
} from "../../shared/domain.js";
import { inferPersonalProject } from "../../shared/personal-project.js";
import type { DiscoveredApp } from "../database.js";
import { mapWithConcurrency } from "../concurrency.js";
import { fetchBoundedJson } from "../http.js";
import { UnraidStatusService } from "./unraid-status.js";

interface DockerContainer {
  Id: string;
  Names: string[];
  Image: string;
  State: string;
  Status: string;
  Ports: { PrivatePort: number; PublicPort?: number; Type?: string }[];
  Labels?: Record<string, string>;
  NetworkSettings?: {
    Networks?: Record<string, { IPAddress?: string }>;
  };
}

interface DockerStats {
  cpu_stats?: {
    cpu_usage?: { total_usage?: number; percpu_usage?: number[] };
    system_cpu_usage?: number;
    online_cpus?: number;
  };
  precpu_stats?: {
    cpu_usage?: { total_usage?: number };
    system_cpu_usage?: number;
  };
  memory_stats?: {
    usage?: number;
    limit?: number;
    stats?: { cache?: number; inactive_file?: number };
  };
  networks?: Record<string, { rx_bytes?: number; tx_bytes?: number }>;
  pids_stats?: { current?: number };
}

interface DockerInfo {
  Name?: string;
  OperatingSystem?: string;
  Architecture?: string;
  ServerVersion?: string;
  NCPU?: number;
  MemTotal?: number;
  Containers?: number;
  ContainersRunning?: number;
  ContainersPaused?: number;
  ContainersStopped?: number;
  Images?: number;
}

interface AppOpsContainer {
  id: string;
  name: string;
  state: string;
  health?: string;
  image: string;
  ports?: string[];
  cpu?: string;
  ram?: string;
  metricsStatus?: string;
}

const MAXIMUM_INVENTORY_ITEMS = 500;

interface TemplateInfo {
  name: string;
  webUi: string | null;
  icon: string | null;
}

export interface DiscoveryResult {
  apps: DiscoveredApp[];
  integrations: IntegrationState[];
}

export interface WidgetRequest {
  technicalName: string;
  refreshIntervalMs: number;
}

type ClassifiedDiscoveredApp = DiscoveredApp & { personalProject: boolean };

const checkedAt = () => new Date().toISOString();

function state(
  id: IntegrationState["id"],
  label: string,
  value: IntegrationState["state"],
  message: string,
): IntegrationState {
  return { id, label, state: value, message, checkedAt: checkedAt() };
}

export function parseUnraidTemplate(xml: string): TemplateInfo {
  const pick = (tag: string) => {
    const match = xml.match(
      new RegExp(
        `<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`,
        "i",
      ),
    );
    return match?.[1]?.trim() || null;
  };
  return { name: pick("Name") ?? "", webUi: pick("WebUI"), icon: pick("Icon") };
}

function readTemplates(path: string | undefined): Map<string, TemplateInfo> {
  const templates = new Map<string, TemplateInfo>();
  if (!path || !existsSync(path)) return templates;
  for (const file of readdirSync(path).filter((name) =>
    name.endsWith(".xml"),
  )) {
    const parsed = parseUnraidTemplate(readFileSync(join(path, file), "utf8"));
    if (parsed.name) templates.set(parsed.name.toLowerCase(), parsed);
  }
  return templates;
}

async function fetchJson<T>(
  url: string,
  init?: RequestInit,
  timeoutMs = 4_000,
): Promise<T> {
  return fetchBoundedJson<T>(url, init, timeoutMs, 2 * 1024 * 1024);
}

function finite(value: number | undefined): number | null {
  return Number.isFinite(value) ? (value ?? null) : null;
}

function bytesFromHuman(value: string | undefined): number | null {
  const match = value?.trim().match(/^([\d.]+)\s*([kmgt]i?b)$/i);
  if (!match?.[1] || !match[2]) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return null;
  const power = { kb: 1, kib: 1, mb: 2, mib: 2, gb: 3, gib: 3, tb: 4, tib: 4 }[
    match[2].toLowerCase()
  ];
  return power ? amount * 1024 ** power : null;
}

export function appOpsContainerToDocker(
  item: AppOpsContainer,
): DockerContainer {
  const runtimeState = item.state.trim().toLocaleLowerCase();
  const ports = [...new Set(item.ports ?? [])].flatMap((value) => {
    const match = value.match(/(\d+):(\d+)(?:\/(tcp|udp))?$/i);
    if (!match?.[1] || !match[2]) return [];
    return [
      {
        PublicPort: Number(match[1]),
        PrivatePort: Number(match[2]),
        Type: match[3]?.toLowerCase() ?? "tcp",
      },
    ];
  });
  return {
    Id: item.id,
    Names: [`/${item.name}`],
    Image: item.image,
    State: runtimeState,
    Status: [item.state, item.health].filter(Boolean).join(" · ") || "unknown",
    Ports: ports,
  };
}

export function metricFromAppOps(item: AppOpsContainer): WidgetMetric {
  const [used, limit] = (item.ram ?? "")
    .split("/")
    .map((value) => value.trim());
  const cpu = Number.parseFloat(item.cpu ?? "");
  const measured = item.metricsStatus === "measured";
  return {
    statusText:
      [item.state, item.health].filter(Boolean).join(" · ") || "unknown",
    cpuPercent: measured && Number.isFinite(cpu) ? cpu : null,
    memoryUsageBytes: measured ? bytesFromHuman(used) : null,
    memoryLimitBytes: measured ? bytesFromHuman(limit) : null,
    networkRxBytes: null,
    networkTxBytes: null,
    networkRxBytesPerSecond: null,
    networkTxBytesPerSecond: null,
    pids: null,
    updatedAt: measured ? checkedAt() : null,
    freshness: measured ? "fresh" : "unavailable",
    history: [],
  };
}

function readHostCapacity(): { cpuCount: number; totalMemoryBytes: number } {
  let cpuCount = 0;
  let totalMemoryBytes = 0;
  try {
    const cpuInfo = readFileSync(
      process.env.UNRAID_CPUINFO_PATH ?? "/host-proc/cpuinfo",
      "utf8",
    );
    cpuCount = [...cpuInfo.matchAll(/^processor\s*:/gm)].length;
  } catch {
    // Host capacity is optional; inventory and navigation remain available.
  }
  try {
    const memoryInfo = readFileSync(
      process.env.UNRAID_MEMINFO_PATH ?? "/host-proc/meminfo",
      "utf8",
    );
    const totalKib = Number(memoryInfo.match(/^MemTotal:\s+(\d+)\s+kB/im)?.[1]);
    if (Number.isFinite(totalKib)) totalMemoryBytes = totalKib * 1024;
  } catch {
    // Host capacity is optional; native array data remains available.
  }
  return { cpuCount, totalMemoryBytes };
}

function metricFromStats(statusText: string, stats: DockerStats): WidgetMetric {
  const cpuDelta =
    (stats.cpu_stats?.cpu_usage?.total_usage ?? 0) -
    (stats.precpu_stats?.cpu_usage?.total_usage ?? 0);
  const systemDelta =
    (stats.cpu_stats?.system_cpu_usage ?? 0) -
    (stats.precpu_stats?.system_cpu_usage ?? 0);
  const cpuCount =
    stats.cpu_stats?.online_cpus ??
    stats.cpu_stats?.cpu_usage?.percpu_usage?.length ??
    1;
  const rawMemory = stats.memory_stats?.usage;
  const cache =
    stats.memory_stats?.stats?.inactive_file ??
    stats.memory_stats?.stats?.cache ??
    0;
  const networks = Object.values(stats.networks ?? {});
  return {
    statusText,
    cpuPercent:
      cpuDelta > 0 && systemDelta > 0
        ? Math.round((cpuDelta / systemDelta) * cpuCount * 10_000) / 100
        : null,
    memoryUsageBytes: finite(
      rawMemory === undefined ? undefined : Math.max(0, rawMemory - cache),
    ),
    memoryLimitBytes: finite(stats.memory_stats?.limit),
    networkRxBytes: finite(
      networks.reduce((total, network) => total + (network.rx_bytes ?? 0), 0),
    ),
    networkTxBytes: finite(
      networks.reduce((total, network) => total + (network.tx_bytes ?? 0), 0),
    ),
    networkRxBytesPerSecond: null,
    networkTxBytesPerSecond: null,
    pids: finite(stats.pids_stats?.current),
    updatedAt: checkedAt(),
    freshness: "fresh",
    history: [],
  };
}

function emptyMetric(statusText: string): WidgetMetric {
  return {
    statusText,
    cpuPercent: null,
    memoryUsageBytes: null,
    memoryLimitBytes: null,
    networkRxBytes: null,
    networkTxBytes: null,
    networkRxBytesPerSecond: null,
    networkTxBytesPerSecond: null,
    pids: null,
    updatedAt: null,
    freshness: "unavailable",
    history: [],
  };
}

async function fetchNpmHosts(): Promise<string[]> {
  const base = process.env.NPM_URL?.replace(/\/$/, "");
  if (!base) return [];
  let token = process.env.NPM_TOKEN;
  if (!token && process.env.NPM_USERNAME && process.env.NPM_PASSWORD) {
    const auth = await fetchJson<{ token: string }>(`${base}/api/tokens`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identity: process.env.NPM_USERNAME,
        secret: process.env.NPM_PASSWORD,
      }),
    });
    token = auth.token;
  }
  if (!token) throw new Error("No server-side NPM credential configured");
  const hosts = await fetchJson<Array<{ domain_names?: string[] }>>(
    `${base}/api/nginx/proxy-hosts`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  return hosts.flatMap((host) => host.domain_names ?? []);
}

const mockContainers: DockerContainer[] = [
  {
    Id: "mock-plex-001",
    Names: ["/Plex-Media-Server"],
    Image: "lscr.io/linuxserver/plex:latest",
    State: "running",
    Status: "Up 6 days",
    Ports: [{ PrivatePort: 32400, PublicPort: 32400, Type: "tcp" }],
    Labels: {
      "net.unraid.docker.webui": "http://[IP]:[PORT:32400]/web",
      "net.unraid.docker.icon": "",
    },
  },
  {
    Id: "mock-immich-002",
    Names: ["/immich_server"],
    Image: "ghcr.io/immich-app/immich-server:release",
    State: "running",
    Status: "Up 2 days",
    Ports: [{ PrivatePort: 2283, PublicPort: 2283, Type: "tcp" }],
    Labels: { "net.unraid.docker.webui": "http://[IP]:[PORT:2283]" },
  },
  {
    Id: "mock-homeassistant-003",
    Names: ["/home-assistant"],
    Image: "ghcr.io/home-assistant/home-assistant:stable",
    State: "exited",
    Status: "Exited (0) 3 hours ago",
    Ports: [{ PrivatePort: 8123, PublicPort: 8123, Type: "tcp" }],
    Labels: { "net.unraid.docker.webui": "http://[IP]:[PORT:8123]" },
  },
  {
    Id: "mock-paperless-004",
    Names: ["/paperless-ngx"],
    Image: "ghcr.io/paperless-ngx/paperless-ngx:latest",
    State: "running",
    Status: "Up 12 hours",
    Ports: [{ PrivatePort: 8000, PublicPort: 8010, Type: "tcp" }],
    Labels: { "net.unraid.docker.webui": "http://[IP]:[PORT:8000]" },
  },
];

export class DiscoveryService {
  private latestStates: IntegrationState[] = [
    state("unraid", "Unraid templates", "disabled", "Nog niet gecontroleerd"),
    state("docker", "Docker proxy", "disabled", "Nog niet gecontroleerd"),
    state("npm", "Nginx Proxy Manager", "disabled", "Optionele integratie"),
  ];
  private latestWidgetMetrics: Record<string, WidgetMetric> = {};
  private latestServerWidget: ServerWidgetMetric | null = null;
  private networkSamples = new Map<
    string,
    { rx: number; tx: number; sampledAt: number }
  >();
  private metricSamples = new Map<string, number>();
  private metricHistory = new Map<string, WidgetMetric["history"]>();
  private serverHistory: NonNullable<ServerWidgetMetric["history"]> = {};
  private appOpsMetrics = new Map<string, WidgetMetric>();
  private appOpsMetricsUpdatedAt = 0;
  private appOpsMetricsRefresh: Promise<void> | null = null;

  constructor(private readonly unraidStatus = new UnraidStatusService()) {}

  getStates() {
    return this.latestStates;
  }

  getWidgetMetrics() {
    return this.latestWidgetMetrics;
  }

  getServerWidget() {
    return this.latestServerWidget;
  }

  private setServerWidget(widget: Omit<ServerWidgetMetric, "history">) {
    const native = widget.native;
    const storageTotal =
      native?.storage.reduce((total, group) => total + group.totalBytes, 0) ??
      0;
    const storageUsed =
      native?.storage.reduce((total, group) => total + group.usedBytes, 0) ?? 0;
    const values: Record<string, number | null> = {
      "Running containers": widget.containersRunning,
      "Stopped containers": widget.containersStopped,
      Images: widget.images,
      "Memory capacity": widget.totalMemoryBytes,
      "Storage used":
        storageTotal > 0 ? (storageUsed / storageTotal) * 100 : null,
      "Hottest temperature": native?.hottestTemperatureC ?? null,
      "Parity errors": native?.parityErrors ?? null,
      "UPS battery": native?.upsBatteryPercent ?? null,
    };
    for (const [label, value] of Object.entries(values)) {
      if (value === null || !Number.isFinite(value)) continue;
      this.serverHistory[label] = [
        ...(this.serverHistory[label] ?? []),
        { sampledAt: widget.updatedAt, value },
      ].slice(-60);
    }
    this.latestServerWidget = { ...widget, history: this.serverHistory };
  }

  async discover(
    externalAccess = false,
    widgetRequests: Array<string | WidgetRequest> = [],
  ): Promise<DiscoveryResult> {
    const useMocks =
      process.env.MOCK_DISCOVERY === "true" || process.env.NODE_ENV === "test";
    const templatePath = process.env.UNRAID_TEMPLATES_PATH;
    const templates = readTemplates(templatePath);
    let containers: DockerContainer[] = [];
    let appOpsMetrics = this.appOpsMetrics;
    const dockerBase = (
      process.env.DOCKER_PROXY_URL ?? "http://dockerproxy:2375"
    ).replace(/\/$/, "");
    let dockerState: IntegrationState;
    let inventoryTruncated = false;

    if (useMocks) {
      containers = mockContainers;
      this.setServerWidget({
        url: "http://host.local",
        hostName: "Tower",
        operatingSystem: "Unraid 7",
        architecture: "x86_64",
        dockerVersion: "28.3.3",
        cpuCount: 12,
        totalMemoryBytes: 32 * 1024 ** 3,
        containers: containers.length,
        containersRunning: containers.filter((item) => item.State === "running")
          .length,
        containersPaused: 0,
        containersStopped: containers.filter((item) => item.State !== "running")
          .length,
        images: 18,
        updatedAt: checkedAt(),
        freshness: "fresh",
        native: {
          arrayState: "Started",
          parityStatus: "healthy",
          parityErrors: 0,
          lastParityCheck: new Date(Date.now() - 86_400_000).toISOString(),
          resyncPercent: null,
          hottestTemperatureC: 42,
          storage: [
            {
              name: "Array",
              kind: "array",
              status: "DISK_OK",
              totalBytes: 24 * 1024 ** 4,
              usedBytes: 14 * 1024 ** 4,
              freeBytes: 10 * 1024 ** 4,
              hottestTemperatureC: 39,
              deviceCount: 4,
            },
          ],
          upsStatus: "ONLINE",
          upsLoadPercent: 18,
          upsBatteryPercent: 100,
          updatedAt: checkedAt(),
        },
      });
      dockerState = state(
        "docker",
        "Docker proxy",
        "connected",
        "Deterministische ontwikkeldata actief",
      );
    } else {
      this.unraidStatus.refresh();
      const appOpsBase = process.env.APPOPS_URL?.trim().replace(/\/$/, "");
      if (appOpsBase) {
        try {
          const inventory = await fetchJson<AppOpsContainer[]>(
            `${appOpsBase}/api/containers`,
          );
          inventoryTruncated = inventory.length > MAXIMUM_INVENTORY_ITEMS;
          containers = inventory
            .slice(0, MAXIMUM_INVENTORY_ITEMS)
            .map(appOpsContainerToDocker);
          appOpsMetrics = this.appOpsMetrics;
          if (widgetRequests.length > 0) this.refreshAppOpsStats(appOpsBase);
          const capacity = readHostCapacity();
          this.setServerWidget({
            url:
              normalizeUrl(
                process.env.UNRAID_URL?.trim() ||
                  process.env.UNRAID_HOST ||
                  "host.local",
              ) ?? "http://host.local",
            hostName: process.env.UNRAID_HOST ?? "Unraid",
            operatingSystem: "Unraid",
            architecture: process.arch,
            dockerVersion: "AppOps read-only",
            ...capacity,
            containers: containers.length,
            containersRunning: containers.filter(
              (item) => item.State === "running",
            ).length,
            containersPaused: containers.filter(
              (item) => item.State === "paused",
            ).length,
            containersStopped: containers.filter(
              (item) => !["running", "paused"].includes(item.State),
            ).length,
            images: new Set(containers.map((item) => item.Image)).size,
            updatedAt: checkedAt(),
            freshness: "fresh",
            native: this.unraidStatus.getMetric(),
          });
          dockerState = state(
            "docker",
            "AppOps inventory",
            "connected",
            `${containers.length} containers GET-only gelezen`,
          );
        } catch {
          this.latestServerWidget = null;
          dockerState = state(
            "docker",
            "AppOps inventory",
            "degraded",
            "Read-only AppOps inventory is niet bereikbaar",
          );
        }
      } else
        try {
          containers = await fetchJson<DockerContainer[]>(
            `${dockerBase}/containers/json?all=1`,
          );
          inventoryTruncated = containers.length > MAXIMUM_INVENTORY_ITEMS;
          containers = containers.slice(0, MAXIMUM_INVENTORY_ITEMS);
          try {
            const info = await fetchJson<DockerInfo>(`${dockerBase}/info`);
            this.setServerWidget({
              url:
                normalizeUrl(
                  process.env.UNRAID_URL?.trim() ||
                    process.env.UNRAID_HOST ||
                    "host.local",
                ) ?? "http://host.local",
              hostName: info.Name ?? process.env.UNRAID_HOST ?? "Unraid",
              operatingSystem: info.OperatingSystem ?? "Unraid",
              architecture: info.Architecture ?? "unknown",
              dockerVersion: info.ServerVersion ?? "unknown",
              cpuCount: info.NCPU ?? 0,
              totalMemoryBytes: info.MemTotal ?? 0,
              containers: info.Containers ?? containers.length,
              containersRunning: info.ContainersRunning ?? 0,
              containersPaused: info.ContainersPaused ?? 0,
              containersStopped: info.ContainersStopped ?? 0,
              images: info.Images ?? 0,
              updatedAt: checkedAt(),
              freshness: "fresh",
              native: this.unraidStatus.getMetric(),
            });
          } catch {
            this.latestServerWidget = null;
          }
          dockerState = state(
            "docker",
            "Docker proxy",
            "connected",
            `${containers.length} containers gelezen`,
          );
        } catch {
          this.latestServerWidget = null;
          dockerState = state(
            "docker",
            "Docker proxy",
            "degraded",
            "Read-only proxy is niet bereikbaar",
          );
        }
    }

    // A truncated inventory is incomplete. Reporting it as degraded keeps the
    // sync from treating it as authoritative and deleting unseen records.
    if (inventoryTruncated && dockerState.state === "connected")
      dockerState = state(
        "docker",
        dockerState.label,
        "degraded",
        `Inventory afgekapt op ${MAXIMUM_INVENTORY_ITEMS} containers; verwijderen overgeslagen`,
      );

    const unraidState = useMocks
      ? state(
          "unraid",
          "Unraid templates",
          "connected",
          "WebUI-metadata uit fixtures",
        )
      : templates.size > 0
        ? state(
            "unraid",
            "Unraid templates",
            "connected",
            `${templates.size} templates gelezen`,
          )
        : state(
            "unraid",
            "Unraid templates",
            "degraded",
            "Templatepad ontbreekt of bevat geen templates",
          );

    let npmHosts: string[] = [];
    let npmState = state(
      "npm",
      "Nginx Proxy Manager",
      "disabled",
      "Externe toegang staat uit",
    );
    if (externalAccess) {
      try {
        npmHosts = useMocks
          ? ["plex.home.test", "immich.home.test"]
          : await fetchNpmHosts();
        npmState = state(
          "npm",
          "Nginx Proxy Manager",
          "connected",
          `${npmHosts.length} hosts read-only gelezen`,
        );
      } catch {
        npmState = state(
          "npm",
          "Nginx Proxy Manager",
          "degraded",
          "Integratie is niet bereikbaar of niet geconfigureerd",
        );
      }
    }

    const host = process.env.UNRAID_HOST ?? "host.local";
    const now = checkedAt();
    const apps = containers.map<ClassifiedDiscoveredApp>((container) => {
      const technicalName = (container.Names[0] ?? container.Id).replace(
        /^\//,
        "",
      );
      const template = templates.get(technicalName.toLowerCase());
      const webUi =
        template?.webUi ?? container.Labels?.["net.unraid.docker.webui"];
      const appHost = resolveContainerHost(
        host,
        container.NetworkSettings?.Networks,
      );
      const iconTemplate =
        template?.icon ?? container.Labels?.["net.unraid.docker.icon"];
      const displayName =
        template?.name ||
        technicalName
          .replace(/[-_]+/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase());
      return {
        id: container.Id,
        technicalName,
        displayName,
        image: container.Image,
        icon: resolveUnraidIcon(iconTemplate, appHost, container.Ports),
        status:
          container.State.trim().toLocaleLowerCase() === "running"
            ? "online"
            : "offline",
        localUrl: resolveUnraidWebUi(webUi, appHost, container.Ports),
        externalUrl: matchNpmHost(technicalName, npmHosts),
        personalProject: inferPersonalProject({
          technicalName,
          displayName,
          image: container.Image,
        }),
        detectionSource: useMocks
          ? "mock"
          : template
            ? "docker+unraid"
            : "docker",
        lastChecked: now,
      };
    });

    const normalizedRequests = widgetRequests.map((request) =>
      typeof request === "string"
        ? { technicalName: request, refreshIntervalMs: 30_000 }
        : request,
    );
    const requestsByName = new Map(
      normalizedRequests.map((request) => [
        request.technicalName.toLowerCase(),
        request,
      ]),
    );
    const widgetContainers = containers.filter((container) => {
      const name = (container.Names[0] ?? container.Id)
        .replace(/^\//, "")
        .toLowerCase();
      return requestsByName.has(name);
    });
    const metricEntries = await mapWithConcurrency(
      widgetContainers.slice(0, MAXIMUM_INVENTORY_ITEMS),
      8,
      async (container, index) => {
        const technicalName = (container.Names[0] ?? container.Id).replace(
          /^\//,
          "",
        );
        const request = requestsByName.get(technicalName.toLowerCase())!;
        const previousMetric = this.latestWidgetMetrics[technicalName];
        const previousSample = this.metricSamples.get(technicalName) ?? 0;
        const elapsed = Date.now() - previousSample;
        if (previousMetric && elapsed < request.refreshIntervalMs) {
          return [
            technicalName,
            {
              ...previousMetric,
              freshness:
                elapsed > request.refreshIntervalMs * 2 ? "stale" : "fresh",
            },
          ] as const;
        }
        if (useMocks) {
          const sampledAt = checkedAt();
          const history = this.appendHistory(technicalName, {
            sampledAt,
            cpuPercent: container.State === "running" ? 1.4 + index : null,
            memoryPercent:
              container.State === "running" ? 11 + index * 3 : null,
            networkRxBytesPerSecond:
              container.State === "running" ? (3 + index) * 1024 ** 2 : null,
          });
          this.metricSamples.set(technicalName, Date.now());
          return [
            technicalName,
            {
              statusText: container.Status,
              cpuPercent: container.State === "running" ? 1.4 + index : null,
              memoryUsageBytes:
                container.State === "running"
                  ? (220 + index * 70) * 1024 ** 2
                  : null,
              memoryLimitBytes:
                container.State === "running" ? 2 * 1024 ** 3 : null,
              networkRxBytes:
                container.State === "running" ? (18 + index) * 1024 ** 2 : null,
              networkTxBytes:
                container.State === "running" ? (7 + index) * 1024 ** 2 : null,
              networkRxBytesPerSecond:
                container.State === "running" ? (3 + index) * 1024 ** 2 : null,
              networkTxBytesPerSecond:
                container.State === "running"
                  ? (180 + index * 40) * 1024
                  : null,
              pids: container.State === "running" ? 24 + index : null,
              updatedAt: sampledAt,
              freshness: "fresh",
              history,
            } satisfies WidgetMetric,
          ] as const;
        }
        const appOpsMetric = appOpsMetrics.get(technicalName);
        if (appOpsMetric) {
          const sampledAt = Date.now();
          appOpsMetric.history = this.appendHistory(technicalName, {
            sampledAt: appOpsMetric.updatedAt ?? checkedAt(),
            cpuPercent: appOpsMetric.cpuPercent,
            memoryPercent:
              appOpsMetric.memoryUsageBytes !== null &&
              appOpsMetric.memoryLimitBytes !== null &&
              appOpsMetric.memoryLimitBytes > 0
                ? (appOpsMetric.memoryUsageBytes /
                    appOpsMetric.memoryLimitBytes) *
                  100
                : null,
            networkRxBytesPerSecond: null,
          });
          this.metricSamples.set(technicalName, sampledAt);
          return [technicalName, appOpsMetric] as const;
        }
        try {
          const stats = await fetchJson<DockerStats>(
            `${dockerBase}/containers/${encodeURIComponent(container.Id)}/stats?stream=false&one-shot=true`,
          );
          const metric = metricFromStats(container.Status, stats);
          const sampledAt = Date.now();
          const previous = this.networkSamples.get(technicalName);
          if (
            previous &&
            metric.networkRxBytes !== null &&
            metric.networkTxBytes !== null
          ) {
            const seconds = Math.max(
              0.001,
              (sampledAt - previous.sampledAt) / 1000,
            );
            metric.networkRxBytesPerSecond = Math.max(
              0,
              (metric.networkRxBytes - previous.rx) / seconds,
            );
            metric.networkTxBytesPerSecond = Math.max(
              0,
              (metric.networkTxBytes - previous.tx) / seconds,
            );
          }
          if (metric.networkRxBytes !== null && metric.networkTxBytes !== null)
            this.networkSamples.set(technicalName, {
              rx: metric.networkRxBytes,
              tx: metric.networkTxBytes,
              sampledAt,
            });
          metric.history = this.appendHistory(technicalName, {
            sampledAt: metric.updatedAt as string,
            cpuPercent: metric.cpuPercent,
            memoryPercent:
              metric.memoryUsageBytes !== null &&
              metric.memoryLimitBytes !== null &&
              metric.memoryLimitBytes > 0
                ? (metric.memoryUsageBytes / metric.memoryLimitBytes) * 100
                : null,
            networkRxBytesPerSecond: metric.networkRxBytesPerSecond,
          });
          this.metricSamples.set(technicalName, sampledAt);
          return [technicalName, metric] as const;
        } catch {
          const unavailable = emptyMetric(container.Status);
          unavailable.history = this.metricHistory.get(technicalName) ?? [];
          return [technicalName, unavailable] as const;
        }
      },
    );
    this.latestWidgetMetrics = Object.fromEntries(metricEntries);

    this.latestStates = [
      unraidState,
      ...(!useMocks ? [this.unraidStatus.getState()] : []),
      dockerState,
      npmState,
    ];
    return { apps, integrations: this.latestStates };
  }

  private appendHistory(
    name: string,
    point: WidgetMetric["history"][number],
  ): WidgetMetric["history"] {
    const history = [...(this.metricHistory.get(name) ?? []), point].slice(-20);
    this.metricHistory.set(name, history);
    return history;
  }

  private refreshAppOpsStats(baseUrl: string) {
    if (
      this.appOpsMetricsRefresh ||
      Date.now() - this.appOpsMetricsUpdatedAt < 30_000
    )
      return;
    this.appOpsMetricsRefresh = fetchJson<AppOpsContainer[]>(
      `${baseUrl}/api/containers?include_stats=true&stats_limit=500`,
      undefined,
      15_000,
    )
      .then((inventory) => {
        this.appOpsMetrics = new Map(
          inventory
            .slice(0, MAXIMUM_INVENTORY_ITEMS)
            .map((item) => [item.name, metricFromAppOps(item)]),
        );
        this.appOpsMetricsUpdatedAt = Date.now();
      })
      .catch(() => {
        // Inventory and saved navigation stay available when optional stats lag.
      })
      .finally(() => {
        this.appOpsMetricsRefresh = null;
      });
  }
}
