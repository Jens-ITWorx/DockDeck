import { expect, openSettings, test } from "./e2e-helpers";

test("dashboard en instellingen blijven bruikbaar zonder horizontale overflow", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  const compact = ["mobile-chromium", "tablet-chromium"].includes(
    testInfo.project.name,
  );
  await expect(
    page.getByRole("navigation", {
      name: compact ? "Mobiele navigatie" : "Dashboardnavigatie",
    }),
  ).toBeVisible();
  await expect(
    page.getByLabel(
      testInfo.project.name === "mobile-chromium"
        ? "Zoek apps en favorieten mobiel"
        : "Zoek apps, favorieten of Google",
    ),
  ).toBeVisible();
  if (testInfo.project.name === "ultrawide-chromium") {
    const widgetDock = page.locator(".dashboard-insights-panel");
    await expect(widgetDock).toHaveAttribute("open", "");
    const dockBox = await widgetDock.boundingBox();
    const groupsBox = await page.locator(".dashboard-groups").boundingBox();
    expect(dockBox).not.toBeNull();
    expect(groupsBox).not.toBeNull();
    expect(dockBox!.x).toBeGreaterThan(groupsBox!.x);
  }
  await openSettings(page, testInfo.project.name);
  await expect(
    page.getByRole("heading", { name: "App Beheer", exact: true }),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test("Full HD zijbalken zijn compact, inklapbaar en onthouden hun stand", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "fullhd-chromium",
    "Deze controle hoort bij de Full HD-layout",
  );

  await page.setViewportSize({ width: 1860, height: 1080 });
  await page.goto("/");
  const workspace = page.locator(".dashboard-workspace");
  const leftRail = page.locator(".dashboard-rail");
  const widgetDock = page.locator(".dashboard-insights-panel");
  const categoryTabs = page.locator(".category-tabs");

  const openRailBox = (await leftRail.boundingBox())!;
  const railIntroBox = (await page.locator(".rail-intro").boundingBox())!;
  expect(openRailBox.width).toBeLessThanOrEqual(260);
  expect(railIntroBox.y - openRailBox.y).toBeLessThanOrEqual(32);
  const railCollapseBox = (await page
    .getByRole("button", { name: "Linkerzijbalk inklappen" })
    .boundingBox())!;
  expect(railCollapseBox.y - openRailBox.y).toBeLessThanOrEqual(32);
  await expect(
    page.getByRole("button", { name: "Linkerzijbalk inklappen" }),
  ).toHaveCSS("position", "static");
  await expect(widgetDock).not.toHaveAttribute("open", "");
  await expect(widgetDock).toHaveCSS("position", "fixed");
  expect((await widgetDock.boundingBox())!.width).toBeLessThanOrEqual(72);
  const categoryOverflow = await categoryTabs.evaluate(
    (element) => element.scrollWidth - element.clientWidth,
  );
  await expect(categoryTabs).toHaveCSS("flex-wrap", "wrap");
  expect(categoryOverflow).toBeLessThanOrEqual(1);

  await page.getByRole("button", { name: "Linkerzijbalk inklappen" }).click();
  await expect(workspace).toHaveClass(/rail-collapsed/);
  expect((await leftRail.boundingBox())!.width).toBeLessThanOrEqual(72);

  await widgetDock.locator("summary").click();
  await expect(widgetDock).toHaveAttribute("open", "");
  expect((await widgetDock.boundingBox())!.width).toBeLessThanOrEqual(460);

  await page.reload();
  await expect(workspace).toHaveClass(/rail-collapsed/);
  await expect(widgetDock).toHaveAttribute("open", "");

  await openSettings(page, testInfo.project.name);
  const settingsLayout = page.locator(".settings-layout");
  const openSettingsRailBox = (await page
    .locator(".settings-sidebar")
    .boundingBox())!;
  const settingsEyebrowBox = (await page
    .locator(".settings-sidebar-header .eyebrow")
    .boundingBox())!;
  expect(settingsEyebrowBox.y - openSettingsRailBox.y).toBeLessThanOrEqual(32);
  const settingsCollapseBox = (await page
    .getByRole("button", { name: "Instellingenzijbalk inklappen" })
    .boundingBox())!;
  expect(settingsCollapseBox.y - openSettingsRailBox.y).toBeLessThanOrEqual(32);
  await expect(
    page.getByRole("button", { name: "Instellingenzijbalk inklappen" }),
  ).toHaveCSS("position", "static");
  await page
    .getByRole("button", { name: "Instellingenzijbalk inklappen" })
    .click();
  await expect(settingsLayout).toHaveClass(/sidebar-collapsed/);
  expect((await page.locator(".settings-sidebar").boundingBox())!.width).toBe(
    72,
  );
});

