import type {
  DockApp,
  WidgetMetricDefinition,
} from "../../../shared/contracts.js";
import type { ProviderDetails } from "./types.js";

export function numericStatValue(label: string, value: string): number | null {
  if (
    /version|status|health|last |recent |image|release/i.test(label) ||
    /^v?\d+\.\d+\.\d+(?:[-+].+)?$/i.test(value.trim())
  )
    return null;
  const normalized = value.trim().replace(/,/g, "");
  const match = normalized.match(/^(-?\d+(?:\.\d+)?)\s*([kmgt])?/i);
  if (!match) return null;
  const parsed = Number(match[1]);
  if (!Number.isFinite(parsed)) return null;
  const multiplier =
    match[2]?.toLowerCase() === "t"
      ? 1e12
      : match[2]?.toLowerCase() === "g"
        ? 1e9
        : match[2]?.toLowerCase() === "m"
          ? 1e6
          : match[2]?.toLowerCase() === "k"
            ? 1e3
            : 1;
  return parsed * multiplier;
}

export function metricDefinitions(
  features: string[],
  context: string,
): WidgetMetricDefinition[] {
  return features.map((label, index) => {
    const unit: WidgetMetricDefinition["unit"] =
      /version|status|health|last |recent |array state|parity status|image/i.test(
        label,
      )
        ? "text"
        : /storage|memory|vram|database size|disk|archive size/i.test(label)
          ? "bytes"
          : /speed|traffic|bandwidth|throughput|ingress|egress|rate/i.test(
                label,
              )
            ? "rate"
            : /latency|response time|processing time|duration|eta|tick time|uptime/i.test(
                  label,
                )
              ? "duration"
              : /percent|utilization|usage|progress|temperature|load|daily change/i.test(
                    label,
                  )
                ? "percent"
                : "count";
    const group: WidgetMetricDefinition["group"] =
      /version|status|health|error|warning|failed|temperature|unavailable/i.test(
        label,
      )
        ? "health"
        : /cpu|memory|traffic|speed|load|bandwidth|storage|latency|throughput|duration|time|vram|disk/i.test(
              label,
            )
          ? "performance"
          : /library|book|video|game|document|repository|platform|portfolio|position|world|page|model/i.test(
                label,
              )
            ? "library"
            : "activity";
    const description = /error|failed|warning|unavailable/i.test(label)
      ? `Current failure or warning signal reported by ${context}; useful for alerting and trend review.`
      : /queue|pending|wanted|backlog/i.test(label)
        ? `Work currently waiting in ${context}, so bottlenecks are visible before opening the app.`
        : /active|session|stream|player|connection|worker/i.test(label)
          ? `Current concurrent activity reported by ${context}.`
          : /speed|rate|traffic|bandwidth|throughput|ingress|egress/i.test(
                label,
              )
            ? `Current data throughput reported by ${context}; chart it to spot sustained activity.`
            : /storage|memory|vram|database size|disk|archive size/i.test(label)
              ? `Capacity currently consumed by ${context}; suitable for a progress presentation.`
              : /latency|response time|processing time|duration|eta|tick time/i.test(
                    label,
                  )
                ? `Current timing signal from ${context}; lower values generally indicate healthier performance.`
                : /version/i.test(label)
                  ? `The running ${context} release reported by its read-only endpoint.`
                  : /last |recent /i.test(label)
                    ? `Latest lifecycle or activity marker reported by ${context}.`
                    : `${label} reported by ${context}, available as a configurable widget statistic.`;
    return {
      label,
      description,
      group,
      defaultVisible: index < 4,
      defaultStyle:
        unit === "percent" ? "gauge" : unit === "bytes" ? "progress" : "value",
      chartable: unit !== "text",
      unit,
    };
  });
}

