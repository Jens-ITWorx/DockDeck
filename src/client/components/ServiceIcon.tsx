import {
  SiAdguard,
  SiAuthentik,
  SiDeluge,
  SiGitea,
  SiGithub,
  SiGoogle,
  SiGrafana,
  SiHomeassistant,
  SiImmich,
  SiJellyfin,
  SiNextcloud,
  SiNginxproxymanager,
  SiOllama,
  SiPaperlessngx,
  SiPlex,
  SiPortainer,
  SiQbittorrent,
  SiRadarr,
  SiSonarr,
  SiVaultwarden,
  SiYoutube,
} from "@icons-pack/react-simple-icons";
import {
  Bot,
  Box,
  Braces,
  Cloud,
  Database,
  Download,
  FileStack,
  Film,
  Gauge,
  HardDrive,
  Image,
  LockKeyhole,
  Mail,
  Network,
  Radio,
  Server,
  ShieldCheck,
  Workflow,
} from "lucide-react";
import type { ComponentType, SVGProps } from "react";
import { useState } from "react";
import { appMonogram, inferServiceKind } from "../../shared/domain";

const hues = ["coral", "violet", "cyan", "lime", "amber"] as const;

interface ServiceIconProps {
  name: string;
  icon: string | null;
  fallbackIcon?: string | null;
  hint?: string | null;
  index?: number;
  className?: string;
}

type IconComponent = ComponentType<
  SVGProps<SVGSVGElement> & { color?: string; size?: number | string }
>;

const brandIcons: Array<[RegExp, IconComponent]> = [
  [/home.?assistant|ha-core/i, SiHomeassistant],
  [/paperless/i, SiPaperlessngx],
  [/nginx.?proxy.?manager|npm/i, SiNginxproxymanager],
  [/q.?bittorrent/i, SiQbittorrent],
  [/vaultwarden/i, SiVaultwarden],
  [/adguard/i, SiAdguard],
  [/authentik/i, SiAuthentik],
  [/nextcloud/i, SiNextcloud],
  [/portainer/i, SiPortainer],
  [/jellyfin/i, SiJellyfin],
  [/youtube/i, SiYoutube],
  [/github/i, SiGithub],
  [/google/i, SiGoogle],
  [/grafana/i, SiGrafana],
  [/immich/i, SiImmich],
  [/deluge/i, SiDeluge],
  [/sonarr/i, SiSonarr],
  [/radarr/i, SiRadarr],
  [/ollama/i, SiOllama],
  [/gitea/i, SiGitea],
  [/plex/i, SiPlex],
];

const semanticIcons: Record<
  ReturnType<typeof inferServiceKind>,
  IconComponent
> = {
  dns: ShieldCheck,
  media: Film,
  photos: Image,
  automation: Workflow,
  downloads: Download,
  monitoring: Gauge,
  code: Braces,
  ai: Bot,
  documents: FileStack,
  security: LockKeyhole,
  service: Box,
};

const infrastructureIcons: Array<[RegExp, IconComponent]> = [
  [/postgres|mariadb|mysql|mongo|redis|database|db\b/i, Database],
  [/cloud|cloudflare/i, Cloud],
  [/mail|smtp/i, Mail],
  [/network|proxy|gateway/i, Network],
  [/radio|mqtt/i, Radio],
  [/worker|workflow|queue/i, Workflow],
  [/storage|disk|nas/i, HardDrive],
  [/server|service/i, Server],
];

const loopbackHosts = new Set(["localhost", "127.0.0.1", "0.0.0.0", "::1"]);

function resolveIconUrl(icon: string) {
  try {
    const url = new URL(icon, window.location.href);
    if (
      loopbackHosts.has(url.hostname) &&
      !loopbackHosts.has(window.location.hostname)
    ) {
      url.hostname = window.location.hostname;
    }
    return url.toString();
  } catch {
    return icon;
  }
}

function inferredIcon(name: string, hint: string | null | undefined) {
  const haystack = `${name} ${hint ?? ""}`;
  const BrandIcon = brandIcons.find(([pattern]) => pattern.test(haystack))?.[1];
  if (BrandIcon) return { Icon: BrandIcon, brand: true };
  const InfrastructureIcon = infrastructureIcons.find(([pattern]) =>
    pattern.test(haystack),
  )?.[1];
  return {
    Icon:
      InfrastructureIcon ?? semanticIcons[inferServiceKind(haystack)] ?? Box,
    brand: false,
  };
}

export function ServiceIcon({
  name,
  icon,
  hint,
  fallbackIcon,
  index = 0,
  className = "",
}: ServiceIconProps) {
  const [failedIcon, setFailedIcon] = useState<string | null>(null);
  const { Icon, brand } = inferredIcon(name, hint);
  const image = icon || (brand ? null : fallbackIcon);
  const resolvedIcon = image ? resolveIconUrl(image) : null;
  if (resolvedIcon && failedIcon !== resolvedIcon)
    return (
      <img
        className={`app-icon-image ${className}`}
        src={resolvedIcon}
        alt=""
        loading="lazy"
        onError={() => setFailedIcon(resolvedIcon)}
      />
    );
  if (Icon === Box)
    return (
      <span
        className={`app-brand-icon monogram ${hues[index % hues.length]} ${className}`}
        aria-hidden="true"
      >
        {appMonogram(name)}
      </span>
    );
  return (
    <span
      className={`app-brand-icon ${brand ? "actual-brand" : "semantic"} ${hues[index % hues.length]} ${className}`}
      aria-hidden="true"
    >
      <Icon color={brand ? "default" : "currentColor"} />
    </span>
  );
}