test("legt de finale Stitch-compositie op de canonieke viewports vast", async ({
  page,
  request,
}, testInfo) => {
  const dashboardResponse = await request.get("/api/dashboard");
  const dashboard = (await dashboardResponse.json()) as {
    apps: Array<{ id: string; technicalName: string }>;
    categories: Array<{ id: string; name: string }>;
    favorites: Array<{ id: string }>;
  };
  let smartHome = dashboard.categories.find(
    (category) => category.name === "Smart Home",
  );
  if (!smartHome) {
    const response = await request.post("/api/categories", {
      data: { name: "Smart Home", icon: "House", sortOrder: 20 },
    });
    smartHome = (await response.json()) as { id: string; name: string };
  }
  const media = dashboard.categories.find(
    (category) => category.name === "Media",
  );
  const tools = dashboard.categories.find(
    (category) => category.name === "Tools",
  );
  for (const app of dashboard.apps) {
    const isHome = /home/i.test(app.technicalName);
    const isMedia = /plex|immich/i.test(app.technicalName);
    await request.patch(`/api/apps/${app.id}`, {
      data: {
        visible: !/paperless/i.test(app.technicalName),
        categoryId: isHome
          ? smartHome.id
          : isMedia
            ? (media?.id ?? null)
            : (tools?.id ?? null),
      },
    });
  }
  if (dashboard.favorites.length === 0) {
    for (const [index, favorite] of [
      ["Google", "https://google.com"],
      ["YouTube", "https://youtube.com"],
      ["GitHub", "https://github.com"],
    ].entries()) {
      await request.post("/api/favorites", {
        data: {
          name: favorite[0],
          url: favorite[1],
          icon: null,
          categoryId: null,
          sortOrder: index,
        },
      });
    }
  }
  await request.patch("/api/preferences", { data: { theme: "dark" } });
  await page.goto("/");
  await expect(page.getByRole("main")).toBeVisible();
  const inferredAppIcons = page.locator(".app-tile .app-brand-icon");
  expect(await inferredAppIcons.count()).toBeGreaterThan(0);
  await expect(page.locator(".app-monogram")).toHaveCount(0);

  const screenshotRoot = "docs/design/dockdeck-canon-v1/implementation";
  if (testInfo.project.name === "desktop-chromium") {
    await page.screenshot({
      path: `${screenshotRoot}/dashboard-dark-desktop-1440x900.png`,
    });
    await page.keyboard.press("Control+K");
    await page.getByLabel("Zoek apps, favorieten of Google").fill("Plex");
    await page.screenshot({
      path: `${screenshotRoot}/quick-launch-dark-desktop-1440x900.png`,
    });
    await page.keyboard.press("Escape");
    await openSettings(page, testInfo.project.name);
    await page.screenshot({
      path: `${screenshotRoot}/settings-apps-dark-desktop-1440x900.png`,
    });
    await page
      .getByRole("button", { name: /Bewerken/ })
      .first()
      .click();
    await page.screenshot({
      path: `${screenshotRoot}/app-drawer-dark-desktop-1440x900.png`,
    });
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Sluiten", exact: true })
      .click();
    await request.patch("/api/preferences", { data: { theme: "light" } });
    await page.goto("/");
    await page.screenshot({
      path: `${screenshotRoot}/dashboard-light-desktop-1440x900.png`,
    });
    await page.keyboard.press("Control+K");
    await page.getByLabel("Zoek apps, favorieten of Google").fill("Plex");
    await page.screenshot({
      path: `${screenshotRoot}/quick-launch-light-desktop-1440x900.png`,
    });
    await page.keyboard.press("Escape");
    await openSettings(page, testInfo.project.name);
    await page.screenshot({
      path: `${screenshotRoot}/settings-apps-light-desktop-1440x900.png`,
    });
  } else if (testInfo.project.name === "mobile-chromium") {
    await page.screenshot({
      path: `${screenshotRoot}/dashboard-dark-mobile-390x844.png`,
    });
    await request.patch("/api/preferences", { data: { theme: "light" } });
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.getByTestId("favorite-tile").first()).toBeVisible();
    await page.screenshot({
      path: `${screenshotRoot}/dashboard-light-mobile-390x844.png`,
    });
    await request.patch("/api/preferences", { data: { theme: "dark" } });
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await openSettings(page, testInfo.project.name);
    await page
      .getByRole("button", { name: /Bewerken/ })
      .first()
      .click();
    await page.screenshot({
      path: `${screenshotRoot}/app-drawer-mobile-390x844.png`,
    });
  } else if (testInfo.project.name === "tablet-chromium") {
    await page.screenshot({
      path: `${screenshotRoot}/dashboard-dark-tablet-768x1024.png`,
    });
  } else if (testInfo.project.name === "ultrawide-chromium") {
    await page.screenshot({
      path: `${screenshotRoot}/dashboard-dark-ultrawide-3440x1440.png`,
    });
  } else {
    await page.screenshot({
      path: `${screenshotRoot}/dashboard-dark-fullhd-1920x1080.png`,
    });
  }
});
