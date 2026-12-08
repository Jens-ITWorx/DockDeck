import { expect, test } from "./e2e-helpers";

test("dashboard en Quick Launch vormen de primaire startflow", async ({
  page,
  context,
  request,
}, testInfo) => {
  test.setTimeout(90_000);
  test.skip(
    testInfo.project.name !== "desktop-chromium",
    "De desktopflow wordt eenmaal uitgevoerd",
  );

  const { apps } = (await (await request.get("/api/dashboard")).json()) as {
    apps: Array<{ id: string; technicalName: string }>;
  };
  const plex = apps.find((app) => /plex/i.test(app.technicalName));
  expect(plex).toBeDefined();
  expect(
    (
      await request.patch(`/api/apps/${plex!.id}`, { data: { visible: true } })
    ).ok(),
  ).toBeTruthy();

  await page.goto("/");
  await expect(page.getByRole("main")).toBeVisible();
  await expect(
    page.getByRole("img", { name: "ITWorx.tech" }).first(),
  ).toBeVisible();
  await expect(
    page.locator('img[src="/dockdeck-mark-v2.svg"]').first(),
  ).toBeVisible();
  await expect(
    page.getByText("DockDeck", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByLabel("Ontwikkeld door Jens van ITWorx.tech").first(),
  ).toBeVisible();
  await expect(page.getByText(/App-API vergrendeld/i)).toHaveCount(0);
  await expect(page.getByText(/App-detail optioneel/i)).toHaveCount(0);
  await expect(page.getByText("Niet gekoppeld", { exact: true })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("navigation", { name: "Dashboardnavigatie" }),
  ).toBeVisible();
  await expect(page.getByLabel(/graden.*Mol/)).toBeVisible();
  await expect(
    page.getByRole("complementary", {
      name: "Favorieten en deckstatus",
    }),
  ).toBeVisible();
  const favoriteFolder = page.locator(".rail-folder-toggle").first();
  await expect(favoriteFolder).toContainText("Losse favorieten");
  await expect(favoriteFolder).toContainText("3");
  await expect(favoriteFolder).toHaveAttribute("aria-expanded", "false");
  await favoriteFolder.click();
  await expect(favoriteFolder).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByRole("link", { name: /Google/ }).first(),
  ).toBeVisible();
  await expect(page.getByText("Live inzicht", { exact: true })).toBeVisible();
  await page.locator(".dashboard-insights-panel > summary").click();
  await expect(
    page.getByRole("region", { name: "Servicepanelen" }),
  ).toBeVisible();

  const refreshResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/discovery/sync") &&
      response.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Statussen vernieuwen" })
    .first()
    .click();
  expect((await refreshResponse).status()).toBe(200);

  await page.keyboard.press("Control+K");
  const search = page.getByLabel("Zoek apps, favorieten of Google");
  await expect(search).toBeFocused();
  await search.fill("Google");
  const favoriteResults = page
    .locator(".result-group")
    .filter({ has: page.getByRole("heading", { name: "Favorieten" }) });
  await expect(
    favoriteResults.locator(".app-icon-image, .app-brand-icon"),
  ).toHaveCount(1);
  await search.fill("Plex");
  await expect(
    page.getByRole("option", { name: /Plex Media Server/ }),
  ).toBeVisible();

  const googlePopupPromise = context.waitForEvent("page");
  await page.getByRole("option", { name: /Zoeken op Google naar/ }).click();
  const googlePopup = await googlePopupPromise;
  expect(googlePopup.url()).toContain("google.com/search");
  await googlePopup.close();
});

test("dashboardcategorieën filteren de zichtbare snelkoppelingen", async ({
  page,
  request,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-chromium",
    "De desktopflow wordt eenmaal uitgevoerd",
  );

  const dashboard = await (await request.get("/api/dashboard")).json();
  const [firstApp, secondApp] = dashboard.apps;
  const [firstCategory, secondCategory] = dashboard.categories;
  expect(firstApp).toBeTruthy();
  expect(secondApp).toBeTruthy();
  expect(firstCategory).toBeTruthy();
  expect(secondCategory).toBeTruthy();
  await request.patch(`/api/apps/${firstApp.id}`, {
    data: { visible: true, categoryId: firstCategory.id },
  });
  await request.patch(`/api/apps/${secondApp.id}`, {
    data: { visible: true, categoryId: secondCategory.id },
  });

  await page.goto("/");
  const categoryButton = page
    .locator(".category-tabs button")
    .filter({ hasText: firstCategory.name })
    .first();
  await categoryButton.click();

  await expect(categoryButton).toHaveClass(/active/);
  await expect(page.locator(".dashboard-groups .app-section")).toHaveCount(1);
  await expect(page.locator(".dashboard-groups .app-section h2")).toContainText(
    firstCategory.name,
  );
});

