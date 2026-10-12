import { expect, test } from "@playwright/test";
import { freezeTransitions, wcagViolations } from "./support";

// États importants de /exercices (kit a11y : « un état interactif important mérite son test ») :
// chaque onglet de la page et l'éditeur d'exercice, dans ses trois onglets.
const A11Y = { tag: "@a11y" };

for (const section of ["", "?section=defauts", "?section=materiel"]) {
  test(`onglet de la page ${section || "exercices"} : axe WCAG 2.2 AA`, A11Y, async ({ page }) => {
    await page.goto(`/exercices${section}`);
    await expect(page.getByRole("tab", { selected: true })).toBeVisible();
    await freezeTransitions(page);
    expect(await wcagViolations(page)).toEqual([]);
  });
}

test(
  "l'éditeur : axe dans chaque onglet, sans défilement horizontal à 320 px",
  A11Y,
  async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/exercices?nouvel-exercice=1");
    await freezeTransitions(page);
    await expect(page.getByRole("heading", { level: 2, name: "Nouvel exercice" })).toBeVisible();
    for (const name of ["Fiche", "Réglages", "Variantes"]) {
      await page.getByRole("tab", { name }).click();
      expect(await wcagViolations(page), name).toEqual([]);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, name).toBeLessThanOrEqual(0);
    }
  },
);

test("« Enregistrer » reste visible sans défiler, et le focus n'est jamais masqué par la barre", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/exercices?nouvel-exercice=1");
  await page.getByRole("tab", { name: "Réglages" }).click();
  const save = page.getByRole("button", { name: "Enregistrer" });
  await expect(save).toBeInViewport({ ratio: 1 });
  // En tabulant jusqu'au dernier champ de l'onglet, la barre collée ne le recouvre pas (WCAG 2.4.11).
  const last = page.getByRole("button", { name: "Reprendre les réglages par défaut" });
  await last.focus();
  const [field, bar] = await Promise.all([last.boundingBox(), save.boundingBox()]);
  expect(field!.y + field!.height).toBeLessThanOrEqual(bar!.y);
});

test("Retour ferme l'éditeur sans quitter la page, et l'onglet est dans l'URL", async ({
  page,
}) => {
  await page.goto("/exercices");
  await page.getByRole("button", { name: "Ajouter un exercice" }).click();
  await expect(page).toHaveURL(/nouvel-exercice/);
  await page.getByLabel(/^Nom/).fill("Pompes");
  await page.goBack();
  await expect(page.getByRole("heading", { level: 2, name: "Mes exercices" })).toBeVisible();
  await page.getByRole("tab", { name: "Matériel" }).click();
  await expect(page).toHaveURL(/section=materiel/);
  // La saisie est reprise à la réouverture.
  await page.getByRole("tab", { name: "Exercices" }).click();
  await page.getByRole("button", { name: "Ajouter un exercice" }).click();
  await expect(page.getByLabel(/^Nom/)).toHaveValue("Pompes");
});
