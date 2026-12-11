# Local access

DockDeck is intended for loopback or a trusted private LAN. Login is disabled by default. Anyone who can reach the dashboard has operator access.

For private LAN use:

1. Set `DOCKDECK_BIND_ADDRESS` to the intended private host interface.
2. Keep `DOCKDECK_OPERATOR_USER` and `DOCKDECK_OPERATOR_PASSWORD_HASH` empty.
3. Restrict the port to trusted devices through the host or network firewall. Keep guest networks and internet traffic outside that boundary.

Installations that need a separate login can set both operator variables. Generate the hash with `node scripts/hash-operator-password.mjs` and serve authenticated traffic over HTTPS. Keep the optional Docker socket proxy, AppOps and provider APIs on their existing private networks.

Configuration exports can identify services and URLs. Store them with your private backups.
