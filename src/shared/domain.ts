import type {
  Category,
  DockApp,
  Favorite,
  ServerWidgetMetric,
} from "./contracts.js";

export interface DockerPort {
  PrivatePort: number;
  PublicPort?: number;
  Type?: string;
}

export interface DockerNetwork {
  IPAddress?: string;
}

export function normalizeUrl(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  const candidate = value.trim();
  if (!/^https?:\/\//i.test(candidate)) {
    try {
      return new URL(`http://${candidate}`).toString().replace(/\/$/, "");
    } catch {
      return null;
    }
  }
  try {
    const url = new URL(candidate);
    return ["http:", "https:"].includes(url.protocol)
      ? url.toString().replace(/\/$/, "")
      : null;
  } catch {
    return null;
  }
}

export function resolveUnraidWebUi(
  template: string | null | undefined,
  host: string,
  ports: DockerPort[] = [],
): string | null {
  if (!template) return null;
  let resolved = template
    .trim()
    .replaceAll("[IP]", host)
    .replaceAll("[HOST]", host);
  resolved = resolved.replace(/\[PORT:(\d+)\]/g, (_, privatePort: string) => {
    const binding = ports.find(
      (port) =>
        port.PrivatePort === Number(privatePort) &&
        port.PublicPort !== undefined,
    );
    const publishedPorts = new Set(
      ports
        .filter(
          (port) =>
            port.PublicPort !== undefined && (port.Type ?? "tcp") === "tcp",
        )
        .map((port) => port.PublicPort as number),
    );
    return String(
      binding?.PublicPort ??
        (publishedPorts.size === 1
          ? publishedPorts.values().next().value
          : undefined) ??
        privatePort,
    );
  });
  resolved = resolved.replace(
    /\[PORT\]/g,
    String(ports.find((port) => port.PublicPort)?.PublicPort ?? "80"),
  );
  return normalizeUrl(resolved);
}

export function resolveUnraidIcon(
  template: string | null | undefined,
  host: string,
  ports: DockerPort[] = [],
): string | null {
  if (!template?.trim()) return null;
  const normalizedPath = template.trim().replaceAll("\\", "/");
  const dockerManIcon = normalizedPath.match(
    /^\/boot\/config\/plugins\/dockerMan\/images\/([^/]+)$/i,
  );
  if (dockerManIcon?.[1])
    return `/api/icons/${encodeURIComponent(dockerManIcon[1])}`;
  if (normalizedPath.startsWith("/"))
    return normalizeUrl(`http://${host}${normalizedPath}`);
  return resolveUnraidWebUi(normalizedPath, host, ports);
}

export function resolveContainerHost(
  unraidHost: string,
  networks: Record<string, DockerNetwork> = {},
): string {
  const lanNetwork = Object.entries(networks).find(
    ([name, network]) => /^br\d*$/i.test(name) && network.IPAddress?.trim(),
  );
  return lanNetwork?.[1].IPAddress?.trim() ?? unraidHost;
}

export function effectiveAppUrl(
  app: DockApp,
  externalAccess: boolean,
): string | null {
  if (externalAccess)
    return (
      app.externalUrlOverride ??
      app.externalUrl ??
      app.localUrlOverride ??
      app.localUrl
    );
  return app.localUrlOverride ?? app.localUrl;
}

export type SearchItem = {
  id: string;
  name: string;
  url: string;
  kind: "app" | "favorite" | "server";
  detail: string;
  hidden?: boolean;
};

function searchable(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase();
}

export function searchItems(
  query: string,
  apps: DockApp[],
  favorites: Favorite[],
  externalAccess = false,
  categories: Category[] = [],
  server: ServerWidgetMetric | null = null,
): SearchItem[] {
  const needle = searchable(query.trim());
  if (!needle) return [];
  const categoriesById = new Map(
    categories.map((category) => [category.id, category.name]),
  );
  const appResults = apps.flatMap<SearchItem>((app) => {
    const url = effectiveAppUrl(app, externalAccess);
    const category = app.categoryId
      ? (categoriesById.get(app.categoryId) ?? "")
      : "";
    const haystack = searchable(
      [
        app.displayName,
        app.technicalName,
        app.image ?? "",
        app.localUrl ?? "",
        app.localUrlOverride ?? "",
        app.externalUrl ?? "",
        app.externalUrlOverride ?? "",
        category,
      ].join(" "),
    );
    if (!url || !haystack.includes(needle)) return [];
    return [
      {
        id: app.id,
        name: app.displayName,
        url,
        kind: "app",
        detail: category || app.technicalName,
        hidden: !app.visible,
      },
    ];
  });
  const favoriteResults = favorites
    .filter((favorite) => {
      const category = favorite.categoryId
        ? (categoriesById.get(favorite.categoryId) ?? "")
        : "";
      return searchable(
        `${favorite.name} ${favorite.url} ${category}`,
      ).includes(needle);
    })
    .map<SearchItem>((favorite) => ({
      id: favorite.id,
      name: favorite.name,
      url: favorite.url,
      kind: "favorite" as const,
      detail: favorite.categoryId
        ? (categoriesById.get(favorite.categoryId) ?? "Favorite")
        : "Favorite",
    }));
  const serverResults: SearchItem[] =
    server &&
    searchable(
      `${server.hostName} ${server.operatingSystem} ${server.url} Unraid Tower server`,
    ).includes(needle)
      ? [
          {
            id: "unraid-server",
            name: server.hostName,
            url: server.url,
            kind: "server",
            detail: server.operatingSystem,
          },
        ]
      : [];
  return [...serverResults, ...appResults, ...favoriteResults]
    .sort((a, b) => {
      const aName = searchable(a.name);
      const bName = searchable(b.name);
      return (
        Number(bName === needle) - Number(aName === needle) ||
        Number(bName.startsWith(needle)) - Number(aName.startsWith(needle)) ||
        Number(a.hidden ?? false) - Number(b.hidden ?? false) ||
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
      );
    })
    .slice(0, 12);
}

