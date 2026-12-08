import { expect, test } from "./e2e-helpers";
import type { DashboardPayload } from "../src/shared/contracts";

test("de mobiele categorie blijft bereikbaar en past het dashboard aan", async ({
  page,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium");
  const { apps, categories } = (await (
    await request.get("/api/dashboard")
  ).json()) as DashboardPayload;
  for (const [index, app] of apps.entries()) {
    await request.patch(`/api/apps/${app.id}`, {
      data: {
        visible: true,
        categoryId: categories[index % categories.length]!.id,
      },
    });
  }
  await page.goto("/");
  const picker = page.getByRole("combobox", { name: "Categorie kiezen" });
  await expect(picker).toHaveValue("all");
  await page.evaluate(() =>
    window.scrollTo(0, document.documentElement.scrollHeight),
  );
  await expect
    .poll(async () => {
      const top = (await picker.boundingBox())?.y;
      return top !== undefined && top >= 71 && top < 110;
    })
    .toBe(true);
  await picker.selectOption(categories[0]!.id);
  await expect(page.locator(".dashboard-groups .app-section h2")).toHaveText(
    categories[0]!.name,
  );
});

test("een vaste favoriet blijft staan en kan worden losgemaakt", async ({
  page,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium");
  const { favorites } = (await (
    await request.get("/api/dashboard")
  ).json()) as DashboardPayload;
  const favorite = favorites[0]!;
  await page.goto("/");
  const section = page.getByRole("region", { name: "Vastgezet" });
  await section.getByText("Snelkoppelingen beheren").click();
  await section
    .getByRole("combobox", { name: "App of favoriet" })
    .selectOption(`favorite:${favorite.id}`);
  await section.getByRole("button", { name: "Vastzetten" }).click();
  await page.reload();
  await expect(
    section.getByRole("link", { name: favorite.name }),
  ).toHaveAttribute("href", favorite.url);
  await section.getByText("Snelkoppelingen beheren").click();
  await section
    .getByRole("button", { name: `${favorite.name} losmaken` })
    .click();
  await expect(section.getByRole("link", { name: favorite.name })).toHaveCount(
    0,
  );
});
