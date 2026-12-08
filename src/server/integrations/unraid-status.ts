import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import type {
  IntegrationState,
  UnraidNativeMetric,
  UnraidStorageGroup,
} from "../../shared/contracts.js";

type IniSection = Record<string, string>;

const now = () => new Date().toISOString();

function unquote(value: string): string {
  const trimmed = value.trim();
  return trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')
    ? trimmed.slice(1, -1)
    : trimmed;
}

export function parseIni(value: string): Map<string, IniSection> {
  const sections = new Map<string, IniSection>();
  let current = "root";
  sections.set(current, {});
  for (const rawLine of value.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith(";") || line.startsWith("#")) continue;
    const section = line.match(/^\[([^\]]+)]$/);
    if (section) {
      current = section[1] ?? "root";
      if (!sections.has(current)) sections.set(current, {});
      continue;
    }
    const separator = line.indexOf("=");
    if (separator < 1) continue;
    const key = line.slice(0, separator).trim();
    sections.get(current)![key] = unquote(line.slice(separator + 1));
  }
  return sections;
}

function numeric(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function kib(value: string | undefined): number {
  return Math.max(0, numeric(value)) * 1024;
}

function normalizeTemperature(value: string | undefined): number | null {
  const parsed = numeric(value);
  if (!parsed || parsed < -30 || parsed > 150) return null;
  return parsed;
}

function poolName(name: string): string {
  return name.replace(/\d+$/, "") || name;
}

export function storageFromDisksIni(value: string): UnraidStorageGroup[] {
  const groups = new Map<
    string,
    UnraidStorageGroup & { temperatures: number[] }
  >();
  for (const [sectionName, section] of parseIni(value)) {
    if (sectionName === "root") continue;
    const name = section.name || sectionName;
    const type = (section.type || "").toLocaleLowerCase();
    const isArray = type === "data" || /^disk\d+$/i.test(name);
    const isPool = type === "cache" || /^cache\d*$/i.test(name);
    if (!isArray && !isPool) continue;
    const key = isArray ? "array" : `pool:${poolName(name)}`;
    const existing = groups.get(key) ?? {
      name: isArray ? "Array" : poolName(name),
      kind: isArray ? "array" : "pool",
      status: "unknown",
      totalBytes: 0,
      usedBytes: 0,
      freeBytes: 0,
      hottestTemperatureC: null,
      deviceCount: 0,
      temperatures: [],
    };
    existing.totalBytes += kib(section.fsSize || section.size);
    existing.usedBytes += kib(section.fsUsed);
    existing.freeBytes += kib(section.fsFree);
    existing.deviceCount += 1;
    existing.status = section.status || section.state || existing.status;
    const temperature = normalizeTemperature(section.temp);
    if (temperature !== null) existing.temperatures.push(temperature);
    groups.set(key, existing);
  }
  return [...groups.values()].map(({ temperatures, ...group }) => ({
    ...group,
    hottestTemperatureC: temperatures.length ? Math.max(...temperatures) : null,
  }));
}

function readHwmonTemperatures(path: string): number[] {
  if (!existsSync(path)) return [];
  const values: number[] = [];
  for (const directory of readdirSync(path, { withFileTypes: true }).filter(
    (entry) => entry.isDirectory() || entry.isSymbolicLink(),
  )) {
    const target = join(path, directory.name);
    let files: string[];
    try {
      files = readdirSync(target).filter((name) =>
        /^temp\d+_input$/.test(name),
      );
    } catch {
      // A class-only sysfs mount can contain symlinks whose device target is
      // intentionally outside the container. Disk temperatures still remain
      // available through Unraid's disks.ini, so one broken link is non-fatal.
      continue;
    }
    for (const file of files) {
      try {
        const parsed = numeric(readFileSync(join(target, file), "utf8")) / 1000;
        if (parsed > -30 && parsed < 150) values.push(parsed);
      } catch {
        // Sensors can disappear between directory enumeration and reading.
      }
    }
  }
  return values;
}

function readUps(
  path: string | undefined,
): Pick<
  UnraidNativeMetric,
  "upsStatus" | "upsLoadPercent" | "upsBatteryPercent"
> {
  if (!path || !existsSync(path))
    return {
      upsStatus: null,
      upsLoadPercent: null,
      upsBatteryPercent: null,
    };
  const values = new Map<string, string>();
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z.]+)\s*[:=]\s*(.*?)\s*$/i);
    if (match?.[1] && match[2]) values.set(match[1].toUpperCase(), match[2]);
  }
  const percent = (key: string) => {
    const match = values.get(key)?.match(/[\d.]+/);
    return match ? numeric(match[0]) : null;
  };
  return {
    upsStatus: values.get("STATUS") ?? null,
    upsLoadPercent: percent("LOADPCT"),
    upsBatteryPercent: percent("BCHARGE"),
  };
}

