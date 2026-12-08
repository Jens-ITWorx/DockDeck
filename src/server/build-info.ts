export interface BuildInfo {
  version: string;
  revision: string;
  shortRevision: string;
  buildDate: string;
}

declare const __DOCKDECK_BUILD_INFO__: BuildInfo;

const developmentBuildInfo: BuildInfo = {
  version: process.env.npm_package_version ?? "0.1.0",
  revision: "development",
  shortRevision: "dev",
  buildDate: "1970-01-01T00:00:00.000Z",
};

export const buildInfo: BuildInfo =
  typeof __DOCKDECK_BUILD_INFO__ === "undefined"
    ? developmentBuildInfo
    : __DOCKDECK_BUILD_INFO__;
