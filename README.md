# DockDeck

**A self-hosted dashboard for the apps you run on Unraid and other home servers.**

Open your apps from one place, keep useful shortcuts close, and see what your
server reports without giving DockDeck control over your containers.

[Quick start](#quick-start) · [First dashboard](#build-your-first-dashboard) · [Discovery](#discovery-profiles) · [Security](#security-boundary)

![DockDeck desktop dashboard with search, app status and favorite shortcuts](docs/design/dockdeck-canon-v1/implementation/dashboard-dark-desktop-1440x900.png)

_DockDeck 0.1.0 with demonstration services and mock inventory. The app interface uses Dutch labels._

## What you can do

- Find and open an app with **Quick Launch**. Pin shortcuts, group by category and see recently opened apps.
- Review discovered apps before adding them to the dashboard. Status and freshness help you tell a checked service from a saved shortcut.
- Save named dashboard profiles for different layouts. Arrange widgets and shortcuts, switch themes, or use a custom wallpaper.
- View Unraid host and array information and add optional read-only widgets for services such as Plex, Jellyfin, Gitea, Home Assistant and Grafana.

<details>
<summary>See the dashboard on a phone</summary>

![DockDeck phone view with a short app list and bottom navigation](docs/design/dockdeck-canon-v1/implementation/dashboard-dark-mobile-390x844.png)

</details>

## Quick start

Requirements: Docker with Compose v2, or Node.js 22 with npm **11.16.0** for development. The pinned npm version is required by the nested dependency overrides in the lockfile; Docker builds install it automatically.

1. Clone the repository and copy `.env.example` to `.env`:

   ```sh
   git clone https://github.com/Jens-ITWorx/DockDeck.git
   cd DockDeck
   cp .env.example .env
   ```

   On Windows PowerShell, use `Copy-Item .env.example .env` for the last command.

2. Generate an operator password hash (this host-side helper requires Node.js 22 or newer, including when the application itself runs in Docker):

   ```sh
   node scripts/hash-operator-password.mjs
   ```

   The prompt does not echo the password. Put the generated value in `DOCKDECK_OPERATOR_PASSWORD_HASH` and choose `DOCKDECK_OPERATOR_USER`.

3. Start DockDeck:

   ```sh
   docker compose up -d --build
   ```

4. Open `http://127.0.0.1:1218`.

The default port publication is loopback-only. To make DockDeck reachable on a trusted LAN, set `DOCKDECK_BIND_ADDRESS` to the intended host address and keep operator authentication enabled. Use an authenticated HTTPS reverse proxy for access beyond that LAN; HTTP Basic credentials must not cross an untrusted plaintext connection.

## Build your first dashboard

Choose **Favoriet toevoegen** on an empty dashboard. Enter a name and URL, save, then return to the dashboard to launch it. You can do this before configuring a server. For automatic discovery, open **Integraties** to see the connection status and required environment variables. After discovery, choose which shortcuts should appear in **Instellingen → Apps**.

Use **Instellingen → Profielen** to save a named layout. Applying a profile restores its presentation settings, including app visibility, grouping and widget layout. Profiles are included in configuration backups.

Keep connector credentials on the server. If an integration fails, check its endpoint, permissions and trusted TLS configuration before granting broader access. Back up the SQLite state and the integration-secret file together when you use persisted connectors.

## Discovery profiles

The recommended profile points `APPOPS_URL` at a read-only AppOps inventory endpoint. No Docker socket is mounted.

If AppOps is unavailable, use the isolated socket-proxy override:

```sh
docker compose -f docker-compose.yml -f docker-compose.socket-proxy.yml up -d --build
```

The override adds a separate Docker socket proxy on an internal Docker network. Keep the proxy off published ports and use only the read endpoints DockDeck requires.

DockDeck performs GET requests for Docker inventory, host information, and one-shot statistics. Nginx Proxy Manager uses a POST only to obtain its session token; resource discovery remains read-only.

## Configure DockDeck

Open Settings to:

- organize apps and mark personal projects;
- create favorites and layout presets;
- configure the Unraid server identity and polling interval;
- add provider URLs and least-privilege credentials;
- export or import non-secret dashboard configuration.

When a provider URL changes to another origin, DockDeck clears any omitted stored credentials and requires them to be supplied again. Redirects on credential-bearing integration requests are rejected.

Integration values entered in Settings are stored in `INTEGRATION_ENV_PATH` with owner-only permissions where the platform supports them. Back up that file and the SQLite database as secrets. JSON exports do not include integration credentials, but they can still reveal service names and topology.

## Unraid

An example Community Applications template is available at `deploy/dockdeck-unraid-template.xml`. It uses `/data/integrations.env` for persistent integration settings and requires an operator username and generated password hash. Replace the example AppOps and Unraid hostnames with values for your environment.

Raw Unraid DockerMan XML frequently contains private hosts and service names. Run `deploy/sanitize-unraid-templates.py` before mounting template metadata, and still review the resulting `Name`, `WebUI`, and `Icon` values before sharing them.

## Optional browser extension

`browser-extension/dockdeck-new-tab` contains a Manifest V3 extension that opens DockDeck for new tabs. Load it as an unpacked extension, then set your DockDeck HTTP(S) URL on its Options page. The public source contains no operator-specific address.

## Development and verification

```sh
npm install --global npm@11.16.0
npm ci
npm run dev
```

Before contributing, run:

```sh
npm run format:check
npm run lint
npm run typecheck
npm test
npm run test:security
npm run test:e2e
npm run build
npm audit --audit-level=moderate
docker compose config --quiet
```

See `CONTRIBUTING.md`, `SECURITY.md`, and `docs/ARCHITECTURE.md` for contribution, disclosure, and design guidance.

## Security boundary

DockDeck is an operator dashboard, not a multi-tenant authorization system. Keep it on loopback or a trusted LAN, enable built-in authentication when it is network-reachable, use HTTPS at an external reverse proxy, and give every integration the narrowest read scope available. `/api/health` intentionally remains unauthenticated and returns only overall status, build identity and aggregate integration counts. Integration names, messages and credentials stay behind authentication.

## License

No open-source license has been selected yet. Until a license file is added, the source is publicly viewable but normal copyright restrictions remain in effect.

## Public source

Reviewed snapshots are published at [github.com/Jens-ITWorx/DockDeck](https://github.com/Jens-ITWorx/DockDeck).
The public edition includes application source, dependency locks, generic deployment examples and demo screenshots.