export class UnraidStatusService {
  private metric: UnraidNativeMetric | null = null;
  private state: IntegrationState = {
    id: "unraid-native",
    label: "Unraid runtime",
    state: "disabled",
    message: "Nog niet gecontroleerd",
    checkedAt: now(),
  };

  getMetric() {
    return this.metric;
  }

  getState() {
    return this.state;
  }

  refresh() {
    const runtimePath = process.env.UNRAID_RUNTIME_PATH ?? "/unraid-runtime";
    const varPath = join(runtimePath, "var.ini");
    const disksPath = join(runtimePath, "disks.ini");
    if (!existsSync(varPath) || !existsSync(disksPath)) {
      this.metric = null;
      this.state = {
        id: "unraid-native",
        label: "Unraid runtime",
        state: "degraded",
        message: "Read-only Unraid runtimebestanden zijn niet beschikbaar",
        checkedAt: now(),
      };
      return null;
    }
    try {
      const root = parseIni(readFileSync(varPath, "utf8")).get("root") ?? {};
      const storage = storageFromDisksIni(readFileSync(disksPath, "utf8"));
      const diskTemperatures = storage.flatMap((group) =>
        group.hottestTemperatureC === null ? [] : [group.hottestTemperatureC],
      );
      const hwmonTemperatures = readHwmonTemperatures(
        process.env.UNRAID_HWMON_PATH ?? "/host-hwmon",
      );
      const resyncSize = numeric(root.mdResyncSize);
      const resyncPosition = numeric(root.mdResyncPos);
      const lastParity = numeric(root.sbSynced);
      const ups = readUps(
        process.env.UNRAID_UPS_STATUS_PATH ??
          join(runtimePath, basename("ups.status")),
      );
      this.metric = {
        arrayState: root.mdState || root.sbState || "unknown",
        parityStatus:
          numeric(root.mdResync) > 0
            ? root.mdResyncAction || "running"
            : numeric(root.sbSyncErrs) > 0
              ? "errors"
              : "healthy",
        parityErrors: numeric(root.sbSyncErrs),
        lastParityCheck: lastParity
          ? new Date(lastParity * 1000).toISOString()
          : null,
        resyncPercent:
          resyncSize > 0
            ? Math.min(100, (resyncPosition / resyncSize) * 100)
            : null,
        hottestTemperatureC: [...diskTemperatures, ...hwmonTemperatures].length
          ? Math.max(...diskTemperatures, ...hwmonTemperatures)
          : null,
        storage,
        ...ups,
        updatedAt: now(),
      };
      this.state = {
        id: "unraid-native",
        label: "Unraid runtime",
        state: "connected",
        message: `${storage.length} array-/poolgroepen read-only gelezen`,
        checkedAt: now(),
      };
      return this.metric;
    } catch {
      this.metric = null;
      this.state = {
        id: "unraid-native",
        label: "Unraid runtime",
        state: "degraded",
        message: "Unraid runtimegegevens konden niet veilig worden verwerkt",
        checkedAt: now(),
      };
      return null;
    }
  }
}
