import { expect, openSettings, test } from "./e2e-helpers";

test("weergavevoorkeuren en geavanceerde read-only status blijven werken", async ({
  page,
  request,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-chromium",
    "De desktopflow wordt eenmaal uitgevoerd",
  );

  await request.patch("/api/preferences", {
    data: { reducedMotion: false, pollingIntervalMs: 30000 },
  });
  await page.goto("/");
  await openSettings(page, testInfo.project.name);
  const settingsNavigation = page.getByRole("navigation", {
    name: "Instellingensecties",
  });

  await settingsNavigation.getByRole("button", { name: "Weergave" }).click();
  await page.getByRole("button", { name: /Haven/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "harbor");
  await page.locator(".appearance-advanced > summary").click();
  await page.getByRole("switch", { name: "Verminderde beweging" }).click();
  await page.getByLabel("Verversingsinterval").selectOption("60000");
  await expect(page.locator("html")).toHaveAttribute(
    "data-reduced-motion",
    "true",
  );
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "harbor");
  await expect(page.locator("html")).toHaveAttribute(
    "data-reduced-motion",
    "true",
  );

  await openSettings(page, testInfo.project.name);
  await page.getByLabel("Instellingen zoeken").fill("diagnostiek");
  await expect(
    page
      .getByRole("navigation", { name: "Instellingensecties" })
      .getByRole("button", { name: "Algemeen" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Instellingensecties" })
      .getByRole("button", { name: "Apps" }),
  ).toHaveCount(0);
  await page
    .getByRole("navigation", { name: "Instellingensecties" })
    .getByRole("button", { name: "Algemeen" })
    .click();
  await expect(
    page.getByRole("region", { name: "Paneelstudio" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Systeemstatus" }).click();
  await page.getByRole("button", { name: "Diagnostiek uitvoeren" }).click();
  await expect(page.locator(".diagnostics-result")).toContainText("Database");
});
