import { scrypt, timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";

const USERNAME_COMPARE_LENGTH = 64;
const MAXIMUM_AUTHORIZATION_LENGTH = 4096;
const MAXIMUM_PASSWORD_LENGTH = 1024;
const MAXIMUM_CONCURRENT_CHECKS = 4;
const MAXIMUM_FAILURES_PER_MINUTE = 10;

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.alloc(USERNAME_COMPARE_LENGTH);
  const bufB = Buffer.alloc(USERNAME_COMPARE_LENGTH);
  bufA.write(a.slice(0, USERNAME_COMPARE_LENGTH));
  bufB.write(b.slice(0, USERNAME_COMPARE_LENGTH));
  return timingSafeEqual(bufA, bufB) && a === b;
}

/**
 * Optional operator authentication. Off by default (no env vars set) so
 * existing deployments are unaffected until the operator opts in - see
 * README for setup. When enabled, every request must present HTTP Basic
 * credentials matching DOCKDECK_OPERATOR_USER and a scrypt hash of the
 * password (DOCKDECK_OPERATOR_PASSWORD_HASH), computed with
 * `scripts/hash-operator-password.mjs`. Never compares or stores plaintext.
 */
export function registerOperatorAuth(app: FastifyInstance): void {
  const configuredUser = process.env.DOCKDECK_OPERATOR_USER;
  const configuredHash = process.env.DOCKDECK_OPERATOR_PASSWORD_HASH;

  if (Boolean(configuredUser) !== Boolean(configuredHash)) {
    throw new Error(
      "DOCKDECK_OPERATOR_USER and DOCKDECK_OPERATOR_PASSWORD_HASH must be set together",
    );
  }
  if (!configuredUser || !configuredHash) {
    app.log.warn(
      "DockDeck operator authentication is disabled (DOCKDECK_OPERATOR_USER / " +
        "DOCKDECK_OPERATOR_PASSWORD_HASH not set). This dashboard holds read " +
        "credentials for other services - set both env vars to require login.",
    );
    return;
  }

  const parts = configuredHash.split(":");
  const [salt, expectedHex] = parts;
  if (
    parts.length !== 2 ||
    !salt ||
    !expectedHex ||
    !/^[0-9a-f]{32}$/i.test(salt) ||
    !/^[0-9a-f]{64}$/i.test(expectedHex)
  ) {
    throw new Error(
      "DOCKDECK_OPERATOR_PASSWORD_HASH must be a 16-byte salt and 32-byte hash in 'salt:hash' hexadecimal form, as " +
        "produced by scripts/hash-operator-password.mjs",
    );
  }
  const expected = Buffer.from(expectedHex, "hex");
  const failures = new Map<string, { count: number; resetAt: number }>();
  let activeChecks = 0;

  const derive = (password: string) =>
    new Promise<Buffer>((resolve, reject) => {
      scrypt(password, salt, expected.length, (error, derivedKey) => {
        if (error) reject(error);
        else resolve(derivedKey);
      });
    });

  app.addHook("onRequest", async (request, reply) => {
    if (request.url === "/api/health") return;

    const header = request.headers.authorization;
    const currentFailure = failures.get(request.ip);
    if (currentFailure && currentFailure.resetAt <= Date.now())
      failures.delete(request.ip);
    if ((failures.get(request.ip)?.count ?? 0) >= MAXIMUM_FAILURES_PER_MINUTE) {
      return reply
        .code(429)
        .send({ error: "Too many authentication attempts" });
    }
    if (
      !header ||
      header.length > MAXIMUM_AUTHORIZATION_LENGTH ||
      !header.startsWith("Basic ")
    ) {
      return reply
        .code(401)
        .header("WWW-Authenticate", 'Basic realm="DockDeck", charset="UTF-8"')
        .send({ error: "Authentication required" });
    }

    const credentials = header.startsWith("Basic ")
      ? Buffer.from(header.slice(6), "base64").toString("utf8")
      : null;
    const separatorIndex = credentials?.indexOf(":") ?? -1;
    const user =
      separatorIndex >= 0 ? credentials!.slice(0, separatorIndex) : null;
    const password =
      separatorIndex >= 0 ? credentials!.slice(separatorIndex + 1) : null;

    const userMatches =
      user !== null && timingSafeStringEqual(user, configuredUser);
    if (password === null || password.length > MAXIMUM_PASSWORD_LENGTH)
      return reply
        .code(401)
        .header("WWW-Authenticate", 'Basic realm="DockDeck", charset="UTF-8"')
        .send({ error: "Authentication required" });
    if (activeChecks >= MAXIMUM_CONCURRENT_CHECKS)
      return reply.code(429).send({ error: "Authentication service is busy" });

    let passwordMatches = false;
    activeChecks += 1;
    try {
      const candidate = await derive(password);
      passwordMatches = timingSafeEqual(candidate, expected);
    } finally {
      activeChecks -= 1;
    }

    if (!userMatches || !passwordMatches) {
      const previous = failures.get(request.ip);
      failures.set(request.ip, {
        count: (previous?.count ?? 0) + 1,
        resetAt: previous?.resetAt ?? Date.now() + 60_000,
      });
      return reply
        .code(401)
        .header("WWW-Authenticate", 'Basic realm="DockDeck", charset="UTF-8"')
        .send({ error: "Authentication required" });
    }
    failures.delete(request.ip);
  });
}
