import { expect, openSettings, test } from "./e2e-helpers";

test("achtergrondpresets en een geüploade wallpaper wijzigen de zichtbare canvas", async ({
  page,
  request,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-chromium",
    "De visuele achtergrondflow wordt eenmaal uitgevoerd",
  );

  await request.delete("/api/wallpaper");
  await request.patch("/api/preferences", {
    data: {
      backgroundStyle: "aurora",
      wallpaperFit: "contain",
      wallpaperPositionX: 50,
      wallpaperPositionY: 50,
      wallpaperZoom: 100,
    },
  });
  await page.goto("/");

  const selectBackground = async (
    name: "Aurora" | "Blauwdruk" | "Minimaal",
  ) => {
    await openSettings(page, testInfo.project.name);
    await page
      .getByRole("navigation", { name: "Instellingensecties" })
      .getByRole("button", { name: "Weergave" })
      .click();
    await page.locator(".appearance-advanced > summary").click();
    await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-background",
      { Aurora: "aurora", Blauwdruk: "grid", Minimaal: "minimal" }[name],
    );
    await page
      .locator(".settings-topbar nav")
      .getByRole("button", { name: "Dashboard" })
      .click();
    return page.locator(".dashboard-canvas").evaluate((element) => ({
      image: getComputedStyle(element).backgroundImage,
      size: getComputedStyle(element).backgroundSize,
    }));
  };

  const aurora = await selectBackground("Aurora");
  const grid = await selectBackground("Blauwdruk");
  const minimal = await selectBackground("Minimaal");
  expect(new Set([aurora.image, grid.image, minimal.image]).size).toBe(3);
  expect(grid.size).toContain("40px");

  await openSettings(page, testInfo.project.name);
  await page
    .getByRole("navigation", { name: "Instellingensecties" })
    .getByRole("button", { name: "Weergave" })
    .click();
  await page.locator(".appearance-advanced > summary").click();
  await page
    .locator('.wallpaper-settings input[type="file"]')
    .setInputFiles("public/dockdeck-icon.png");
  await expect(
    page.locator(".wallpaper-editor-preview .wallpaper-preview-image"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Vullend" }).click();
  await page.getByLabel("Horizontale wallpaperfocus").fill("32");
  await page.getByLabel("Verticale wallpaperfocus").fill("68");
  await page.getByLabel("Wallpaperzoom").fill("120");
  await page.getByRole("button", { name: "Toepassen" }).click();
  await page
    .locator(".settings-topbar nav")
    .getByRole("button", { name: "Dashboard" })
    .click();
  await expect(page.locator(".dashboard")).toHaveClass(/has-wallpaper/);
  const wallpaperStage = page.locator(".dashboard-wallpaper-stage");
  const wallpaperImage = wallpaperStage.locator(".dashboard-wallpaper-image");
  const wallpaperAmbient = wallpaperStage.locator(
    ".dashboard-wallpaper-ambient",
  );
  await expect(wallpaperStage).toBeVisible();
  await expect(wallpaperImage).toHaveAttribute("src", /\/api\/wallpaper/);
  await expect(wallpaperAmbient).toHaveAttribute("src", /\/api\/wallpaper/);
  await expect
    .poll(() =>
      wallpaperImage.evaluate((element) => ({
        fit: getComputedStyle(element).objectFit,
        position: getComputedStyle(element).objectPosition,
        transform: getComputedStyle(element).transform,
      })),
    )
    .toMatchObject({
      fit: "cover",
      position: "32% 68%",
    });
  const stageBeforeScroll = await wallpaperStage.boundingBox();
  const canvasBackground = await page
    .locator(".dashboard-canvas")
    .evaluate((element) => ({
      color: getComputedStyle(element).backgroundColor,
      image: getComputedStyle(element).backgroundImage,
    }));
  expect(stageBeforeScroll?.x).toBe(0);
  expect(stageBeforeScroll?.width).toBe(testInfo.project.use.viewport!.width);
  expect(stageBeforeScroll?.y).toBe(72);
  expect(stageBeforeScroll?.height).toBe(
    testInfo.project.use.viewport!.height - 72,
  );
  expect(canvasBackground.image).toBe("none");
  expect(canvasBackground.color).toBe("rgba(0, 0, 0, 0)");
  await page.evaluate(() => window.scrollTo(0, 900));
  await page.waitForTimeout(100);
  const stageAfterScroll = await wallpaperStage.boundingBox();
  expect(stageBeforeScroll?.height).toBeLessThanOrEqual(
    testInfo.project.use.viewport!.height,
  );
  expect(stageAfterScroll?.y).toBeLessThanOrEqual(stageBeforeScroll!.y);
  expect(stageAfterScroll?.y).toBeGreaterThanOrEqual(71);

  await request.delete("/api/wallpaper");
  await request.patch("/api/preferences", {
    data: {
      backgroundStyle: "aurora",
      wallpaperFit: "contain",
      wallpaperPositionX: 50,
      wallpaperPositionY: 50,
      wallpaperZoom: 100,
    },
  });
});
