import { expect, test, type Page } from "@playwright/test";
import { ROUTES } from "./routes";

// WCAG 3.2.3 (navigation cohérente) et 3.2.4 (identification cohérente) : le menu est sur toutes
// les pages, au même endroit, avec les mêmes libellés que les titres de page.
const PAGES = [...ROUTES, "/__claude-kit-nav-not-found"];
const menuButton = (page: Page) => page.getByRole("button", { name: "Menu de l'application" });

for (const width of [320, 1280]) {
  test(`le bouton de menu est sur chaque page, au même endroit (${width} px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const boxes: { route: string; right: number; top: number; width: number; height: number }[] =
      [];
    for (const route of PAGES) {
      await page.goto(route);
      await expect(menuButton(page), route).toBeVisible();
      // Le bouton peut être remplacé à l'hydratation : on relit sa boîte jusqu'à ce qu'elle existe.
      await expect.poll(() => menuButton(page).boundingBox(), { message: route }).not.toBeNull();
      const box = (await menuButton(page).boundingBox())!;
      boxes.push({
        route,
        right: Math.round(box.x + box.width),
        top: Math.round(box.y),
        width: Math.round(box.width),
        height: Math.round(box.height),
      });
    }
    const [first, ...others] = boxes;
    for (const other of others) {
      expect(other, `${other.route} comme ${first!.route}`).toEqual({
        ...first,
        route: other.route,
      });
    }
    // Cible tactile d'au moins 44 px (WCAG 2.5.8, objectif du kit).
    expect(first!.width).toBeGreaterThanOrEqual(44);
    expect(first!.height).toBeGreaterThanOrEqual(44);
  });
}

test("le menu s'atteint au clavier dans l'en-tête, avant le contenu, sur chaque page", async ({
  page,
}) => {
  for (const route of PAGES) {
    await page.goto(route);
    // Hydratation terminée : le focus ne bouge plus quand React reprend la main sur le HTML.
    await page.waitForLoadState("networkidle");
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: "Aller au contenu principal" }),
      route,
    ).toBeFocused();
    // Le crayon de renommage de la séance précède le menu dans la même ligne : au plus 2 arrêts.
    let reached = false;
    for (let stop = 0; stop < 2 && !reached; stop++) {
      await page.keyboard.press("Tab");
      reached = await menuButton(page).evaluate((el) => el === document.activeElement);
    }
    expect(reached, route).toBe(true);
    expect(await page.evaluate(() => !!document.activeElement?.closest("header")), route).toBe(
      true,
    );
  }
});

test("on passe d'une page à l'autre en deux appuis, avec le même nom dans le menu et le titre", async ({
  page,
}) => {
  await page.goto("/exercices");
  for (const name of ["Historique", "Modèles", "Compte", "Exercices", "Séance du jour"]) {
    await menuButton(page).click();
    const link = page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", {
      name,
      exact: true,
    });
    await link.click();
    await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
    // La page courante est annoncée dans le menu rouvert.
    await menuButton(page).click();
    await expect(
      page
        .getByRole("navigation", { name: "Navigation principale" })
        .getByRole("link", { name, exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await page.keyboard.press("Escape");
    await expect(menuButton(page)).toBeFocused();
  }
});

test("« Sauvegarde » du menu mène au titre de la section, focalisé, depuis une autre page puis depuis le Compte", async ({
  page,
}) => {
  const title = page.getByRole("heading", { level: 2, name: "Sauvegarde" });
  await page.goto("/historique");
  await menuButton(page).click();
  await page.getByRole("link", { name: "Sauvegarde" }).click();
  await expect(page).toHaveURL(/\/compte#sauvegarde-titre/);
  await expect(title).toBeFocused();
  await expect(title).toBeInViewport();

  // Déjà sur la page : le focus reprend le titre, et non le corps du document.
  await page.evaluate(() => window.scrollTo(0, 0));
  await menuButton(page).click();
  await page.getByRole("link", { name: "Sauvegarde" }).click();
  await expect(title).toBeFocused();
});
