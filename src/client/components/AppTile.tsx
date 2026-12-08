import { ArrowUpRight, Box, Globe2 } from "lucide-react";
import type { DockApp, Favorite } from "../../shared/contracts";
import {
  effectiveAppUrl,
  favoriteIconUrl,
  friendlyAppName,
} from "../../shared/domain";
import { makeLaunchKey, type LaunchKey } from "../launch-history";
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

function statusLabel(status: DockApp["status"]) {
  return status === "online"
    ? "Online"
    : status === "offline"
      ? "Offline"
      : "Status onbekend";
}

function getInventoryStatusCheck(lastChecked: string | null) {
  if (!lastChecked) return null;

  const checkedAt = new Date(lastChecked);
  const checkedAtMs = checkedAt.getTime();
  const now = Date.now();
  if (!Number.isFinite(checkedAtMs) || checkedAtMs > now) {
    return null;
  }

  const ageMinutes = Math.floor(Math.max(0, now - checkedAtMs) / 60_000);
  let shortAge: string;
  let spokenAge: string;

  if (ageMinutes < 1) {
    shortAge = "< 1 min geleden";
    spokenAge = "minder dan een minuut geleden";
  } else if (ageMinutes < 60) {
    shortAge = ageMinutes + " min geleden";
    spokenAge =
      ageMinutes + (ageMinutes === 1 ? " minuut" : " minuten") + " geleden";
  } else if (ageMinutes < 1_440) {
    const hours = Math.floor(ageMinutes / 60);
    shortAge = hours + " u geleden";
    spokenAge = hours + " uur geleden";
  } else {
    const days = Math.floor(ageMinutes / 1_440);
    shortAge = days + " d geleden";
    spokenAge = days + (days === 1 ? " dag" : " dagen") + " geleden";
  }

  const exactTime = new Intl.DateTimeFormat("nl-BE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(checkedAt);

  return {
    dateTime: checkedAt.toISOString(),
    shortAge,
    spokenAge,
    exactTime,
  };
}

function InventoryStatusTimestamp({
  lastChecked,
}: {
  lastChecked: string | null;
}) {
  const check = getInventoryStatusCheck(lastChecked);

  if (!check) {
    const unavailableLabel =
      "Tijdstip van de laatste inventarisstatus is onbekend.";
    return (
      <span
        className="tile-status-checked-at unavailable"
        aria-label={unavailableLabel}
        title={unavailableLabel}
      >
        Status gecontroleerd: tijd onbekend
      </span>
    );
  }

  const title =
    "Status uit de inventaris gecontroleerd op " + check.exactTime + ".";
  return (
    <time
      className="tile-status-checked-at"
      dateTime={check.dateTime}
      aria-label={
        "Status uit de inventaris gecontroleerd " +
        check.spokenAge +
        ". Exact tijdstip: " +
        check.exactTime +
        "."
      }
      title={title}
    >
      Status gecontroleerd: {check.shortAge}
    </time>
  );
}

export function AppTile({
  app,
  externalAccess,
  showStatus,
  index,
  categoryName,
  variant = "standard",
  onLaunch,
}: {
  app: DockApp;
  externalAccess: boolean;
  showStatus: boolean;
  index: number;
  categoryName: string;
  variant?: "standard" | "feature";
  onLaunch?: (key: LaunchKey) => void;
}) {
  const url = effectiveAppUrl(app, externalAccess);
  const name = friendlyAppName(app.displayName, app.technicalName);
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
        {showStatus && (
          <InventoryStatusTimestamp lastChecked={app.lastChecked} />
        )}
      </span>
      {showStatus && (
        <span className={`tile-status ${app.status}`}>
          <span /> {statusLabel(app.status)}
        </span>
      )}
      <ArrowUpRight className="tile-arrow" size={17} aria-hidden="true" />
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
        icon={favoriteIconUrl(favorite)}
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
