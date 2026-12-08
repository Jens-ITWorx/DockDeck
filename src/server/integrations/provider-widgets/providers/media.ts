import type {
  DockApp,
  ProviderKind,
  ProviderWidget,
} from "../../../../shared/contracts.js";
import type { ProviderConfig, JsonObject } from "../types.js";
import {
  now,
  providerUrl,
  number,
  compact,
  bytes,
  fields,
  fetchJson,
} from "../shared.js";

export function configureMediaProvider(
  app: DockApp,
  kind: ProviderKind,
): ProviderConfig | null {
  if (kind === "jellyfin") {
    const url = providerUrl(app, "JELLYFIN_URL");
    const token = process.env.JELLYFIN_API_KEY;
    return {
      kind,
      label: "Jellyfin",
      url,
      headers: token ? { "X-Emby-Token": token } : {},
      requiredEnvironment: ["JELLYFIN_URL", "JELLYFIN_API_KEY"],
      credentialFields: fields(["JELLYFIN_URL", "JELLYFIN_API_KEY"]),
      configured: Boolean(url && token),
    };
  }

  if (kind === "audiobookshelf") {
    const url = providerUrl(app, "AUDIOBOOKSHELF_URL");
    const token = process.env.AUDIOBOOKSHELF_TOKEN;
    return {
      kind,
      label: "Audiobookshelf",
      url,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      requiredEnvironment: ["AUDIOBOOKSHELF_URL", "AUDIOBOOKSHELF_TOKEN"],
      credentialFields: fields(["AUDIOBOOKSHELF_URL", "AUDIOBOOKSHELF_TOKEN"]),
      configured: Boolean(url && token),
    };
  }

  if (kind === "plex") {
    const url = providerUrl(app, "PLEX_URL");
    const token = process.env.PLEX_TOKEN;
    return {
      kind,
      label: "Plex",
      url,
      headers: token
        ? {
            "X-Plex-Token": token,
            "X-Plex-Product": "DockDeck",
            "X-Plex-Client-Identifier": "dockdeck-readonly-widgets",
          }
        : {},
      requiredEnvironment: ["PLEX_URL", "PLEX_TOKEN"],
      credentialFields: fields(["PLEX_URL", "PLEX_TOKEN"]),
      configured: Boolean(url && token),
    };
  }

  if (kind === "immich") {
    const url = providerUrl(app, "IMMICH_URL");
    const key = process.env.IMMICH_API_KEY;
    return {
      kind,
      label: "Immich",
      url,
      headers: key ? { "x-api-key": key } : {},
      requiredEnvironment: ["IMMICH_URL", "IMMICH_API_KEY"],
      credentialFields: fields(["IMMICH_URL", "IMMICH_API_KEY"]),
      configured: Boolean(url && key),
    };
  }

  if (kind === "tautulli") {
    const url = providerUrl(app, "TAUTULLI_URL");
    const key = process.env.TAUTULLI_API_KEY;
    return {
      kind,
      label: "Tautulli",
      url,
      headers: {},
      requiredEnvironment: ["TAUTULLI_URL", "TAUTULLI_API_KEY"],
      credentialFields: fields(["TAUTULLI_URL", "TAUTULLI_API_KEY"]),
      configured: Boolean(url && key),
    };
  }
  return null;
}

