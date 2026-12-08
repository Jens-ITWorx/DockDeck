import type { DockApp, IntegrationState } from "../../../shared/contracts.js";
import { fetchBoundedJson, fetchBoundedOk } from "../../http.js";

export const now = () => new Date().toISOString();
export const cleanUrl = (value: string | undefined) =>
  value?.trim().replace(/\/$/, "") || undefined;
const inferredUrl = (app: DockApp) => {
  const value = app.localUrlOverride ?? app.localUrl;
  if (!value) return undefined;
  try {
    return new URL(value).origin;
  } catch {
    return undefined;
  }
};
export const providerUrl = (app: DockApp, environmentKey: string) =>
  cleanUrl(process.env[environmentKey]) ?? inferredUrl(app);
export const number = (value: unknown) => {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : 0;
};
export const compact = (value: number) =>
  new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
export const bytes = (value: number) => {
  if (value < 1024 ** 3) return `${Math.round(value / 1024 ** 2)} MB`;
  return `${(value / 1024 ** 3).toFixed(1)} GB`;
};

export function fields(
  keys: string[],
): NonNullable<IntegrationState["credentialFields"]> {
  return keys.map((key) => {
    const isUrl = key.endsWith("_URL");
    const isSecret =
      key.endsWith("_TOKEN") ||
      key.endsWith("_PASSWORD") ||
      key.endsWith("_API_KEY");
    const label = key
      .replace(/^[A-Z]+_/, "")
      .replaceAll("_", " ")
      .toLowerCase()
      .replace(/^./, (value) => value.toUpperCase());
    return {
      key,
      label,
      type: isUrl
        ? ("url" as const)
        : isSecret
          ? ("password" as const)
          : ("text" as const),
      placeholder: isUrl
        ? "http://192.168.x.x:port"
        : `Enter ${label.toLowerCase()}`,
      required: true,
    };
  });
}

export async function fetchJson<T>(
  url: string,
  headers: Record<string, string>,
): Promise<T> {
  return fetchBoundedJson<T>(url, {
    method: "GET",
    headers: { accept: "application/json", ...headers },
  });
}

export async function fetchOk(url: string, headers: Record<string, string>) {
  await fetchBoundedOk(url, {
    method: "GET",
    headers,
  });
}
