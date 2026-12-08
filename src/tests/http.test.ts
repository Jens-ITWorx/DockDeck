import { describe, expect, it } from "vitest";
import { fetchBoundedJson, readBoundedJsonResponse } from "../server/http.js";

describe("bounded outbound HTTP", () => {
  it("rejects declared and streamed responses larger than the configured limit", async () => {
    await expect(
      readBoundedJsonResponse(
        new Response("{}", { headers: { "content-length": "20" } }),
        10,
      ),
    ).rejects.toThrow("too large");

    await expect(
      readBoundedJsonResponse(
        new Response(JSON.stringify({ value: "long" })),
        8,
      ),
    ).rejects.toThrow("too large");
  });

  it("rejects redirects instead of forwarding integration credentials", async () => {
    const fetcher = async () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://other.test" },
      });
    await expect(
      fetchBoundedJson("https://provider.test", {}, 1000, 1024, fetcher),
    ).rejects.toThrow("HTTP 302");
  });
});
