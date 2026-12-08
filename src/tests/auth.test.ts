import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { scryptSync } from "node:crypto";
import { buildApp } from "../server/app.js";

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
  delete process.env.DOCKDECK_OPERATOR_USER;
  delete process.env.DOCKDECK_OPERATOR_PASSWORD_HASH;
});

function setCredentials(user: string, password: string) {
  const salt = "00112233445566778899aabbccddeeff";
  const hash = scryptSync(password, salt, 32).toString("hex");
  process.env.DOCKDECK_OPERATOR_USER = user;
  process.env.DOCKDECK_OPERATOR_PASSWORD_HASH = `${salt}:${hash}`;
}

function basicAuthHeader(user: string, password: string): string {
  return `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`;
}

describe("operator authentication", () => {
  it("does not require credentials when unconfigured (backward compatible default)", async () => {
    app = await buildApp({ serveClient: false });
    const response = await app.inject({ method: "GET", url: "/api/health" });
    expect(response.statusCode).toBe(200);
  });

  it("rejects requests with no credentials once configured", async () => {
    setCredentials("operator", "correct-horse-battery-staple");
    app = await buildApp({ serveClient: false });
    const response = await app.inject({ method: "GET", url: "/api/dashboard" });
    expect(response.statusCode).toBe(401);
  });

  it("rejects requests with an incorrect password once configured", async () => {
    setCredentials("operator", "correct-horse-battery-staple");
    app = await buildApp({ serveClient: false });
    const response = await app.inject({
      method: "GET",
      url: "/api/dashboard",
      headers: { authorization: basicAuthHeader("operator", "wrong-password") },
    });
    expect(response.statusCode).toBe(401);
  });

  it("accepts requests with the correct credentials once configured", async () => {
    setCredentials("operator", "correct-horse-battery-staple");
    app = await buildApp({ serveClient: false });
    const response = await app.inject({
      method: "GET",
      url: "/api/dashboard",
      headers: {
        authorization: basicAuthHeader(
          "operator",
          "correct-horse-battery-staple",
        ),
      },
    });
    expect(response.statusCode).toBe(200);
  });

  it("always allows the health endpoint through, even when configured", async () => {
    setCredentials("operator", "correct-horse-battery-staple");
    app = await buildApp({ serveClient: false });
    const response = await app.inject({ method: "GET", url: "/api/health" });
    expect(response.statusCode).toBe(200);
  });

  it("rejects partial or malformed authentication configuration at startup", async () => {
    process.env.DOCKDECK_OPERATOR_USER = "operator";
    await expect(buildApp({ serveClient: false })).rejects.toThrow(
      "must be set together",
    );

    process.env.DOCKDECK_OPERATOR_PASSWORD_HASH = "short:abcd";
    await expect(buildApp({ serveClient: false })).rejects.toThrow(
      "16-byte salt and 32-byte hash",
    );
  });
});
