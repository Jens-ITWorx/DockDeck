export interface PersonalProjectCandidate {
  technicalName: string;
  displayName: string;
  image: string | null;
}

const thirdPartyServices = new Set([
  "adminer",
  "alpine",
  "bazarr",
  "busybox",
  "caddy",
  "code-server",
  "debian",
  "deluge",
  "docker",
  "flaresolverr",
  "grafana",
  "haproxy",
  "home-assistant",
  "homeassistant",
  "httpd",
  "immich-machine-learning",
  "immich-server",
  "influxdb",
  "jellyfin",
  "jellyseerr",
  "lidarr",
  "mariadb",
  "memcached",
  "minecraft-server",
  "mongo",
  "mongodb",
  "mysql",
  "n8n",
  "nextcloud",
  "nginx",
  "node",
  "paperless-ngx",
  "plex",
  "postgres",
  "prometheus",
  "prowlarr",
  "python",
  "qbittorrent",
  "radarr",
  "readarr",
  "redis",
  "registry",
  "sabnzbd",
  "sonarr",
  "tautulli",
  "traefik",
  "transmission",
  "ubuntu",
  "valkey",
  "vaultwarden",
  "watchtower",
]);

const thirdPartyNamespaces = new Set([
  "binhex",
  "containrrr",
  "crazymax",
  "hotio",
  "ich777",
  "itzg",
  "jlesage",
  "linuxserver",
  "linuxserver.io",
  "portainer",
  "qmcgaw",
]);

interface ParsedImage {
  repository: string;
  path: string[];
  tag: string | null;
}

function parseImage(image: string | null): ParsedImage | null {
  const reference = image?.trim().toLocaleLowerCase().split("@", 1)[0] ?? "";
  if (!reference) return null;

  const lastSlash = reference.lastIndexOf("/");
  const tagSeparator = reference.lastIndexOf(":");
  const hasTag = tagSeparator > lastSlash;
  const repository = hasTag ? reference.slice(0, tagSeparator) : reference;
  const path = repository.split("/").filter(Boolean);
  if (!path.length) return null;

  const first = path[0] ?? "";
  const hasRegistry =
    path.length > 1 &&
    (first.includes(".") || first.includes(":") || first === "localhost");

  return {
    repository,
    path: hasRegistry ? path.slice(1) : path,
    tag: hasTag ? reference.slice(tagSeparator + 1) : null,
  };
}

function normalizedName(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase()
    .replace(/[-_]\d+$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function isThirdPartyService(value: string): boolean {
  const normalized = normalizedName(value);
  for (const service of thirdPartyServices) {
    if (
      normalized === service ||
      normalized.startsWith(`${service}-`) ||
      normalized.endsWith(`-${service}`) ||
      normalized.includes(`-${service}-`)
    ) {
      return true;
    }
  }
  return false;
}

function isThirdPartyImage(
  candidate: PersonalProjectCandidate,
  image: ParsedImage | null,
): boolean {
  if (
    [candidate.technicalName, candidate.displayName].some(isThirdPartyService)
  ) {
    return true;
  }
  if (!image) return false;

  const repositoryName = image.path.at(-1) ?? "";
  return (
    isThirdPartyService(repositoryName) ||
    image.path.slice(0, -1).some((part) => thirdPartyNamespaces.has(part))
  );
}

function isFirstPartyNamespace(image: ParsedImage): boolean {
  const namespace = image.path[0];
  return namespace === "itworx" || namespace === "local";
}

/**
 * Makes a conservative first suggestion for a newly discovered app. The
 * repository persists this value only on insert, so later manual choices win
 * over every subsequent discovery result.
 */
export function inferPersonalProject(
  candidate: PersonalProjectCandidate,
): boolean {
  const image = parseImage(candidate.image);
  if (isThirdPartyImage(candidate, image)) return false;

  const technicalName = candidate.technicalName.trim().toLocaleLowerCase();
  if (/^itworx(?:[-_]|$)/.test(technicalName)) return true;
  if (image && isFirstPartyNamespace(image)) return true;

  if (!image || image.path.length !== 1) return false;
  const imageName = normalizedName(image.path[0] ?? "");
  const names = [candidate.technicalName, candidate.displayName]
    .map(normalizedName)
    .filter((name) => name.length >= 5);

  // An unqualified image that closely matches the container or template name
  // is the only local-build signal accepted without an explicit first-party
  // namespace. A :local tag by itself is never enough.
  return names.includes(imageName) && imageName.length >= 5;
}
