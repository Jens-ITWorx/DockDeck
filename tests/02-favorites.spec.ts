import { expect, test } from "./e2e-helpers";

test("favorietenbeheer kan zelf mappen voor de favorietenbalk aanmaken", async ({
  page,
  request,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop-chromium",
    "De desktopflow wordt eenmaal uitgevoerd",
  );

  const folderName = "Werk";
  const initialDashboard = (await (
    await request.get("/api/dashboard")
  ).json()) as {
    categories: Array<{ id: string; name: string }>;
    favorites: Array<{ id: string; name: string }>;
  };
  for (const category of initialDashboard.categories.filter(
    (item) => item.name === folderName,
  )) {
    await request.delete(`/api/categories/${category.id}`);
  }

  await page.goto("/");
  await page
    .getByRole("button", { name: "Favorieten en mappen beheren" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Favorieten", exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Nieuwe map" }).click();
  await page.getByLabel("Naam van nieuwe favorietenmap").fill(folderName);
  await page.getByRole("button", { name: "Map opslaan" }).click();

  const refreshedDashboard = (await (
    await request.get("/api/dashboard")
  ).json()) as {
    categories: Array<{ id: string; name: string }>;
    favorites: Array<{ id: string; name: string }>;
  };
  const folder = refreshedDashboard.categories.find(
    (item) => item.name === folderName,
  );
  const google = refreshedDashboard.favorites.find(
    (item) => item.name === "Google",
  );
  expect(folder).toBeTruthy();
  expect(google).toBeTruthy();

  const googleCard = page.getByRole("article").filter({ hasText: "Google" });
  await googleCard.locator("summary").click();
  await googleCard.getByLabel("Map (categorie)").selectOption(folder!.id);

  await page
    .locator(".settings-topbar nav")
    .getByRole("button", { name: "Dashboard" })
    .click();
  const railFolder = page
    .locator(".rail-folder-toggle")
    .filter({ hasText: folderName });
  await expect(railFolder).toBeVisible();
  await expect(railFolder).toContainText("1");

  await request.patch(`/api/favorites/${google!.id}`, {
    data: { categoryId: null },
  });
  await request.delete(`/api/categories/${folder!.id}`);
});