export async function readMediaWidget(
  config: ProviderConfig,
): Promise<ProviderWidget | null> {
  const base = config.url as string;
  if (config.kind === "audiobookshelf") {
    const payload = await fetchJson<{
      libraries?: Array<{
        mediaType?: string;
        stats?: { totalItems?: number };
      }>;
    }>(`${base}/api/libraries`, config.headers);
    const libraries = payload.libraries ?? [];
    const books = libraries.filter((item) => item.mediaType === "book");
    const podcasts = libraries.filter((item) => item.mediaType === "podcast");
    const totalItems = libraries.reduce(
      (total, item) => total + number(item.stats?.totalItems),
      0,
    );
    return {
      kind: config.kind,
      label: config.label,
      summary: `${libraries.length} media libraries available`,
      stats: [
        { label: "Libraries", value: String(libraries.length) },
        { label: "Books", value: String(books.length) },
        { label: "Podcasts", value: String(podcasts.length) },
        { label: "Library items", value: compact(totalItems) },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }

  if (config.kind === "peertube") {
    const [videos, configData] = await Promise.all([
      fetchJson<{
        total?: number;
        data?: Array<{ isLive?: boolean; views?: number }>;
      }>(`${base}/api/v1/videos?count=25&isLocal=true`, config.headers),
      fetchJson<JsonObject>(`${base}/api/v1/config`, config.headers),
    ]);
    const items = videos.data ?? [];
    return {
      kind: config.kind,
      label: config.label,
      summary: `${compact(number(videos.total))} local videos published`,
      stats: [
        { label: "Local videos", value: compact(number(videos.total)) },
        {
          label: "Live now",
          value: String(items.filter((item) => item.isLive).length),
        },
        {
          label: "Recent views",
          value: compact(
            items.reduce((sum, item) => sum + number(item.views), 0),
          ),
        },
        {
          label: "Version",
          value:
            typeof configData.serverVersion === "string"
              ? configData.serverVersion
              : "—",
        },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }

  if (config.kind === "jellyfin") {
    const [sessions, counts] = await Promise.all([
      fetchJson<Array<{ NowPlayingItem?: unknown }>>(
        `${base}/Sessions`,
        config.headers,
      ),
      fetchJson<JsonObject>(`${base}/Items/Counts`, config.headers),
    ]);
    const playing = sessions.filter((session) => session.NowPlayingItem).length;
    return {
      kind: config.kind,
      label: config.label,
      summary: playing
        ? `${playing} active playback sessions`
        : "No active playback",
      stats: [
        {
          label: "Sessions",
          value: String(playing),
          tone: playing ? "positive" : "default",
        },
        { label: "Movies", value: compact(number(counts.MovieCount)) },
        { label: "Episodes", value: compact(number(counts.EpisodeCount)) },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }

  if (config.kind === "plex") {
    const [sessions, libraries] = await Promise.all([
      fetchJson<{
        MediaContainer?: { size?: number; Metadata?: JsonObject[] };
      }>(`${base}/status/sessions`, config.headers),
      fetchJson<{ MediaContainer?: { size?: number } }>(
        `${base}/library/sections`,
        config.headers,
      ),
    ]);
    const items = sessions.MediaContainer?.Metadata ?? [];
    const transcodes = items.filter((item) =>
      Boolean(item.TranscodeSession),
    ).length;
    return {
      kind: config.kind,
      label: config.label,
      summary: items.length
        ? `${items.length} active stream${items.length === 1 ? "" : "s"}`
        : "No active streams",
      stats: [
        {
          label: "Streams",
          value: String(sessions.MediaContainer?.size ?? items.length),
          tone: items.length ? "positive" : "default",
        },
        { label: "Transcodes", value: String(transcodes) },
        {
          label: "Libraries",
          value: String(libraries.MediaContainer?.size ?? 0),
        },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }

  if (config.kind === "immich") {
    const apiBase = base.endsWith("/api") ? base : `${base}/api`;
    const data = await fetchJson<JsonObject>(
      `${apiBase}/server/statistics`,
      config.headers,
    );
    const photos = number(data.photos);
    const videos = number(data.videos);
    return {
      kind: config.kind,
      label: config.label,
      summary: `${compact(photos + videos)} memories protected`,
      stats: [
        { label: "Photos", value: compact(photos) },
        { label: "Videos", value: compact(videos) },
        { label: "Storage", value: bytes(number(data.usage)) },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }

  if (config.kind === "tautulli") {
    const key = process.env.TAUTULLI_API_KEY as string;
    const result = await fetchJson<{
      response?: { data?: JsonObject; result?: string };
    }>(
      `${base}/api/v2?apikey=${encodeURIComponent(key)}&cmd=get_activity`,
      config.headers,
    );
    const data = result.response?.data ?? {};
    if (result.response?.result !== "success")
      throw new Error("Tautulli API did not return success");
    const streams = number(data.stream_count);
    const transcodes = number(data.stream_count_transcode);
    return {
      kind: config.kind,
      label: config.label,
      summary: streams
        ? `${streams} active Plex stream${streams === 1 ? "" : "s"}`
        : "No active Plex streams",
      stats: [
        {
          label: "Streams",
          value: String(streams),
          tone: streams ? "positive" : "default",
        },
        { label: "Transcodes", value: String(transcodes) },
        {
          label: "Bandwidth",
          value: `${compact(number(data.total_bandwidth))} Kbps`,
        },
      ],
      updatedAt: now(),
      freshness: "fresh",
    };
  }
  return null;
}
