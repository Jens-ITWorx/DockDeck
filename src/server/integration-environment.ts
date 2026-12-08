import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";

const validKey = /^[A-Z][A-Z0-9_]*$/;

export class IntegrationEnvironmentStore {
  private readonly values = new Map<string, string>();

  constructor(
    private readonly path = process.env.NODE_ENV === "test"
      ? undefined
      : (process.env.INTEGRATION_ENV_PATH ?? "./data/integrations.env"),
  ) {
    this.load();
  }

  private load() {
    if (!this.path || !existsSync(this.path)) return;
    for (const line of readFileSync(this.path, "utf8").split(/\r?\n/)) {
      const separator = line.indexOf("=");
      if (separator < 1) continue;
      const key = line.slice(0, separator);
      if (!validKey.test(key)) continue;
      try {
        const value = JSON.parse(line.slice(separator + 1)) as unknown;
        if (typeof value !== "string") continue;
        this.values.set(key, value);
        process.env[key] = value;
      } catch {
        // Ignore malformed lines without exposing their potentially sensitive contents.
      }
    }
  }

  set(values: Record<string, string>) {
    for (const [key, value] of Object.entries(values)) {
      if (!validKey.test(key)) throw new Error("Invalid environment key");
      this.values.set(key, value);
      process.env[key] = value;
    }
    this.persist();
  }

  clear(keys: string[]) {
    this.set(Object.fromEntries(keys.map((key) => [key, ""])));
  }

  private persist() {
    if (!this.path) return;
    mkdirSync(dirname(this.path), { recursive: true });
    const temporaryPath = `${this.path}.tmp`;
    const body = [...this.values.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
      .join("\n");
    writeFileSync(temporaryPath, `${body}\n`, {
      encoding: "utf8",
      mode: 0o600,
    });
    chmodSync(temporaryPath, 0o600);
    renameSync(temporaryPath, this.path);
    chmodSync(this.path, 0o600);
  }
}
