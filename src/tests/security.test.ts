import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const discoverySource = readFileSync(
  new URL("../server/integrations/discovery.ts", import.meta.url),
  "utf8",
);
const apiSource = readFileSync(
  new URL("../server/app.ts", import.meta.url),
  "utf8",
);
const composeSource = readFileSync(
  new URL("../../docker-compose.yml", import.meta.url),
  "utf8",
);
const socketProxyComposeSource = readFileSync(
  new URL("../../docker-compose.socket-proxy.yml", import.meta.url),
  "utf8",
);
const providerSource = readFileSync(
  new URL("../server/integrations/provider-widgets.ts", import.meta.url),
  "utf8",
);
const providerAdapterDirectory = fileURLToPath(
  new URL("../server/integrations/provider-widgets/", import.meta.url),
);
const providerAdapterSources = readdirSync(providerAdapterDirectory, {
  recursive: true,
})
  .filter(
    (file): file is string => typeof file === "string" && file.endsWith(".ts"),
  )
  .map((file) => readFileSync(`${providerAdapterDirectory}/${file}`, "utf8"))
  .join("\n");
const serviceWorkerSource = readFileSync(
  new URL("../../public/sw.js", import.meta.url),
  "utf8",
);
const unraidIconRefreshSource = readFileSync(
  new URL("../../deploy/refresh-unraid-icon.sh", import.meta.url),
  "utf8",
);
const entrypointSource = readFileSync(
  new URL("../../docker-entrypoint.sh", import.meta.url),
  "utf8",
);

describe("read-only security boundary", () => {
  it("only calls read-only Docker inventory and stats endpoints", () => {
    const dockerCalls = [
      ...discoverySource.matchAll(/\$\{dockerBase\}(\/[^`]+)/g),
    ].map((match) => match[1]);
    expect(dockerCalls).toContain("/containers/json?all=1");
    expect(dockerCalls).toContain(
      "/containers/${encodeURIComponent(container.Id)}/stats?stream=false&one-shot=true",
    );
    expect(
      dockerCalls.some((path) =>
        /start|stop|restart|kill|remove|exec|create|update/i.test(path),
      ),
    ).toBe(false);
  });

  it("does not expose any Docker mutation routes or verbs", () => {
    expect(apiSource).not.toMatch(/docker.*(start|stop|restart|delete|exec)/i);
    expect(apiSource).not.toMatch(
      /\/api\/containers\/.+(start|stop|restart|delete|exec)/i,
    );
  });

  it("ships one branded container while keeping a restricted proxy fallback", () => {
    const serviceSection = composeSource.split(/^networks:/m)[0] ?? "";
    expect(serviceSection?.match(/^ {2}[a-z][\w-]+:\s*$/gm)).toEqual([
      "  dockdeck:",
    ]);
    expect(composeSource).toContain("container_name: DockDeck");
    expect(composeSource).toContain("APPOPS_URL:");
    expect(composeSource).toContain("net.unraid.docker.icon:");
    expect(composeSource).not.toContain("/var/run/docker.sock");
    expect(composeSource).toContain(
      "/boot/config/plugins/dockerMan/images}:/unraid-icons-source:ro",
    );
    expect(composeSource).toContain("/unraid-icons-cache:size=64m,mode=0755");
    expect(entrypointSource).toContain("exec su-exec dockdeck");
    expect(entrypointSource).not.toMatch(/(?:rm|mv)\s+[^\n]*icon_source/);
    expect(socketProxyComposeSource).toContain("CONTAINERS: 1");
    expect(socketProxyComposeSource).toContain("POST: 0");
    expect(socketProxyComposeSource).toContain(
      "/var/run/docker.sock:/var/run/docker.sock:ro",
    );
    expect(composeSource).toContain("DOCKDECK_PORT:-1218");
    expect(composeSource).toContain("DOCKDECK_BIND_ADDRESS:-127.0.0.1");
    expect(socketProxyComposeSource).toContain(
      "DOCKDECK_INTERNAL_SUBNET:-172.31.240.0/28",
    );
    expect(composeSource).toContain("DOCKDECK_EGRESS_SUBNET:-172.31.240.16/28");
  });

  it("keeps widget adapters GET-only and excludes API data from PWA caches", () => {
    const allProviderSources = `${providerSource}\n${providerAdapterSources}`;
    expect(allProviderSources).toContain('method: "GET"');
    expect(allProviderSources).not.toMatch(
      /method:\s*["'](?:POST|PUT|PATCH|DELETE)/,
    );
    expect(serviceWorkerSource).toContain('url.pathname.startsWith("/api/")');
    expect(serviceWorkerSource).not.toMatch(/caches\.put\([^\n]*\/api\//);
  });

  it("refreshes only DockDeck's persistent and active Unraid icon caches", () => {
    expect(unraidIconRefreshSource).toContain("/var/lib/docker/unraid/images");
    expect(unraidIconRefreshSource).toContain(
      "/usr/local/emhttp/state/plugins/dynamix.docker.manager/images",
    );
    expect(unraidIconRefreshSource).toContain(
      'file -b --mime-type "$temporary_icon"',
    );
    expect(unraidIconRefreshSource).toContain('= "image/png"');
    expect(unraidIconRefreshSource).toContain("install -m 0644");
    expect(unraidIconRefreshSource).not.toMatch(
      /docker\s+(?:start|stop|restart|rm|exec|update)/,
    );
  });
});
