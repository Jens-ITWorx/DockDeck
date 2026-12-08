import { expect, test } from "@playwright/test";
import type { DashboardPayload } from "../src/shared/contracts";

test("een leeg dashboard biedt integraties en bewaart de eerste favoriet", async ({
  page,
  request,
}, testInfo) => {
  const name = `Eerste favoriet ${Date.now()}`;
  const url = "https://voorbeeld.example/werk";
  // The suite shares a populated inventory. Only expose this test's favorite
  // while exercising the real creation API and database-backed reload.
  await page.route("**/api/dashboard", async (route) => {
    const response = await route.fetch();
    const data: DashboardPayload = await response.json();
    await route.fulfill({
      response,
      json: {
        ...data,
        apps: [],
        favorites: data.favorites.filter((item) => item.name === name),
      },
    });
  });
  await page.route("https://voorbeeld.example/**", (route) =>
    route.fulfill({ status: 204 }),
  );
  await page.goto("/");
  const setup = page.getByRole("region", {
    name: "Voeg je eerste snelkoppeling toe",
  });
  await setup.getByRole("button", { name: "Integraties openen" }).click();
  await expect(
    page.getByRole("heading", { name: "Integraties", exact: true }),
  ).toBeVisible();
  await page.reload();
  await setup.getByRole("button", { name: "Favoriet toevoegen" }).click();
  const form = page.locator(".favorite-form");
  await form.getByLabel("Naam", { exact: true }).fill(name);
  await form.getByLabel("URL", { exact: true }).fill(url);
  const created = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/favorites") &&
      response.request().method() === "POST",
  );
  await form.getByRole("button", { name: "Favoriet opslaan" }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  const { id } = await response.json();
  try {
    await page.reload();
    await expect(page.getByTestId("favorite-tile")).toHaveAttribute(
      "href",
      url,
    );
    await expect(setup).toHaveCount(0);
    if (testInfo.project.name === "mobile-chromium") {
      await expect(
        page
          .getByRole("navigation", { name: "Mobiele navigatie" })
          .getByRole("button", { name: "Favorieten" }),
      ).toBeVisible();
    }
  } finally {
    await request.delete(`/api/favorites/${id}`);
  }
});
