# Contributing

Keep DockDeck changes portable, least-privileged and free from operator-specific infrastructure.

- Branch from the protected default branch.
- Use synthetic container inventories, hostnames and launch URLs in tests and documentation.
- Do not commit `.env` files, Docker socket credentials, AppOps tokens, private host inventories, configuration exports, uploaded wallpapers or deployment keys.
- Keep bind addresses, AppOps endpoints, Unraid identity and browser-extension targets configurable; examples must use loopback or neutral placeholder hosts.
- Add tests for behavioural changes. Before opening a pull request, run:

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

- Never add Docker mutations (start, stop, restart, remove, exec) or unrestricted socket access.
- Explain security, permission, migration and deployment impact in the pull request.

Report vulnerabilities according to `SECURITY.md`.
