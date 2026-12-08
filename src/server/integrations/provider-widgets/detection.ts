import type { ProviderKind } from "../../../shared/contracts.js";

export function detectProvider(name: string): ProviderKind | null {
  const value = name.toLowerCase();
  const tokens = value.split(/[^a-z0-9]+/).filter(Boolean);
  const has = (...candidates: string[]) =>
    tokens.some((token) => candidates.includes(token));
  if (has("adguard", "adguardhome")) return "adguard";
  if (has("jdownloader", "jdownloader2")) return "jdownloader";
  if (has("qbittorrent")) return "qbittorrent";
  if (has("deluge")) return "deluge";
  if (has("tdarr") && !has("node")) return "tdarr";
  if (has("gitea")) return "gitea";
  if (has("jellyfin")) return "jellyfin";
  if (has("overseerr", "jellyseerr", "seerr")) return "seerr";
  if (has("prowlarr")) return "prowlarr";
  if (has("bazarr")) return "bazarr";
  if (has("authentik") && !has("worker")) return "authentik";
  if (has("vaultwarden")) return "vaultwarden";
  if (has("portainer", "portainerce")) return "portainer";
  if (has("grafana")) return "grafana";
  if (has("prometheus")) return "prometheus";
  if (has("nextcloud")) return "nextcloud";
  if (has("audiobookshelf")) return "audiobookshelf";
  if (has("netdata")) return "netdata";
  if (has("peertube")) return "peertube";
  if (
    has("nginxproxymanager", "nginxproxy") ||
    /nginx[^a-z0-9]*proxy[^a-z0-9]*manager/.test(value)
  )
    return "npm";
  if (has("tautulli")) return "tautulli";
  if (has("plex", "plexpass")) return "plex";
  if (
    has("immich") &&
    !has("postgres", "postgresql", "redis", "database", "machinelearning") &&
    !/machine[^a-z0-9]*learning/.test(value)
  )
    return "immich";
  if (has("paperless", "paperlessngx")) return "paperless";
  if (has("ollama")) return "ollama";
  if (has("glances")) return "glances";
  if (
    has("homeassistant") ||
    /(?:^|[^a-z0-9])home[^a-z0-9]+assistant(?:[^a-z0-9]|$)/.test(value)
  )
    return "homeAssistant";
  if (has("sonarr", "radarr", "lidarr")) return "arr";
  return null;
}
