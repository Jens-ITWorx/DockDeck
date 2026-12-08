import { expect, openSettings, test } from "./e2e-helpers";

test("compact appbeheer opent een toegankelijke detail-drawer", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-chromium",
    "De desktopflow wordt eenmaal uitgevoerd",
  );

  await page.goto("/");
  await openSettings(page, testInfo.project.name);
  await expect(
    page.getByRole("heading", { name: "App Beheer", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Apps zoeken").fill("Plex");
  const row = page.getByRole("article").filter({ hasText: "Plex" });
  await expect(row).toBeVisible();
  const visibilitySwitch = row.getByRole("switch");
  const knob = visibilitySwitch.locator(".visibility-toggle-track > span");
  const initialVisibility = await visibilitySwitch.getAttribute("aria-checked");
  const initialKnob = await knob.boundingBox();
  await visibilitySwitch.click();
  await expect(visibilitySwitch).toHaveAttribute(
    "aria-checked",
    initialVisibility === "true" ? "false" : "true",
  );
  await expect
    .poll(async () => {
      const movedKnob = await knob.boundingBox();
      return Math.abs((movedKnob?.x ?? 0) - (initialKnob?.x ?? 0));
    })
    .toBeGreaterThan(18);
  await visibilitySwitch.click();
  await row.getByRole("button", { name: /Bewerken/ }).click();

  const drawer = page.getByRole("dialog", { name: /Plex/ });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByLabel("Weergavenaam")).toHaveValue(/Plex/);
  await expect(
    drawer.getByText("Automatisch ontdekt", { exact: true }),
  ).toBeVisible();
  await drawer.getByRole("button", { name: "Sluiten" }).click();
  await expect(drawer).toBeHidden();
  await expect(row.getByRole("button", { name: /Bewerken/ })).toBeFocused();
});
