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

test("dashboardprofielen doorlopen aanmaken, toepassen, hernoemen en verwijderen", async ({
  page,
  request,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-chromium",
    "De profielbeheerflow wordt eenmaal uitgevoerd",
  );

  const name = "E2E Profiel";
  let dashboard = (await (await request.get("/api/dashboard")).json()) as {
    preferences: { theme: string };
    profiles: Array<{ id: string; name: string }>;
  };
  for (const profile of dashboard.profiles.filter(
    (item) => item.name === name,
  )) {
    await request.delete(`/api/profiles/${profile.id}`);
  }
  dashboard = (await (
    await request.get("/api/dashboard")
  ).json()) as typeof dashboard;
  const originalTheme = dashboard.preferences.theme;

  await page.goto("/");
  await openSettings(page, testInfo.project.name);
  await expect(
    page.getByRole("navigation", { name: "Instellingensecties" }),
  ).toContainText("Apps");
  await page.getByLabel("Instellingen zoeken").fill("profielen");
  await expect(page.getByRole("button", { name: "Profielen" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Profielen" })).toBeVisible();

  await page.getByLabel("Naam van nieuw profiel").fill(name);
  await page.getByRole("button", { name: "Huidig dashboard opslaan" }).click();
  const created = page.getByRole("article", { name: `Profiel ${name}` });
  await expect(created).toBeVisible();

  dashboard = (await (
    await request.get("/api/dashboard")
  ).json()) as typeof dashboard;
  const savedProfile = dashboard.profiles.find((item) => item.name === name);
  expect(savedProfile).toBeTruthy();
  const backup = await (await request.get("/api/export")).json();
  expect(backup.profiles).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: savedProfile!.id, name }),
    ]),
  );

  const changedTheme = originalTheme === "dark" ? "light" : "dark";
  const preferenceUpdate = await request.patch("/api/preferences", {
    data: { theme: changedTheme },
  });
  expect(preferenceUpdate.ok()).toBeTruthy();
  let applyDialogMessage = "";
  page.once("dialog", async (dialog) => {
    applyDialogMessage = dialog.message();
    await dialog.accept();
  });
  await created
    .getByRole("button", { name: `Profiel ${name} toepassen` })
    .click();
  expect(applyDialogMessage).toContain("presentatievoorkeuren");
  await expect
    .poll(async () => {
      const refreshed = await (await request.get("/api/dashboard")).json();
      return refreshed.preferences.theme;
    })
    .toBe(originalTheme);

  await created
    .getByRole("button", { name: `Profiel ${name} hernoemen` })
    .click();
  await page.getByLabel(`Nieuwe naam voor ${name}`).fill("E2E Hernoemd");
  await page.getByRole("button", { name: "Naam opslaan" }).click();
  const renamed = page.getByRole("article", { name: "Profiel E2E Hernoemd" });
  await expect(renamed).toBeVisible();

  let deleteDialogMessage = "";
  page.once("dialog", async (dialog) => {
    deleteDialogMessage = dialog.message();
    await dialog.accept();
  });
  await renamed
    .getByRole("button", { name: "Profiel E2E Hernoemd verwijderen" })
    .click();
  expect(deleteDialogMessage).toContain("huidige dashboard blijft ongewijzigd");
  await expect(renamed).toHaveCount(0);
  dashboard = (await (
    await request.get("/api/dashboard")
  ).json()) as typeof dashboard;
  expect(dashboard.profiles.some((item) => item.name === "E2E Hernoemd")).toBe(
    false,
  );
});