export function googleSearchUrl(query: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(query.trim())}`;
}

export function favoriteIconUrl(
  favorite: Pick<Favorite, "url" | "icon">,
): string | null {
  if (favorite.icon?.trim()) return favorite.icon.trim();
  try {
    return new URL("/favicon.ico", favorite.url).toString();
  } catch {
    return null;
  }
}

export interface FavoriteFolder {
  id: string;
  name: string;
  favorites: Favorite[];
}

export function groupFavoritesIntoFolders(
  favorites: Favorite[],
  categories: Category[],
): FavoriteFolder[] {
  const sortedFavorites = sortByPosition(favorites);
  const knownCategoryIds = new Set(categories.map((category) => category.id));
  const folders = sortByPosition(categories).flatMap<FavoriteFolder>(
    (category) => {
      const items = sortedFavorites.filter(
        (favorite) => favorite.categoryId === category.id,
      );
      return items.length
        ? [{ id: category.id, name: category.name, favorites: items }]
        : [];
    },
  );
  const ungrouped = sortedFavorites.filter(
    (favorite) =>
      !favorite.categoryId || !knownCategoryIds.has(favorite.categoryId),
  );
  return ungrouped.length
    ? [
        ...folders,
        {
          id: "ungrouped",
          name: "Losse favorieten",
          favorites: ungrouped,
        },
      ]
    : folders;
}

const categoryRules: Array<{ name: string; pattern: RegExp }> = [
  {
    name: "Databases & Storage",
    pattern:
      /adminer|postgres|mariadb|mysql|mongo(?:db)?|redis|valkey|database|storage|timescale|influxdb|elasticsearch/,
  },
  {
    name: "AI & ML",
    pattern:
      /anythingllm|ollama|open.?webui|litellm|stable.?diffusion|comfyui|invokeai|automatic1111|localai/,
  },
  {
    name: "Security & Identity",
    pattern:
      /authentik|authelia|vaultwarden|bitwarden|adguard|pihole|crowdsec|fail2ban|wazuh|security|identity/,
  },
  {
    name: "Downloads",
    pattern:
      /deluge|jdownloader|qbittorrent|transmission|sabnzbd|nzbget|slskd|flaresolverr|unpackerr|aria2|pyload/,
  },
  {
    name: "Books & Documents",
    pattern:
      /audiobookshelf|paperless|stirling|readmeabook|grimmory|komga|kavita|calibre|leafwiki|bookstack|wiki|document|pdf/,
  },
  {
    name: "Photos",
    pattern: /immich|photoprism|librephotos|piwigo|photoshow|photo.?view/,
  },
  {
    name: "Home & Automation",
    pattern:
      /home.?assistant|node.?red|zigbee|zwave|esphome|mosquitto|homebridge|n8n|automation/,
  },
  {
    name: "Monitoring",
    pattern:
      /glances|netdata|grafana|prometheus|zabbix|uptime|monitor|gpu.?hot|unraid.?stats|scrutiny|healthchecks/,
  },
  {
    name: "Network & Admin",
    pattern:
      /nginx.?proxy|proxy.?manager|portainer|traefik|caddy|cloudflare|wireguard|tailscale|unraid.?appops|postfix|mail.?relay|network/,
  },
  {
    name: "Games & Emulation",
    pattern: /retroarch|romm|emulat|pokemon|minecraft|steam|game.?server/,
  },
  {
    name: "Media",
    pattern:
      /plex|jellyfin|emby|tautulli|sonarr|radarr|lidarr|prowlarr|bazarr|seerr|audiodeck|listenarr|mylar|peertube|tdarr|metube|media.?codec/,
  },
  {
    name: "Tools & Productivity",
    pattern:
      /organizr|opscenter|it.?tools|nextcloud|syncthing|filebrowser|homepage|dashy|heimdall/,
  },
  {
    name: "Experiments & Archived",
    pattern: /benchmark|legacy|archive|sandbox|prototype|experiment/,
  },
  {
    name: "Infrastructure",
    pattern:
      /watchtower|hivekeep|chimera|drop.?oss|infrastructure|infra.?service/,
  },
  {
    name: "Development & Projects",
    pattern:
      /dockdeck|gitea|gitlab|forgejo|blockpilot|geointel|evidencevault|infrabinder|lumaops|mcop|netronome|projectbrain|project.?launchpad|psforge|rickroll|spoortracker|vacatureradar|widefrog|github|code.?server/,
  },
];

/**
 * Suggests one of DockDeck's canonical categories from stable container
 * metadata. Unknown services deliberately return null so a bulk organization
 * pass never guesses over a user's existing choice.
 */
export function inferAppCategoryName(
  app: Pick<DockApp, "technicalName" | "displayName" | "image">,
): string | null {
  const haystack = searchable(
    `${app.technicalName} ${app.displayName} ${app.image ?? ""}`,
  );
  return (
    categoryRules.find(({ pattern }) => pattern.test(haystack))?.name ?? null
  );
}

export type ServiceKind =
  | "dns"
  | "media"
  | "photos"
  | "automation"
  | "downloads"
  | "monitoring"
  | "code"
  | "ai"
  | "documents"
  | "security"
  | "service";

export function inferServiceKind(name: string): ServiceKind {
  const normalized = name.toLowerCase();
  if (/adguard|pihole|dns/.test(normalized)) return "dns";
  if (/plex|jellyfin|emby|audiobook|komga|romm|peertube/.test(normalized))
    return "media";
  if (/immich|photo/.test(normalized)) return "photos";
  if (
    /home.?assistant|sonarr|radarr|lidarr|bazarr|prowlarr|seerr/.test(
      normalized,
    )
  )
    return "automation";
  if (/deluge|torrent|qbittorrent|jdownloader|metube|slskd/.test(normalized))
    return "downloads";
  if (/glances|netdata|monitor|grafana|uptime/.test(normalized))
    return "monitoring";
  if (/gitea|gitlab|forge|code/.test(normalized)) return "code";
  if (/ollama|litellm|anythingllm|chroma|searxng/.test(normalized)) return "ai";
  if (/paperless|stirling|leafwiki|readmeabook/.test(normalized))
    return "documents";
  if (/authentik|vaultwarden|nginx.?proxy|portainer/.test(normalized))
    return "security";
  return "service";
}

export function matchNpmHost(appName: string, hosts: string[]): string | null {
  const normalized = appName.toLowerCase().replace(/[^a-z0-9]/g, "");
  const matches = hosts.filter((host) => {
    const firstLabel =
      host
        .split(".")[0]
        ?.toLowerCase()
        .replace(/[^a-z0-9]/g, "") ?? "";
    return (
      firstLabel === normalized ||
      normalized.includes(firstLabel) ||
      firstLabel.includes(normalized)
    );
  });
  return matches.length === 1 ? `https://${matches[0]}` : null;
}