test("Mijn projecten-filter toont alleen gemarkeerde eigen apps en onthoudt de keuze", async ({
  page,
  request,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-chromium",
    "De desktopflow wordt eenmaal uitgevoerd",
  );

  const dashboard = (await (await request.get("/api/dashboard")).json()) as {
    apps: Array<{ id: string; displayName: string }>;
  };
  const [personalApp, otherApp] = dashboard.apps;
  expect(personalApp).toBeTruthy();
  expect(otherApp).toBeTruthy();

  await request.patch(`/api/apps/${personalApp!.id}`, {
    data: { visible: true, personalProject: true },
  });
  await request.patch(`/api/apps/${otherApp!.id}`, {
    data: { visible: true, personalProject: false },
  });

  await page.goto("/");
  const focusToggle = page.getByRole("button", { name: /Mijn projecten/ });
  const personalTile = page
    .locator(".app-tile")
    .filter({ hasText: personalApp!.displayName });
  const otherTile = page
    .locator(".app-tile")
    .filter({ hasText: otherApp!.displayName });

  await expect(focusToggle).toHaveAttribute("aria-pressed", "false");
  await expect(personalTile).toBeVisible();
  await expect(otherTile).toBeVisible();

  await focusToggle.click();
  await expect(focusToggle).toHaveAttribute("aria-pressed", "true");
  await expect(personalTile).toBeVisible();
  await expect(otherTile).toHaveCount(0);

  await page.reload();
  await expect(focusToggle).toHaveAttribute("aria-pressed", "true");
  await expect(personalTile).toBeVisible();
  await expect(otherTile).toHaveCount(0);
});

