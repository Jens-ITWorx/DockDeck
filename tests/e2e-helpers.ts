import { expect, test, type Page } from "@playwright/test";

export { expect, test };

const browserErrors = new WeakMap<Page, string[]>();

test.beforeAll(async ({ request }) => {
  const dashboard = (await (await request.get("/api/dashboard")).json()) as {
    favorites: Array<{ id: string }>;
  };
  for (const favorite of dashboard.favorites) {
    await request.delete(`/api/favorites/${favorite.id}`);
  }
  for (const [index, [name, url]] of [
    ["Google", "https://google.com"],
    ["YouTube", "https://youtube.com"],
    ["GitHub", "https://github.com"],
  ].entries()) {
    await request.post("/api/favorites", {
      data: { name, url, icon: null, categoryId: null, sortOrder: index },
    });
  }
});

test.beforeEach(async ({ baseURL, context, page }) => {
  // Exercise real popup navigation without depending on third-party websites.
  const dashboardOrigin = new URL(baseURL!).origin;
  await context.route(
    (url) => url.origin !== dashboardOrigin,
    (route) =>
      route.request().isNavigationRequest()
        ? route.fulfill({ contentType: "text/html", body: "<!doctype html>" })
        : route.fallback(),
  );
  const errors: string[] = [];
  browserErrors.set(page, errors);
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
});

test.afterEach(async ({ page }) => {
  expect(browserErrors.get(page) ?? []).toEqual([]);
});

export const openSettings = async (
  page: import("@playwright/test").Page,
  projectName: string,
) => {
  if (["mobile-chromium", "tablet-chromium"].includes(projectName)) {
    await page
      .getByRole("navigation", { name: "Mobiele navigatie" })
      .getByRole("button", { name: "Instellingen" })
      .click();
    return;
  }
  await page.getByRole("button", { name: "Instellingen openen" }).click();
};
