# DockDeck

**A self-hosted start dashboard for the apps you run on Unraid and other home servers.**

Open your apps from one place, keep useful shortcuts close and see what your
server reports — without giving DockDeck any control over your containers.

![DockDeck desktop dashboard with search, app status and favorite shortcuts](docs/screenshots/dashboard-dark-desktop-1440x900.png)

<sub>DockDeck 0.1.0 with demonstration services and mock inventory. The interface uses Dutch labels.</sub>

## Contents

- [Features](#features)
- [Quick start](#quick-start)
- [Build your first dashboard](#build-your-first-dashboard)
- [App discovery](#app-discovery)
- [Configuration](#configuration)
- [Running on Unraid](#running-on-unraid)
- [Browser extension](#browser-extension)
- [Development](#development)
- [Security model](#security-model)
- [Documentation](#documentation)
- [License](#license)

## Features

- **Quick Launch** — find and open any app or favorite with <kbd>Ctrl</kbd>+<kbd>K</kbd>; anything else becomes a web search.
- **Curated dashboard** — discovered apps stay hidden until you add them. Pin shortcuts, group by category and see recently opened apps.
- **Live status** — online/offline state with snapshot age, so a checked service is distinguishable from a saved shortcut.
- **Profiles and layouts** — save named dashboard profiles, arrange widgets, switch between light and dark themes or use a custom wallpaper.
- **Server overview** — Unraid array, parity, storage, CPU, memory, temperature and optional UPS information from read-only sources.
- **Service widgets** — optional read-only widgets for Plex, Jellyfin, Immich, Home Assistant, Gitea, Grafana, Paperless, the Arr stack and more.
- **Bookmark import** — import favorites from a browser bookmark export (Netscape HTML).
- **Backup and restore** — export non-secret configuration as JSON, or snapshot the full data directory.
- **Responsive** — desktop, tablet and phone layouts.

<details>
<summary>More screenshots</summary>

| Light theme                                                                                       | Quick Launch                                                                             |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| ![Light dashboard](docs/screenshots/dashboard-light-desktop-1440x900.png)                         | ![Quick Launch search results](docs/screenshots/quick-launch-dark-desktop-1440x900.png)  |
| **App settings**                                                                                  | **Phone**                                                                                |
| ![App visibility and ordering settings](docs/screenshots/settings-apps-dark-desktop-1440x900.png) | ![Phone view with bottom navigation](docs/screenshots/dashboard-dark-mobile-390x844.png) |

</details>

## Quick start

**Requirements:** Docker with Compose v2. For development: Node.js 22 and npm **11.16.0** (the lockfile's nested overrides need this exact npm version; Docker builds install it automatically).

```sh
git clone <repository-url> dockdeck
cd dockdeck
cp .env.example .env          # PowerShell: Copy-Item .env.example .env
docker compose up -d --build
```

Open <http://127.0.0.1:1218>.

DockDeck binds to loopback with login disabled by default. To reach it from other devices on a trusted private LAN, set `DOCKDECK_BIND_ADDRESS` to the host's LAN interface and restrict the port with a firewall. See [Local access](docs/EXTERNAL_ACCESS.md).

## Build your first dashboard

1. On the empty dashboard choose **Favoriet toevoegen**, enter a name and URL and save. This works before any server integration is configured.
2. For automatic discovery, open **Integraties** to see the connection status and the environment variables each source needs.
3. After discovery, choose which apps appear on the dashboard under **Instellingen → Apps**.
4. Save a layout under **Instellingen → Profielen**. Applying a profile restores app visibility, grouping and widget layout. Profiles are included in configuration backups.

## App discovery

DockDeck supports two read-only discovery profiles.

**AppOps (recommended).** Point `APPOPS_URL` at a read-only AppOps inventory endpoint. No Docker socket is involved.

**Docker socket proxy (fallback).** Start the isolated proxy overlay:

```sh
docker compose -f docker-compose.yml -f docker-compose.socket-proxy.yml up -d --build
```

The overlay runs a separate socket proxy on an internal Docker network with all mutating endpoints disabled. DockDeck only issues `GET` requests for container inventory, host information and one-shot statistics. Never publish the proxy's port.

**Nginx Proxy Manager (optional).** With `NPM_URL` and a token or credentials, DockDeck maps external proxy hosts to discovered apps. It uses a `POST` only to obtain a session token; everything else is read-only.

For local development, `MOCK_DISCOVERY=true` and `MOCK_WEATHER=true` provide a deterministic demo inventory.

## Configuration

All configuration is done through environment variables (see [`.env.example`](.env.example)) and the in-app Settings.

| Variable                                                    | Purpose                                                |
| ----------------------------------------------------------- | ------------------------------------------------------ |
| `DOCKDECK_BIND_ADDRESS`, `DOCKDECK_PORT`                    | Published address and port (default `127.0.0.1:1218`)  |
| `DOCKDECK_OPERATOR_USER`, `DOCKDECK_OPERATOR_PASSWORD_HASH` | Optional HTTP Basic login; leave both empty to disable |
| `APPOPS_URL` / `DOCKER_PROXY_URL`                           | Discovery source                                       |
| `UNRAID_HOST`, `UNRAID_URL`, `UNRAID_*_PATH`                | Unraid identity and read-only runtime/template mounts  |
| `NPM_URL`, `NPM_TOKEN` or `NPM_USERNAME`/`NPM_PASSWORD`     | Optional Nginx Proxy Manager mapping                   |
| `<PROVIDER>_URL`, `<PROVIDER>_TOKEN` / `_API_KEY`           | Optional service widgets                               |
| `POLLING_INTERVAL_MS`                                       | Status refresh interval (default 30 s)                 |

Generate the operator password hash without putting the password on the command line:

```sh
printf '%s' "$DOCKDECK_PASSWORD" | node scripts/hash-operator-password.mjs
```

**Credentials stay on the server.** Integration values entered in Settings are written to `INTEGRATION_ENV_PATH` with owner-only permissions where the platform supports it. They never appear in API responses, SQLite, JSON exports or the browser bundle. When a provider URL moves to another origin, stored credentials for it are cleared, and redirects on credential-bearing requests are rejected.

**Backups.** JSON exports contain no credentials but can reveal service names and topology; store them privately. For a complete snapshot of the database, integration settings and wallpaper, follow [Backup and restore](docs/BACKUP_RESTORE.md).

## Running on Unraid

An example Community Applications template is provided in [`deploy/dockdeck-unraid-template.xml`](deploy/dockdeck-unraid-template.xml). It stores integration settings in `/data/integrations.env`. Replace the example AppOps and Unraid hostnames with your own.

Raw Unraid DockerMan XML often contains private hosts and service names. Run [`deploy/sanitize-unraid-templates.py`](deploy/sanitize-unraid-templates.py) before mounting template metadata into DockDeck, and review the resulting `Name`, `WebUI` and `Icon` values.

## Browser extension

[`browser-extension/dockdeck-new-tab`](browser-extension/dockdeck-new-tab) is a Manifest V3 extension that opens DockDeck in every new tab. Load it as an unpacked extension and set your DockDeck URL on its Options page.

## Development

```sh
npm install --global npm@11.16.0
npm ci
npm run dev        # API on :3000, Vite dev server on 127.0.0.1
```

| Command                 | Description                                  |
| ----------------------- | -------------------------------------------- |
| `npm run dev`           | API and web client with hot reload           |
| `npm run build`         | Production build into `dist/`                |
| `npm start`             | Run the production build                     |
| `npm test`              | Unit and API tests (Vitest)                  |
| `npm run test:security` | Security regression tests                    |
| `npm run test:e2e`      | Browser tests (Playwright) against the build |
| `npm run lint`          | ESLint                                       |
| `npm run typecheck`     | TypeScript project build                     |
| `npm run format:check`  | Prettier                                     |

**Stack:** Fastify, React, Vite, SQLite with Drizzle ORM, Zod, Vitest and Playwright. See [Architecture](docs/ARCHITECTURE.md) for the module layout and trust boundaries, and [Contributing](CONTRIBUTING.md) for the checks every change must pass.

## Security model

DockDeck is a single-operator dashboard, not a multi-tenant system.

- **Read-only by design.** DockDeck never starts, stops, restarts, removes or modifies containers, and has no route that could.
- **No raw Docker socket.** Discovery uses AppOps or a locked-down socket proxy; the application container never mounts `/var/run/docker.sock`.
- **Local by default.** Bound to `127.0.0.1` out of the box. Keep it on loopback or a trusted LAN, enable the built-in login when it is network-reachable, and terminate HTTPS at a reverse proxy.
- **Least privilege.** Give every integration the narrowest read scope available.
- **Minimal health endpoint.** `/api/health` is unauthenticated and returns only overall status, build identity and aggregate integration counts.

Report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Local access and authentication](docs/EXTERNAL_ACCESS.md)
- [Backup and restore](docs/BACKUP_RESTORE.md)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)

## License

DockDeck is released under the [MIT License](LICENSE).