export function appSpecificProfile(app: DockApp): ProviderDetails | null {
  const value =
    `${app.technicalName} ${app.displayName} ${app.image ?? ""}`.toLowerCase();
  const profiles: Array<[RegExp, ProviderDetails]> = [
    [
      /blockpilot-autonomous-agent-runtime|blockpilot[^ ]*agent-runtime/,
      {
        label: "BlockPilot agent runtime",
        description:
          "Autonomous agent execution, tool usage and run reliability.",
        features: [
          "Active agents",
          "Running tasks",
          "Tool calls",
          "Tokens",
          "Failed runs",
          "Average duration",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /blockpilot-autonomous-api|blockpilot[^ ]*api/,
      {
        label: "BlockPilot API",
        description: "Agent API demand, queue pressure and response health.",
        features: [
          "Requests",
          "Active runs",
          "Queued tasks",
          "Errors",
          "Response time",
          "Version",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /blockpilot-autonomous-minecraft-sandbox|minecraft-sandbox|eclipse-temurin:25-jre-jammy/,
      {
        label: "BlockPilot Minecraft sandbox",
        description:
          "Sandbox players, worlds and Java server performance for agent experiments.",
        features: [
          "Players",
          "Worlds",
          "Active sessions",
          "Memory",
          "Tick time",
          "Uptime",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /blockpilot-autonomous-viaproxy|viaproxy/,
      {
        label: "BlockPilot ViaProxy",
        description:
          "Minecraft protocol proxy connections, routing and latency health.",
        features: [
          "Connections",
          "Players",
          "Backend routes",
          "Latency",
          "Errors",
          "Uptime",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /blockpilot-autonomous-web|blockpilot[^ ]*web/,
      {
        label: "BlockPilot web",
        description: "Dashboard sessions, page demand and frontend health.",
        features: [
          "Active sessions",
          "Page requests",
          "Client errors",
          "Response time",
          "Version",
          "Uptime",
        ],
        credentialMode: "optional",
        recommended: false,
      },
    ],
    [
      /(?:^|\s)blockpilot(?:\s|$)|blockpilot-autonomous:latest/,
      {
        label: "BlockPilot",
        description:
          "Autonomous orchestration, agent workload and run reliability.",
        features: [
          "Active agents",
          "Running tasks",
          "Queued jobs",
          "Tool calls",
          "Failed runs",
          "Last run",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /lumaops/,
      {
        label: "LumaOps",
        description:
          "Operations workflows, execution demand and automation health.",
        features: [
          "Active workflows",
          "Executions",
          "Queued jobs",
          "Automation rate",
          "Failed runs",
          "Last run",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /openrgb/,
      {
        label: "OpenRGB",
        description:
          "Detected lighting devices, profiles and controller health.",
        features: [
          "Devices",
          "Active profiles",
          "LED zones",
          "Brightness",
          "Controller errors",
          "Uptime",
        ],
        credentialMode: "optional",
        recommended: false,
      },
    ],
    [
      /porkfolio/,
      {
        label: "Porkfolio",
        description:
          "Portfolio valuation, positions and market-data refresh health.",
        features: [
          "Portfolios",
          "Positions",
          "Portfolio value",
          "Daily change",
          "Price updates",
          "Errors",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /chimera/,
      {
        label: "Chimera",
        description: "Processing workload, sources and worker reliability.",
        features: [
          "Active workers",
          "Queued jobs",
          "Processed items",
          "Sources",
          "Errors",
          "Last run",
        ],
        credentialMode: "optional",
        recommended: false,
      },
    ],
    [
      /inspiring_carson|sha256:/,
      {
        label: "Legacy container",
        description:
          "Transparent health signals for an unnamed legacy container; rename it in DockDeck when identified.",
        features: [
          "Status",
          "Image",
          "CPU",
          "Memory",
          "Restart count",
          "Last seen",
        ],
        credentialMode: "optional",
        recommended: false,
      },
    ],
    [
      /dockdeck/,
      {
        label: "DockDeck",
        description: "Dashboard inventory, discovery and widget health.",
        features: [
          "Discovered apps",
          "Visible apps",
          "Active widgets",
          "Favorites",
          "Integration errors",
          "Version",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /evidencevault[^ ]*[-_ ]worker|evidencevault-worker/,
      {
        label: "EvidenceVault worker",
        description: "Evidence processing queue and worker throughput.",
        features: [
          "Queued jobs",
          "Active jobs",
          "Processed",
          "Failed jobs",
          "Processing time",
          "Last completed",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /evidencevault[^ ]*[-_ ]frontend|evidencevault-frontend/,
      {
        label: "EvidenceVault frontend",
        description: "Evidence portal sessions and client-side health.",
        features: [
          "Active sessions",
          "Page requests",
          "Client errors",
          "Response time",
          "Deploy version",
          "Uptime",
        ],
        credentialMode: "optional",
        recommended: false,
      },
    ],
    [
      /evidencevault[^ ]*[-_ ]backend|evidencevault-backend/,
      {
        label: "EvidenceVault API",
        description: "Case API activity and evidence ingestion health.",
        features: [
          "Cases",
          "Evidence items",
          "API requests",
          "Queued jobs",
          "Errors",
          "Version",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /postgres|mariadb/,
      {
        label: app.displayName,
        description: "Database capacity, connections and query health.",
        features: [
          "Connections",
          "Database size",
          "Transactions",
          "Slow queries",
          "Locks",
          "Version",
        ],
        credentialMode: "optional",
        recommended: false,
      },
    ],
    [
      /redis/,
      {
        label: app.displayName,
        description: "Cache utilization, clients and hit efficiency.",
        features: [
          "Keys",
          "Memory used",
          "Connected clients",
          "Cache hit rate",
          "Evictions",
          "Uptime",
        ],
        credentialMode: "optional",
        recommended: false,
      },
    ],
    [
      /adminer/,
      {
        label: "Adminer",
        description: "Database administration portal availability and usage.",
        features: [
          "Health",
          "Active sessions",
          "Requests",
          "Response time",
          "Errors",
          "Version",
        ],
        credentialMode: "optional",
        recommended: false,
      },
    ],
    [
      /audiodeck/,
      {
        label: "AudioDeck",
        description: "Audio library, playback and download activity.",
        features: [
          "Tracks",
          "Playlists",
          "Active streams",
          "Downloads",
          "Storage",
          "Errors",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /authentik-worker/,
      {
        label: "Authentik worker",
        description: "Identity background tasks and event processing.",
        features: [
          "Queued tasks",
          "Active tasks",
          "Completed tasks",
          "Failed tasks",
          "Security events",
          "Version",
        ],
        credentialMode: "optional",
        recommended: false,
      },
    ],
    [
      /flaresolverr/,
      {
        label: "FlareSolverr",
        description: "Browser challenge solver workload and reliability.",
        features: [
          "Active sessions",
          "Challenges solved",
          "Failed challenges",
          "Average duration",
          "Browser status",
          "Version",
        ],
        credentialMode: "optional",
        recommended: false,
      },
    ],
    [
      /geointel/,
      {
        label: "GeoIntel",
        description: "Geospatial ingestion, entities and alert activity.",
        features: [
          "Sources",
          "Entities",
          "Locations",
          "Active jobs",
          "Alerts",
          "Last ingest",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /infrabinder/,
      {
        label: "InfraBinder",
        description: "Infrastructure inventory, drift and synchronization.",
        features: [
          "Stacks",
          "Services",
          "Resources",
          "Drift detected",
          "Alerts",
          "Last sync",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /launchpad/,
      {
        label: "Launchpad",
        description: "Project delivery, build and deployment status.",
        features: [
          "Projects",
          "Active builds",
          "Queued tasks",
          "Last deployment",
          "Failed builds",
          "Version",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /netronome/,
      {
        label: "Netronome",
        description: "Network measurement runs and endpoint performance.",
        features: [
          "Targets",
          "Checks",
          "Latency",
          "Packet loss",
          "Failed checks",
          "Last run",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /opscenter-it-tools/,
      {
        label: "OpsCenter IT Tools",
        description: "Utility usage and operational service health.",
        features: [
          "Tool runs",
          "Active jobs",
          "Completed jobs",
          "Failed jobs",
          "Response time",
          "Version",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /postfix/,
      {
        label: "Postfix relay",
        description: "Mail queue, delivery and bounce health.",
        features: [
          "Queued mail",
          "Deferred",
          "Delivered",
          "Bounced",
          "Active connections",
          "Last delivery",
        ],
        credentialMode: "optional",
        recommended: false,
      },
    ],
    [
      /quizmonitor/,
      {
        label: "QuizMonitor",
        description: "Live quiz participation and event processing.",
        features: [
          "Active quizzes",
          "Participants",
          "Questions",
          "Answer events",
          "Errors",
          "Uptime",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /readmeabook/,
      {
        label: "ReadMeABook",
        description: "Book-to-audio conversion library and queue.",
        features: [
          "Books",
          "Chapters",
          "Audio generated",
          "Queued jobs",
          "Failed jobs",
          "Storage",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /spoortracker/,
      {
        label: "Spoortracker",
        description: "Tracked journeys, positions and delay events.",
        features: [
          "Tracked journeys",
          "Live positions",
          "Delay events",
          "Active alerts",
          "Last update",
          "Errors",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /tdarr[_-]node/,
      {
        label: "Tdarr node",
        description: "Transcode worker capacity and current throughput.",
        features: [
          "Workers",
          "Active transcodes",
          "Queue",
          "Transcode FPS",
          "GPU load",
          "Errors",
        ],
        credentialMode: "optional",
        recommended: false,
      },
    ],
    [
      /unpackerr/,
      {
        label: "Unpackerr",
        description: "Archive extraction queue and completion health.",
        features: [
          "Queued archives",
          "Extracting",
          "Completed",
          "Failed",
          "Processing time",
          "Last extraction",
        ],
        credentialMode: "optional",
        recommended: false,
      },
    ],
    [
      /watchtower/,
      {
        label: "Watchtower",
        description: "Container image scan and update reporting.",
        features: [
          "Monitored containers",
          "Updates available",
          "Updated containers",
          "Failed updates",
          "Last scan",
          "Version",
        ],
        credentialMode: "optional",
        recommended: false,
      },
    ],
    [
      /unraid-appops-gateway/,
      {
        label: "Unraid AppOps gateway",
        description: "Gateway traffic, routes and request health.",
        features: [
          "Routes",
          "Requests",
          "Active requests",
          "Response time",
          "Errors",
          "Uptime",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /projectbrain/,
      {
        label: "ProjectBrain",
        description: "Knowledge items, projects and background processing.",
        features: [
          "Projects",
          "Knowledge items",
          "Active jobs",
          "Recent activity",
          "Errors",
          "Storage",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /psforge/,
      {
        label: "PSForge",
        description: "Project build, artifact and release activity.",
        features: [
          "Projects",
          "Builds",
          "Queued builds",
          "Artifacts",
          "Failed builds",
          "Last release",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /unraid-progressive-web-app/,
      {
        label: "Unraid PWA",
        description: "Mobile Unraid portal health and usage.",
        features: [
          "Active sessions",
          "Requests",
          "Notifications",
          "Response time",
          "Errors",
          "Version",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /rickroll/,
      {
        label: "Rickroll",
        description: "Request and visitor activity for the redirect service.",
        features: [
          "Visits",
          "Unique clients",
          "Requests",
          "Response time",
          "Errors",
          "Uptime",
        ],
        credentialMode: "optional",
        recommended: false,
      },
    ],
    [
      /widefrog/,
      {
        label: "Widefrog",
        description: "Project portfolio and delivery activity.",
        features: [
          "Projects",
          "Deployments",
          "Active work",
          "Recent activity",
          "Errors",
          "Version",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /anythingllm|litellm/,
      {
        label: app.displayName,
        description:
          "Workspace, model and generation workload from a custom read endpoint.",
        features: [
          "Workspaces",
          "Chats",
          "Models",
          "Tokens",
          "Errors",
          "Latency",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /komga/,
      {
        label: "Komga",
        description:
          "Comic and ebook library depth, unread work and recent additions.",
        features: [
          "Libraries",
          "Series",
          "Books",
          "Unread",
          "Recently added",
          "Disk usage",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /romm/,
      {
        label: "RomM",
        description: "ROM library coverage and platform activity.",
        features: [
          "Games",
          "Platforms",
          "Saves",
          "Firmware",
          "Recent additions",
          "Storage",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /metube/,
      {
        label: "MeTube",
        description: "Download queue, active jobs and completed media.",
        features: [
          "Queued",
          "Active",
          "Completed",
          "Download speed",
          "Errors",
          "Storage",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /slskd/,
      {
        label: "slskd",
        description: "Soulseek transfer queues and live throughput.",
        features: [
          "Downloads",
          "Uploads",
          "Queued",
          "Download speed",
          "Upload speed",
          "Connection",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /mylar/,
      {
        label: "Mylar3",
        description: "Comic collection, wanted issues and download activity.",
        features: [
          "Comics",
          "Wanted issues",
          "Snatched",
          "Downloaded",
          "Errors",
          "Version",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /stirling/,
      {
        label: "Stirling PDF",
        description: "PDF processing availability and workload.",
        features: [
          "API status",
          "Active jobs",
          "Completed jobs",
          "Failed jobs",
          "Processing time",
          "Version",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /gpu-hot/,
      {
        label: "GPU Hot",
        description: "GPU thermal and utilization telemetry.",
        features: [
          "GPU temperature",
          "GPU utilization",
          "VRAM used",
          "Power draw",
          "Fan speed",
          "Encoder load",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /unraid-stats|system-monitor/,
      {
        label: app.displayName,
        description: "Host sensors, load and storage telemetry.",
        features: [
          "CPU",
          "Memory",
          "Temperature",
          "Storage",
          "Network",
          "Uptime",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /grimmory|hivekeep/,
      {
        label: app.displayName,
        description: "Library and collection activity for this service.",
        features: [
          "Items",
          "Collections",
          "Recently added",
          "Active users",
          "Storage",
          "Errors",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /leafwiki/,
      {
        label: "LeafWiki",
        description: "Wiki content and editing activity.",
        features: [
          "Pages",
          "Edits",
          "Users",
          "Recent changes",
          "Storage",
          "Errors",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /listenarr/,
      {
        label: "Listenarr",
        description: "Audio acquisition queue and library progress.",
        features: [
          "Queue",
          "Wanted",
          "Grabbed",
          "Imported",
          "Warnings",
          "Version",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /organizr/,
      {
        label: "Organizr",
        description: "Portal availability, users and integrated services.",
        features: [
          "Services",
          "Users",
          "Active sessions",
          "Bookmarks",
          "Errors",
          "Version",
        ],
        credentialMode: "optional",
        recommended: false,
      },
    ],
    [
      /retroarch|pokemon|ps4-http/,
      {
        label: app.displayName,
        description: "Gaming library and runtime activity.",
        features: [
          "Games",
          "Platforms",
          "Sessions",
          "Recent activity",
          "Storage",
          "Health",
        ],
        credentialMode: "optional",
        recommended: false,
      },
    ],
    [
      /evidencevault/,
      {
        label: app.displayName,
        description: "Evidence ingestion and processing pipeline health.",
        features: [
          "Cases",
          "Evidence items",
          "Queued jobs",
          "Processed",
          "Failed jobs",
          "Storage",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
    [
      /media-codec/,
      {
        label: "Media Codec Dashboard",
        description: "Media analysis and codec inventory.",
        features: [
          "Files scanned",
          "Video codecs",
          "Audio codecs",
          "HDR items",
          "Queued scans",
          "Errors",
        ],
        credentialMode: "optional",
        recommended: true,
      },
    ],
  ];
  return profiles.find(([pattern]) => pattern.test(value))?.[1] ?? null;
}