export function sortByPosition<
  T extends { sortOrder: number; name?: string; displayName?: string },
>(items: T[]): T[] {
  return [...items].sort(
    (a, b) =>
      a.sortOrder - b.sortOrder ||
      (a.name ?? a.displayName ?? "").localeCompare(
        b.name ?? b.displayName ?? "",
        undefined,
        { sensitivity: "base" },
      ),
  );
}

const knownAppNames: Record<string, string> = {
  plexpass: "Plex",
  plex: "Plex",
  homeassistant: "Home Assistant",
  "paperless-ngx": "Paperless-ngx",
  "adguard-home": "AdGuard Home",
  audiobookshelf: "Audiobookshelf",
  nginxproxymanager: "Nginx Proxy Manager",
  "stirling-pdf": "Stirling PDF",
  stirlingpdf: "Stirling PDF",
  metube: "MeTube",
  qbittorrent: "qBittorrent",
  slskd: "slskd",
};

const knownWords: Record<string, string> = {
  itworx: "ITWorx",
  api: "API",
  mcp: "MCP",
  ui: "UI",
  db: "DB",
  pdf: "PDF",
  gpu: "GPU",
  ai: "AI",
};

/**
 * Presentation-only label. Names a template or operator chose (anything that
 * differs from the technical name or contains capitals) are kept verbatim;
 * untouched lowercase container names lose registry prefixes and compose
 * replica suffixes and get title case. Stored records are never changed.
 */
export function friendlyAppName(
  displayName: string,
  technicalName: string,
): string {
  if (displayName !== technicalName || /[A-Z]/.test(displayName))
    return displayName;
  const base = displayName
    .replace(/^(?:binhex|linuxserver|lscr|ghcr)[-_.]/, "")
    .replace(/[-_]\d+$/, "");
  if (Object.hasOwn(knownAppNames, base)) return knownAppNames[base]!;
  const words = base.split(/[-_.\s]+/).filter(Boolean);
  if (words.length === 0) return displayName;
  return words
    .map((word) =>
      Object.hasOwn(knownWords, word)
        ? knownWords[word]
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(" ");
}

export function appMonogram(name: string) {
  const words = name
    .trim()
    .split(/[\s\-_.]+/)
    .filter(Boolean);
  if (words.length === 0) return "?";
  const letters =
    words.length > 1
      ? `${words[0]!.charAt(0)}${words[1]!.charAt(0)}`
      : words[0]!.slice(0, 2);
  return letters.toUpperCase();
}