test("launch history stays local, filters stale items, and remains optional", async ({
  page,
  context,
  request,
}, testInfo) => {
  test.setTimeout(90_000);
  test.skip(
    testInfo.project.name !== "desktop-chromium",
    "De launcherhistorieflow wordt eenmaal uitgevoerd",
  );

  const dashboard = (await (await request.get("/api/dashboard")).json()) as {
    apps: Array<{
      id: string;
      displayName: string;
      visible: boolean;
      localUrl: string | null;
      localUrlOverride: string | null;
      externalUrl: string | null;
      externalUrlOverride: string | null;
    }>;
    favorites: Array<{ id: string; name: string }>;
    preferences: { externalAccess: boolean };
  };
  const currentUrl = (app: (typeof dashboard.apps)[number]) =>
    dashboard.preferences.externalAccess
      ? app.externalUrlOverride ||
        app.externalUrl ||
        app.localUrlOverride ||
        app.localUrl
      : app.localUrlOverride || app.localUrl;
  const visibleApp = dashboard.apps.find(
    (app) => app.visible && currentUrl(app),
  );
  const hiddenApp = dashboard.apps.find(
    (app) => !app.visible && currentUrl(app),
  );
  const noUrlApp = dashboard.apps.find(
    (app) => app.visible && !currentUrl(app),
  );
  const favorite = dashboard.favorites[0];
  expect(favorite).toBeDefined();

  const openedAt = Date.now() - 30_000;
  const initialHistory = [
    ...(visibleApp
      ? [{ key: `app:${visibleApp.id}`, lastOpenedAt: openedAt, count: 3 }]
      : []),
    {
      key: `favorite:${favorite!.id}`,
      lastOpenedAt: openedAt - 1_000,
      count: 7,
    },
    ...(hiddenApp
      ? [
          {
            key: `app:${hiddenApp.id}`,
            lastOpenedAt: openedAt + 1_000,
            count: 99,
          },
        ]
      : []),
    ...(noUrlApp
      ? [
          {
            key: `app:${noUrlApp.id}`,
            lastOpenedAt: openedAt + 1_500,
            count: 80,
          },
        ]
      : []),
    {
      key: "favorite:deleted-from-dashboard",
      lastOpenedAt: openedAt + 2_000,
      count: 100,
    },
  ];
  await context.addInitScript((history) => {
    if (window.location.hostname === "127.0.0.1") {
      window.localStorage.setItem(
        "dockdeck.launch-history.v1",
        JSON.stringify(history),
      );
    }
  }, initialHistory);
  await context.route("https://**/favicon.ico", (route) =>
    route.fulfill({
      status: 200,
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>',
    }),
  );

  await page.goto("/");
  const historySection = page.getByTestId("launch-history");
  await expect(historySection).toBeVisible();
  const historyCards = historySection.locator(".launch-history-card");
  await expect(historyCards).toHaveCount(visibleApp ? 2 : 1);
  if (visibleApp) {
    await expect(historyCards.first()).toHaveAttribute(
      "data-launch-key",
      `app:${visibleApp.id}`,
    );
  }
  if (hiddenApp) {
    await expect(
      historySection.locator(`[data-launch-key="app:${hiddenApp.id}"]`),
    ).toHaveCount(0);
  }
  if (noUrlApp) {
    await expect(
      historySection.locator(`[data-launch-key="app:${noUrlApp.id}"]`),
    ).toHaveCount(0);
  }
  await expect(
    historySection.locator(
      '[data-launch-key="favorite:deleted-from-dashboard"]',
    ),
  ).toHaveCount(0);

  await historySection.getByRole("button", { name: "Veel gebruikt" }).click();
  await expect(historyCards.first()).toHaveAttribute(
    "data-launch-key",
    `favorite:${favorite!.id}`,
  );
  await historySection.getByRole("button", { name: "Verbergen" }).click();
  await expect(historySection.locator(".launch-history-grid")).toHaveCount(0);
  await historySection.getByRole("button", { name: "Tonen" }).click();
  await expect(historyCards).toHaveCount(visibleApp ? 2 : 1);

  const retained = await page.evaluate(() => {
    const value = window.localStorage.getItem("dockdeck.launch-history.v1");
    return value ? JSON.parse(value) : [];
  });
  expect(retained.map((item: { key: string }) => item.key).sort()).toEqual(
    [
      ...(visibleApp ? [`app:${visibleApp.id}`] : []),
      `favorite:${favorite!.id}`,
    ].sort(),
  );

  await historySection
    .getByRole("button", { name: "Recente geschiedenis wissen" })
    .click();
  await expect(historySection.locator(".launch-history-empty")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.localStorage.getItem("dockdeck.launch-history.v1"),
      ),
    )
    .toBeNull();

  if (hiddenApp) {
    await page.keyboard.press("Control+K");
    await page
      .getByLabel("Zoek apps, favorieten of Google")
      .fill(hiddenApp.displayName);
    const hiddenResult = page
      .locator(".result-group [role=option]")
      .filter({ hasText: hiddenApp.displayName })
      .first();
    const hiddenPopupPromise = context.waitForEvent("page");
    await hiddenResult.click();
    const hiddenPopup = await hiddenPopupPromise;
    await hiddenPopup.close();
    await expect
      .poll(() =>
        page.evaluate(() =>
          window.localStorage.getItem("dockdeck.launch-history.v1"),
        ),
      )
      .toBeNull();
  }

  await expect(page.locator(".sync-status-button").first()).toBeEnabled();
  const apiRequests: string[] = [];
  context.on("request", (apiRequest) => {
    const url = new URL(apiRequest.url());
    if (url.pathname.startsWith("/api/")) {
      apiRequests.push(`${apiRequest.method()} ${url.pathname}`);
    }
  });
  await page.keyboard.press("Control+K");
  const quickLink = page
    .locator(".quick-links-grid")
    .getByRole("link", { name: new RegExp(favorite!.name) })
    .first();
  const popupPromise = context.waitForEvent("page");
  await quickLink.click();
  const popup = await popupPromise;
  await popup.close();

  await expect
    .poll(() =>
      page.evaluate(() => {
        const value = window.localStorage.getItem("dockdeck.launch-history.v1");
        return value ? JSON.parse(value) : [];
      }),
    )
    .toMatchObject([{ key: `favorite:${favorite!.id}`, count: 1 }]);
  const localHistory = await page.evaluate(() => {
    const value = window.localStorage.getItem("dockdeck.launch-history.v1");
    return value ? JSON.parse(value) : [];
  });
  expect(Object.keys(localHistory[0]).sort()).toEqual([
    "count",
    "key",
    "lastOpenedAt",
  ]);
  expect(
    await page.evaluate(() => Object.keys(window.localStorage).sort()),
  ).toEqual(["dockdeck.launch-history.v1"]);
  expect(apiRequests.filter((request) => !request.startsWith("GET "))).toEqual(
    [],
  );
  expect(apiRequests).not.toContain("GET /api/export");
  expect(
    apiRequests.some((request) => request.includes("launch-history")),
  ).toBe(false);
});

