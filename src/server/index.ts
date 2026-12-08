import { buildApp } from "./app.js";

const host = process.env.HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? 3000);
const app = await buildApp();

try {
  await app.listen({ host, port });
  if (process.env.MOCK_DISCOVERY === "true") {
    await app.inject({ method: "POST", url: "/api/discovery/sync" });
  }
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
