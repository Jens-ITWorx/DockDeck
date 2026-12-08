import { ArrowUpRight, Box, Globe2 } from "lucide-react";
import type { DockApp, Favorite } from "../../shared/contracts";
import {
  effectiveAppUrl,
  favoriteIconUrl,
  friendlyAppName,
} from "../../shared/domain";
import { makeLaunchKey, type LaunchKey } from "../launch-history";
import { getInventoryStatusCheck, statusLabel } from "../inventory-status";
import { ServiceIcon } from "./ServiceIcon";

const serviceDescriptions: Array<[RegExp, string]> = [
  [/plex/i, "Media server & streaming"],
  [/jellyfin/i, "De vrije software mediaserver"],
  [/sonarr/i, "PVR voor tv-series"],
  [/radarr/i, "PVR voor films"],
  [/home.?assistant|ha-core/i, "Centrale automatisering"],
  [/adguard|pihole|pi-hole/i, "Netwerkbeveiliging & filter"],
  [/nextcloud/i, "Bestandshosting"],
  [/gitea|github|gitlab/i, "Code en samenwerking"],
  [/immich/i, "Foto's en herinneringen"],
  [/paperless/i, "Documenten en archief"],
];

function describeService(app: DockApp, categoryName: string) {
  const haystack = `${app.displayName} ${app.technicalName}`;
  return (
    serviceDescriptions.find(([pattern]) => pattern.test(haystack))?.[1] ??
    categoryName
  );
}

export function AppTile({
  app,
  externalAccess,
  showStatus,
  pollingIntervalMs = 30_000,
  index,
  categoryName,
  variant = "standard",
  onLaunch,
}: {
  app: DockApp;
  externalAccess: boolean;
  showStatus: boolean;
  pollingIntervalMs?: number;
  index: number;
  categoryName: string;
  variant?: "standard" | "feature";
  onLaunch?: (key: LaunchKey) => void;
}) {
  const url = effectiveAppUrl(app, externalAccess);
  const name = friendlyAppName(app.displayName, app.technicalName);
  const check = showStatus ? getInventoryStatusCheck(app.lastChecked) : null;
  const stale = check && check.ageMs >= 2 * pollingIntervalMs;
  const statusDetails = check
    ? `Inventarisstatus gecontroleerd ${check.spokenAge} (${check.exactTime}).`
    : "Tijdstip van de laatste inventarisstatus is onbekend.";
  const content = (
    <>
      <ServiceIcon
        name={name}
        icon={app.icon}
        hint={`${app.technicalName} ${app.image ?? ""}`}
        index={index}
      />
      <span className="tile-copy">
        <strong title={name}>{name}</strong>
        <small>{describeService(app, categoryName)}</small>
      </span>
      {showStatus && (
        <span className={`tile-status ${app.status}`} title={statusDetails}>
          <span aria-hidden="true" /> <b>{statusLabel(app.status)}</b>
          {stale && (
            <time dateTime={check.dateTime} className="tile-status-age">
              {" "}
              · Verouderd
            </time>
          )}
          {!check && app.status !== "unknown" && " · Tijd onbekend"}
        </span>
      )}
      {url && (
        <ArrowUpRight className="tile-arrow" size={17} aria-hidden="true" />
      )}
    </>
  );
  return url ? (
    <a
      className={`app-tile ${variant}`}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="app-tile"
      onClick={() => onLaunch?.(makeLaunchKey("app", app.id))}
    >
      {content}
    </a>
  ) : (
    <div
      className={`app-tile ${variant} disabled`}
      aria-label={`${name} heeft geen URL`}
    >
      {content}
    </div>
  );
}

export function FavoriteTile({
  favorite,
  index,
  onLaunch,
}: {
  favorite: Favorite;
  index: number;
  onLaunch?: (key: LaunchKey) => void;
}) {
  return (
    <a
      className="app-tile"
      href={favorite.url}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="favorite-tile"
      onClick={() => onLaunch?.(makeLaunchKey("favorite", favorite.id))}
    >
      <ServiceIcon
        name={favorite.name}
        icon={favorite.icon}
        fallbackIcon={favoriteIconUrl(favorite)}
        hint={favorite.url}
        index={index + 2}
      />
      <span className="tile-copy">
        <strong title={favorite.name}>{favorite.name}</strong>
        <small>Favoriet</small>
      </span>
      <Globe2 className="status-icon" size={15} aria-hidden="true" />
      <ArrowUpRight className="tile-arrow" size={17} aria-hidden="true" />
    </a>
  );
}

export function EmptyIcon() {
  return (
    <div className="empty-icon" aria-hidden="true">
      <Box size={28} />
    </div>
  );
}
