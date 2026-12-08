import { expect, test } from "./e2e-helpers";
import type { DashboardPayload } from "../src/shared/contracts";

test("nieuw ontdekte apps kunnen samen worden ingedeeld en beoordeeld", async ({
  page,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium");
  const inventory = (await (
    await request.get("/api/dashboard")
  ).json()) as DashboardPayload;
  const freshApps = inventory.apps.filter((app) => app.isNew);
  expect(freshApps.length).toBeGreaterThan(1);
  await page.goto("/");
  await page.getByRole("button", { name: /nieuwe apps ontdekt/ }).click();
  await expect(
    page.getByRole("button", { name: /Nieuw ontdekt/ }),
  ).toHaveAttribute("aria-pressed", "true");
  for (const app of freshApps.slice(0, 2)) {
    await page
      .getByRole("checkbox", { name: `Selecteer ${app.displayName}` })
      .check();
  }
  const category = inventory.categories[0]!;
  await page
    .getByRole("combobox", { name: "Categorie voor geselecteerde apps" })
    .selectOption(category.id);
  await page.getByRole("button", { name: "Categorie toepassen" }).click();
  await expect(
    page.getByRole("article").filter({ hasText: freshApps[0]!.displayName }),
  ).toContainText(category.name);
  await page.getByRole("button", { name: "Markeer als beoordeeld" }).click();
  await expect(
    page.getByRole("checkbox", {
      name: `Selecteer ${freshApps[0]!.displayName}`,
    }),
  ).toHaveCount(0);
  const updated = (await (
    await request.get("/api/dashboard")
  ).json()) as DashboardPayload;
  for (const app of freshApps.slice(0, 2)) {
    expect(updated.apps.find(({ id }) => id === app.id)).toMatchObject({
      categoryId: category.id,
      isNew: false,
      visible: app.visible,
    });
  }
});
