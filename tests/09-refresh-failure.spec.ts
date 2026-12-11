import { expect, test } from "@playwright/test";

test("refresh failures remain visible until the dashboard is loaded again", async ({
  page,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium");
  const inventory = await (await request.get("/api/dashboard")).json();
  await request.patch(`/api/apps/${inventory.apps[0].id}`, {
    data: { visible: true },
  });

  let syncFails = false;
  let loadFails = false;
  await page.route("**/api/discovery/sync", (route) =>
    syncFails
      ? route.fulfill({
          status: 503,
          json: { error: "Inventaris tijdelijk onbereikbaar" },
        })
      : route.fulfill({ json: {} }),
  );
  await page.route("**/api/dashboard", (route) =>
    loadFails
      ? route.fulfill({
          status: 503,
          json: { error: "Dashboard tijdelijk onbereikbaar" },
        })
      : route.continue(),
  );
  await page.goto("/");
  const refresh = page
    .getByRole("button", { name: "Statussen vernieuwen", exact: true })
    .first();
  const banner = page.locator(".refresh-failure");
  const retry = banner.getByRole("button", { name: "Opnieuw proberen" });
  syncFails = true;
  await refresh.click();
  await expect(banner.getByRole("status")).toContainText(
    "Inventaris tijdelijk onbereikbaar",
  );
  await expect(page.getByTestId("app-tile").first()).toBeVisible();

  syncFails = false;
  loadFails = true;
  await retry.click();
  await expect(banner.getByRole("status")).toContainText(
    "Dashboard tijdelijk onbereikbaar",
  );
  await expect(page.getByTestId("app-tile").first()).toBeVisible();

  loadFails = false;
  await retry.click();
  await expect(banner).toHaveCount(0);
});