test("apps can be dragged within a category and the order is persisted", async ({
  page,
  request,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-chromium",
    "De dragflow wordt eenmaal uitgevoerd",
  );

  const dashboard = (await (await request.get("/api/dashboard")).json()) as {
    apps: Array<{
      id: string;
      displayName: string;
      visible: boolean;
      categoryId: string | null;
      sortOrder: number;
    }>;
  };
  const [sourceApp, targetApp] = dashboard.apps;
  expect(sourceApp).toBeTruthy();
  expect(targetApp).toBeTruthy();

  const categoryResponse = await request.post("/api/categories", {
    data: {
      name: `Sorteerproef ${Date.now()}`,
      icon: "Layers3",
      sortOrder: 10_000,
    },
  });
  expect(categoryResponse.ok()).toBeTruthy();
  const category = (await categoryResponse.json()) as { id: string };
  const otherCategoryResponse = await request.post("/api/categories", {
    data: {
      name: `Sorteerproef elders ${Date.now()}`,
      icon: "Layers3",
      sortOrder: 10_000,
    },
  });
  expect(otherCategoryResponse.ok()).toBeTruthy();
  const otherCategory = (await otherCategoryResponse.json()) as { id: string };

  try {
    await request.patch(`/api/apps/${sourceApp!.id}`, {
      data: { visible: true, categoryId: category.id, sortOrder: 0 },
    });
    await request.patch(`/api/apps/${targetApp!.id}`, {
      data: { visible: true, categoryId: category.id, sortOrder: 10 },
    });

    await page.goto("/");
    const appGrid = page
      .locator(".dashboard-groups .app-grid")
      .filter({ hasText: sourceApp!.displayName })
      .filter({ hasText: targetApp!.displayName });
    const sourceCard = appGrid
      .locator(".sortable-list-item")
      .filter({ hasText: sourceApp!.displayName });
    const targetCard = appGrid
      .locator(".sortable-list-item")
      .filter({ hasText: targetApp!.displayName });
    await expect(sourceCard).toBeVisible();
    await expect(targetCard).toBeVisible();
    await expect(sourceCard.locator(".sortable-handle")).toHaveCount(0);
    await page.getByRole("button", { name: "Indeling bewerken" }).click();

    const sourceHandle = sourceCard.locator(".sortable-handle");
    const sourceBounds = await sourceHandle.boundingBox();
    const targetBounds = await targetCard.boundingBox();
    expect(sourceBounds).not.toBeNull();
    expect(targetBounds).not.toBeNull();
    await page.mouse.move(
      sourceBounds!.x + sourceBounds!.width / 2,
      sourceBounds!.y + sourceBounds!.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      targetBounds!.x + targetBounds!.width * 0.9,
      targetBounds!.y + targetBounds!.height / 2,
      { steps: 5 },
    );
    await page.mouse.up();

    await expect
      .poll(async () => {
        const current = (await (
          await request.get("/api/dashboard")
        ).json()) as {
          apps: Array<{ id: string; categoryId: string | null }>;
        };
        return current.apps
          .filter((app) => app.categoryId === category.id)
          .map((app) => app.id);
      })
      .toEqual([targetApp!.id, sourceApp!.id]);

    await request.patch(`/api/apps/${targetApp!.id}`, {
      data: { categoryId: otherCategory.id, sortOrder: 0 },
    });
    await page.reload();
    await page.getByRole("button", { name: "Indeling bewerken" }).click();
    const sourceCardAfterSplit = page
      .locator(".dashboard-groups .sortable-list-item")
      .filter({ hasText: sourceApp!.displayName });
    const otherCategoryCard = page
      .locator(".dashboard-groups .sortable-list-item")
      .filter({ hasText: targetApp!.displayName });
    const sourceHandleAfterSplit =
      sourceCardAfterSplit.locator(".sortable-handle");
    const sourceBoundsAfterSplit = await sourceHandleAfterSplit.boundingBox();
    const otherCategoryBounds = await otherCategoryCard.boundingBox();
    expect(sourceBoundsAfterSplit).not.toBeNull();
    expect(otherCategoryBounds).not.toBeNull();
    await page.mouse.move(
      sourceBoundsAfterSplit!.x + sourceBoundsAfterSplit!.width / 2,
      sourceBoundsAfterSplit!.y + sourceBoundsAfterSplit!.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      otherCategoryBounds!.x + otherCategoryBounds!.width / 2,
      otherCategoryBounds!.y + otherCategoryBounds!.height / 2,
      { steps: 5 },
    );
    await page.mouse.up();
    const unchangedCategories = (await (
      await request.get("/api/dashboard")
    ).json()) as {
      apps: Array<{ id: string; categoryId: string | null }>;
    };
    expect(
      unchangedCategories.apps.find((app) => app.id === sourceApp!.id)
        ?.categoryId,
    ).toBe(category.id);
    expect(
      unchangedCategories.apps.find((app) => app.id === targetApp!.id)
        ?.categoryId,
    ).toBe(otherCategory.id);
    expect(page.context().pages()).toHaveLength(1);
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem("dockdeck.launch-history.v1"),
      ),
    ).toBeNull();
  } finally {
    await request.patch(`/api/apps/${sourceApp!.id}`, {
      data: {
        visible: sourceApp!.visible,
        categoryId: sourceApp!.categoryId,
        sortOrder: sourceApp!.sortOrder,
      },
    });
    await request.patch(`/api/apps/${targetApp!.id}`, {
      data: {
        visible: targetApp!.visible,
        categoryId: targetApp!.categoryId,
        sortOrder: targetApp!.sortOrder,
      },
    });
    await request.delete(`/api/categories/${otherCategory.id}`);
    await request.delete(`/api/categories/${category.id}`);
  }
});
