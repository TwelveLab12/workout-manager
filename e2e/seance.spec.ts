import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import {
  addExercise,
  addRest,
  expectFocusRing,
  freezeTransitions,
  openToday,
  waitForAllWorkoutsEnded,
  waitForExerciseOrderStored,
  waitForValidatedSetStored,
  wcagViolations,
} from "./support";

/** Les séances de l'historique : la première liste de la page (l'import peut en afficher une autre). */
const historyEntries = (page: Page) =>
  page.getByRole("main").getByRole("list").first().getByRole("listitem");

// Parcours utilisateur critiques de l'écran de séance, sur le build de production. La logique
// fine (domaine, règles, hooks) est testée en Vitest ; ici on vérifie ce qu'un navigateur réel
// apporte : le geste de glissement, les minuteries, les téléchargements et le stockage du navigateur.
// Chaque test démarre d'un navigateur neuf, donc d'une base IndexedDB vide.

/** « Réorganiser » vit dans le menu de l'application (actions de la page). */
async function enterReorder(page: Page) {
  await page.getByRole("button", { name: "Menu de l'application" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Réorganiser" }).click();
  await expect(page.getByRole("button", { name: "Terminer la réorganisation" })).toBeFocused();
}

test("crée une séance complète et la retrouve après rechargement", async ({ page }) => {
  await openToday(page);
  await addExercise(page, "Développé couché", "Haltère");

  // Saisie au clavier : la valeur est sélectionnée au focus, la frappe la remplace.
  await page.getByRole("textbox", { name: "Reps, série 1 de Développé couché" }).click();
  // Seuls les chiffres se tapent : la lettre est refusée par le champ.
  await page.keyboard.type("9a");
  await page.getByRole("textbox", { name: "Poids kg, série 1 de Développé couché" }).click();
  // Refusée avant d'entrer, la lettre laisse la valeur sélectionnée : « 22,5 » la remplace.
  await page.keyboard.type("a22,5");
  await expect(
    page.getByRole("textbox", { name: "Reps, série 1 de Développé couché" }),
  ).toHaveValue("9");
  await expect(
    page.getByRole("textbox", { name: "Poids kg, série 1 de Développé couché" }),
  ).toHaveValue("22,5");

  await page.getByRole("button", { name: "Valider la série 1 de Développé couché" }).click();
  await page.getByRole("button", { name: "Dupliquer la série 1 de Développé couché" }).click();
  await expect(
    page.getByRole("button", { name: "Valider la série 2 de Développé couché" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Valider la série 2 de Développé couché" }).click();

  await addExercise(page, "Tirage horizontal");
  await addRest(page, "1:30");

  await expect(page.getByRole("banner")).toContainText("2 séries validées");
  await waitForValidatedSetStored(page);
  await page.reload();

  await expect(page.getByRole("heading", { level: 2, name: "Développé couché" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Tirage horizontal" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Modifier la durée de la pause, 1:30/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Valider la série 2 de Développé couché" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("textbox", { name: "Poids kg, série 2 de Développé couché" }),
  ).toHaveValue("22,5");
  await expect(page.getByRole("banner")).toContainText("2 séries validées");
});

test("une pause ne se place qu'entre deux exercices", async ({ page }) => {
  await openToday(page);
  await addExercise(page, "Squat");

  // Un seul exercice : aucun enchaînement, la feuille l'explique.
  await page.getByRole("button", { name: "+ Repos" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/Ajoute d'abord un deuxième exercice/)).toBeVisible();
  await expect(dialog.getByRole("radio")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Fermer" }).click();

  await addExercise(page, "Tirage");
  await addRest(page, "2:00");
  await expect(
    page.getByRole("button", { name: /Modifier la durée de la pause, 2:00/ }),
  ).toBeVisible();

  // L'enchaînement est occupé : plus d'emplacement libre.
  await page.getByRole("button", { name: "+ Repos" }).click();
  await expect(dialog.getByText(/Chaque enchaînement d'exercices a déjà sa pause/)).toBeVisible();
  await dialog.getByRole("button", { name: "Fermer" }).click();

  // Supprimer un exercice retire sa pause voisine ; « Annuler » rend les deux.
  await page.getByRole("button", { name: "Modifier l'exercice Squat" }).click();
  await dialog.getByRole("button", { name: "Supprimer l'exercice" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Squat" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Modifier la durée de la pause/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Squat" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Modifier la durée de la pause, 2:00/ }),
  ).toBeVisible();
});

test("supprime une série en la faisant glisser, puis l'annule au clavier", async ({ page }) => {
  await openToday(page);
  await addExercise(page, "Squat");
  await page.getByRole("button", { name: "Dupliquer la série 1 de Squat" }).click();
  await expect(page.getByRole("button", { name: "Valider la série 2 de Squat" })).toBeVisible();

  // Glissement réel à la souris depuis le numéro de la série (à gauche du champ des répétitions :
  // à la souris, glisser dans un champ sélectionne son texte), vers la gauche.
  const reps = page.getByRole("textbox", { name: "Reps, série 2 de Squat" });
  const box = await reps.boundingBox();
  if (!box) throw new Error("champ introuvable");
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x - 20, y);
  await page.mouse.down();
  await page.mouse.move(box.x - 40, y, { steps: 5 });
  await page.mouse.move(box.x - 140, y, { steps: 5 });
  await page.mouse.up();

  // Le bouton du glissement est un raccourci masqué aux technologies d'assistance (aria-hidden).
  const remove = reps
    .locator("xpath=ancestor::div[contains(@class,'touch-pan-y')]")
    .locator("button[aria-hidden='true']");
  await expect(remove).toBeVisible();
  await remove.click();
  await expect(page.getByRole("button", { name: "Valider la série 2 de Squat" })).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Série supprimée" })).toBeVisible();

  // Le focus est passé à la série voisine, et Ctrl+Z annule sans atteindre le bouton.
  await expect(page.getByRole("button", { name: "Modifier la série 1 de Squat" })).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(page.getByRole("button", { name: "Valider la série 2 de Squat" })).toBeVisible();
});

test("le chrono de pause décompte, s'arrête, et la fin est annoncée", async ({ page }) => {
  await page.clock.install();
  await openToday(page);
  await addExercise(page, "Squat");
  await addExercise(page, "Tirage");
  await addRest(page, "0:30");

  await page.getByRole("button", { name: "Lancer la pause" }).click();
  await expect(page.getByRole("button", { name: "Stop la pause" })).toBeVisible();
  await page.clock.fastForward(10_000);
  await expect(page.getByRole("timer", { name: "Temps de repos restant" })).toHaveText("0:20");

  await page.getByRole("button", { name: "Stop la pause" }).click();
  await expect(
    page.getByRole("button", { name: /Modifier la durée de la pause, 0:30/ }),
  ).toBeVisible();

  // Aller au bout : le chrono s'arrête seul et la région d'état annonce la fin.
  await page.getByRole("button", { name: "Lancer la pause" }).click();
  await page.clock.fastForward(31_000);
  await expect(page.getByRole("status").filter({ hasText: "Repos terminé" })).toBeAttached();
  await expect(page.getByRole("button", { name: "Lancer la pause" })).toBeVisible();
});

test("termine la séance, la retrouve dans l'historique et la reprend", async ({ page }) => {
  await openToday(page);
  await addExercise(page, "Squat");
  await page.getByRole("button", { name: "Valider la série 1 de Squat" }).click();
  await waitForValidatedSetStored(page);

  await page.getByRole("button", { name: "Terminer" }).click();
  await expect(page.getByText("Séance terminée", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Voir l'historique" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Historique" })).toBeVisible();
  const entry = page.getByRole("listitem").first();
  await expect(entry).toContainText("1 exercice · 1 série");
  await expect(entry).toContainText("Terminée");

  await entry.getByText("Terminée").click();
  await entry.getByRole("link", { name: /Ouvrir la séance/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Séance passée" })).toBeVisible();
  await page.getByRole("button", { name: "Reprendre" }).click();
  await expect(page.getByRole("button", { name: "Terminer" })).toBeVisible();

  // Une séance ouverte depuis l'historique se termine de nouveau, et renvoie vers l'historique.
  await page.getByRole("button", { name: "Terminer" }).click();
  await expect(
    page.getByRole("region", { name: "Séance terminée" }).getByRole("link", { name: "Historique" }),
  ).toBeVisible();
  // Le retour à la liste est aussi dans l'en-tête, sous le titre (WCAG 3.2.3).
  await expect(page.getByRole("banner").getByRole("link", { name: "Historique" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Nouvelle séance" })).toHaveCount(0);
  await waitForAllWorkoutsEnded(page);

  // Ouvrir l'écran du jour après la fin d'une séance donne une séance neuve, pas la terminée.
  await page.goto("/");
  await expect(page.getByText("Aucun exercice", { exact: true })).toBeVisible();
  await expect(page.getByText("Séance terminée", { exact: true })).toHaveCount(0);

  // Sur la séance du jour, « Nouvelle séance » repart d'une page vide ; la précédente reste.
  await addExercise(page, "Tractions");
  await page.getByRole("button", { name: "Terminer" }).click();
  await page.getByRole("button", { name: "Nouvelle séance" }).click();
  await expect(page.getByText("Aucun exercice", { exact: true })).toBeVisible();
  await page.goto("/historique");
  await expect(historyEntries(page)).toHaveCount(2);
});

test("réordonne les exercices au clavier et au glissement, l'ordre survit au rechargement", async ({
  page,
}) => {
  await openToday(page);
  await addExercise(page, "Squat");
  await addExercise(page, "Tirage horizontal");
  await addExercise(page, "Curl");
  const titles = () => page.getByRole("main").getByRole("heading", { level: 2 });
  await expect(titles()).toHaveText(["Squat", "Tirage horizontal", "Curl"]);

  // Aucune poignée en usage normal : on ne déplace rien par erreur. Le mode Réorganiser les montre.
  await expect(page.getByRole("button", { name: /^Déplacer/ })).toHaveCount(0);
  await enterReorder(page);

  // Clavier : Espace saisit, flèche bas déplace, Espace dépose.
  await page.getByRole("button", { name: "Déplacer l'exercice Squat" }).focus();
  await page.keyboard.press("Space");
  const live = page.getByRole("status").filter({ hasText: /position \d sur 3/ });
  await expect(live).toContainText("Squat, position 1 sur 3");
  // dnd-kit attache son écouteur de touches un instant après la saisie : on n'appuie que tant que la
  // position n'a pas changé (sans risque de doubler le déplacement).
  await expect(async () => {
    if (/position 1 sur 3/.test((await live.textContent()) ?? "")) {
      await page.keyboard.press("ArrowDown");
    }
    await expect(live).toContainText("Squat, position 2 sur 3", { timeout: 500 });
  }).toPass();
  await page.keyboard.press("Space");
  await expect(titles()).toHaveText(["Tirage horizontal", "Squat", "Curl"]);
  await expect(page.getByRole("button", { name: "Déplacer l'exercice Squat" })).toBeFocused();

  // Glissement à la souris, depuis la poignée.
  const curl = await page.getByRole("button", { name: "Déplacer l'exercice Curl" }).boundingBox();
  const first = await titles().first().boundingBox();
  if (!curl || !first) throw new Error("positions introuvables");
  await page.mouse.move(curl.x + curl.width / 2, curl.y + curl.height / 2);
  await page.mouse.down();
  await page.mouse.move(curl.x + curl.width / 2, first.y, { steps: 12 });
  await page.mouse.up();
  await expect(titles()).toHaveText(["Curl", "Tirage horizontal", "Squat"]);

  await waitForExerciseOrderStored(page, ["Curl", "Tirage horizontal", "Squat"]);
  await page.reload();
  await expect(titles()).toHaveText(["Curl", "Tirage horizontal", "Squat"]);

  // Alternative sans glissement (WCAG 2.5.7) : Monter / Descendre sur la carte, le focus reste dessus.
  await enterReorder(page);
  await page.getByRole("button", { name: "Monter l'exercice Squat" }).click();
  await expect(titles()).toHaveText(["Curl", "Squat", "Tirage horizontal"]);
  const up = page.getByRole("button", { name: "Monter l'exercice Squat" });
  await expect(up).toBeFocused();
  // En tête de liste, le bouton se désactive sans perdre le focus ni son anneau.
  await up.press("Enter");
  await expect(titles()).toHaveText(["Squat", "Curl", "Tirage horizontal"]);
  await expect(up).toHaveAttribute("aria-disabled", "true");
  await expectFocusRing(up);
  await page.getByRole("button", { name: "Terminer la réorganisation" }).click();
  await expect(page.getByRole("button", { name: "Menu de l'application" })).toBeFocused();
});

test("les actions d'une série tiennent dans la carte à 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openToday(page);
  await addExercise(page, "Squat");
  await page.getByRole("button", { name: "Dupliquer la série 1 de Squat" }).click();
  const group = page.getByRole("group", { name: "Actions de la série 1 de Squat" });
  const bounds = await group.boundingBox();
  const buttons = await group.getByRole("button").all();
  expect(buttons).toHaveLength(4);
  if (!bounds) throw new Error("groupe introuvable");
  for (const button of buttons) {
    const box = await button.boundingBox();
    expect(box && box.x >= bounds.x - 1 && box.x + box.width <= bounds.x + bounds.width + 1).toBe(
      true,
    );
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test("la barre du bas garde « + Exercice », « + Repos » et le mode série par série lisibles à 320 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openToday(page);
  // Sans série, le bouton du mode série par série n'est pas proposé.
  await expect(page.getByRole("button", { name: "Mode série par série" })).toHaveCount(0);
  await addExercise(page, "Squat");
  const bar = page.getByRole("region", { name: "Actions de la séance" });
  const buttons = bar.getByRole("button");
  await expect(buttons).toHaveCount(3);
  const barBox = (await bar.boundingBox())!;
  for (const button of await buttons.all()) {
    const box = (await button.boundingBox())!;
    expect(box.width, await button.innerText()).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(barBox.x + barBox.width);
    // Le texte tient dans son bouton (pas de coupure).
    expect(await button.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
  // La barre n'a pas grandi : même hauteur qu'avec deux boutons (moins de 6,5 rem).
  expect(barBox.height).toBeLessThan(104);
  await bar.getByRole("button", { name: "Mode série par série" }).click();
  // Sortie par la même famille d'icônes, nom constant ; le focus revient à la première série non
  // validée (comportement du mode, voir fullscreen-session).
  await page.getByRole("button", { name: "Quitter le mode série par série" }).click();
  await expect(
    page.locator("#contenu").getByRole("button", { name: "Valider la série 1 de Squat" }),
  ).toBeFocused();
});

test("à 320 px, le pied de la feuille d'exercice ne masque pas le dernier champ au clavier", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openToday(page);
  await addExercise(page, "Squat", "Barre");
  await page.getByRole("button", { name: "Modifier l'exercice Squat" }).click();
  await page.getByText("Plus d'options").click();
  const del = page.getByRole("button", { name: "Supprimer l'exercice" });
  await del.focus();
  const [field, footer] = await Promise.all([
    del.boundingBox(),
    page.getByRole("button", { name: "Enregistrer", exact: true }).boundingBox(),
  ]);
  expect(footer).not.toBeNull();
  // Le bouton focalisé est amené au-dessus du pied collé (WCAG 2.4.11).
  await expect(del).toBeInViewport({ ratio: 1 });
  expect(field!.y + field!.height).toBeLessThanOrEqual(footer!.y + 1);
});

test("à 320 px, la ligne de série tient sur une ligne : champs de 44 px de haut, Valider de 44 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openToday(page);
  await addExercise(page, "Squat");
  await page.getByRole("textbox", { name: "Poids kg, série 1 de Squat" }).click();
  await page.keyboard.type("102,5");
  const boxes = [];
  for (const [role, name] of [
    ["textbox", "Reps, série 1 de Squat"],
    ["textbox", "Poids kg, série 1 de Squat"],
    ["button", "Valider la série 1 de Squat"],
  ] as const) {
    const box = await page.getByRole(role, { name }).boundingBox();
    if (!box) throw new Error(`${name} introuvable`);
    expect(box.height, name).toBeGreaterThanOrEqual(44);
    if (role === "button") expect(box.width, name).toBeGreaterThanOrEqual(44);
    boxes.push(box);
  }
  // Les trois sur la même ligne, de gauche à droite.
  const [reps, weight, validate] = boxes;
  expect(Math.abs(reps!.y - weight!.y)).toBeLessThan(2);
  expect(weight!.x).toBeGreaterThan(reps!.x + reps!.width - 1);
  expect(validate!.x).toBeGreaterThan(weight!.x + weight!.width - 1);
  // « 102,5 » tient dans son champ, sans être coupé.
  expect(
    await page
      .getByRole("textbox", { name: "Poids kg, série 1 de Squat" })
      .evaluate((input: HTMLInputElement) => input.scrollWidth <= input.clientWidth),
  ).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test("le mode Réorganiser ne déborde pas à 320 px, séries dépliées", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openToday(page);
  await addExercise(page, "Squat avec un nom assez long pour passer à la ligne");
  await page
    .getByRole("button", {
      name: "Dupliquer la série 1 de Squat avec un nom assez long pour passer à la ligne",
    })
    .click();
  await addExercise(page, "Curl");
  await enterReorder(page);
  await page.getByRole("button", { name: /^Séries de Squat/ }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  for (const button of await page
    .getByRole("button", { name: /^(Déplacer|Monter|Descendre)/ })
    .all()) {
    if (!(await button.isVisible())) continue;
    const box = await button.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
});

test("enregistre une séance comme routine, la démarre depuis la liste et modifie la routine", async ({
  page,
}) => {
  await openToday(page);
  await addExercise(page, "Squat");
  await page.getByRole("button", { name: "Valider la série 1 de Squat" }).click();
  await waitForValidatedSetStored(page);

  await page.getByRole("button", { name: "Menu de l'application" }).click();
  await page.getByRole("button", { name: /Enregistrer comme routine/ }).click();
  await page.getByLabel(/Nom de la routine/).fill("Jambes A");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "est enregistrée" })).toBeVisible();
  await expectFocusRing(page.getByRole("status").filter({ hasText: "est enregistrée" }));
  await page.getByRole("link", { name: "Voir les routines" }).click();

  await expect(page).toHaveURL(/\/routines$/);
  await expect(page.getByRole("heading", { level: 1, name: "Routines" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Jambes A" })).toBeVisible();
  // La carte montre ses exercices et leurs séries, sans ouvrir la routine.
  await expect(
    page.getByRole("listitem").filter({ hasText: /^Squat, \d+ séries?$/ }),
  ).toBeVisible();

  // La routine s'ouvre dans l'écran de séance, sans validation ; on l'y fait évoluer.
  await page.getByRole("link", { name: "Modifier Jambes A" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Jambes A" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Valider la série/ })).toHaveCount(0);
  await page.getByRole("textbox", { name: "Poids kg, série 1 de Squat" }).click();
  await page.keyboard.type("22,5");
  await page.getByRole("banner").getByRole("link", { name: "Retour à Routines" }).click();

  // Démarrer : une séance du jour neuve, séries à valider, avec la charge de la routine.
  await page.getByRole("button", { name: "Démarrer une séance depuis Jambes A" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Squat" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Valider la série 1 de Squat" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.getByRole("textbox", { name: "Poids kg, série 1 de Squat" })).toHaveValue(
    "22,5",
  );
  // La routine n'apparaît pas dans l'historique.
  await page.goto("/historique");
  await expect(historyEntries(page)).toHaveCount(2);
});

test("crée une routine depuis la page Routines, enregistrée à son premier changement", async ({
  page,
}) => {
  const back = () => page.getByRole("banner").getByRole("link", { name: "Retour à Routines" });
  await page.goto("/routines");
  await expect(page.getByText(/Aucune routine pour le moment/)).toBeVisible();

  // Ouverte puis quittée sans rien changer : rien n'est enregistré.
  await page.getByRole("button", { name: "Nouvelle routine" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Routine 1" })).toBeVisible();
  await back().click();
  await expect(page.getByText(/Aucune routine pour le moment/)).toBeVisible();

  await page.getByRole("button", { name: "Nouvelle routine" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Routine 1" })).toBeVisible();
  await expect(page).toHaveTitle("Routine 1 | Workout Manager");
  await expect(page.getByRole("button", { name: /^Valider la série/ })).toHaveCount(0);
  await addExercise(page, "Squat");
  await back().click();
  await expect(page.getByRole("heading", { level: 2, name: "Routine 1" })).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: /^Squat, \d+ séries?$/ }),
  ).toBeVisible();

  // Une fois enregistrée, l'adresse du brouillon rouvre la routine.
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Routine 1" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Squat" })).toBeVisible();

  // La suivante prend le numéro d'après.
  await back().click();
  await page.getByRole("button", { name: "Nouvelle routine" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Routine 2" })).toBeVisible();
});

test("met à jour la routine d'origine depuis une séance ajustée (ADR 0047)", async ({ page }) => {
  await page.goto("/routines");
  await page.getByRole("button", { name: "Nouvelle routine" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Routine 1" })).toBeVisible();
  await addExercise(page, "Squat");
  await page.getByRole("banner").getByRole("link", { name: "Retour à Routines" }).click();

  // La séance du jour, démarrée de la routine, monte la charge.
  await page.getByRole("button", { name: "Démarrer une séance depuis Routine 1" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Squat" })).toBeVisible();
  await page.getByRole("textbox", { name: "Poids kg, série 1 de Squat" }).click();
  await page.keyboard.type("62,5");

  await freezeTransitions(page);
  await page.getByRole("button", { name: "Menu de l'application" }).click();
  await page.getByRole("button", { name: "Mettre à jour la routine" }).click();
  // Le titre de la feuille change avec le résultat : le dialogue est repéré sans son nom ensuite.
  await expect(page.getByRole("dialog", { name: "Mettre à jour la routine" })).toBeVisible();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("de « Routine 1 » seront remplacés par ceux de cette séance");
  await expect(dialog.getByRole("button", { name: "Annuler" })).toBeFocused();
  expect(await wcagViolations(page)).toEqual([]);
  await dialog.getByRole("button", { name: "Mettre à jour", exact: true }).press("Enter");
  await expect(page.getByRole("dialog", { name: "Routine mise à jour" })).toBeVisible();
  await expect(dialog.getByRole("status")).toHaveText("La routine « Routine 1 » est mise à jour.");
  await expectFocusRing(dialog.getByRole("status"));
  await dialog.getByRole("link", { name: "Voir les routines" }).click();

  // La routine porte la nouvelle charge, et reste seule dans la liste.
  await expect(page).toHaveURL(/\/routines$/);
  await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText(["Routine 1"]);
  await page.getByRole("link", { name: "Modifier Routine 1" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Routine 1" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Poids kg, série 1 de Squat" })).toHaveValue(
    "62,5",
  );
});

test("parcourt la séance série par série en plein écran, à 320 px, au glissement et aux boutons", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openToday(page);
  await addExercise(page, "Squat");
  await addExercise(page, "Tirage horizontal");
  await addRest(page, "1:30");
  await page.getByRole("button", { name: "Mode série par série" }).press("Enter");

  // Le dialogue est nommé par son titre « Série n / total ».
  await expect(page.getByRole("dialog", { name: "Série 1 / 2" })).toBeVisible();
  const dialog = page.getByRole("dialog");
  await expectFocusRing(dialog.getByRole("heading", { name: "Série 1 / 2" }));
  expect(await wcagViolations(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  // Les 4 icônes de navigation tiennent sur une ligne à 320 px, cibles d'au moins 44 px.
  const navigation = ["Premier exercice", "Série précédente", "Série suivante", "Dernier exercice"];
  const navBoxes = await Promise.all(
    navigation.map((name) => dialog.getByRole("button", { name }).boundingBox()),
  );
  for (const box of navBoxes) {
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  expect(new Set(navBoxes.map((box) => Math.round(box?.y ?? 0))).size).toBe(1);

  // Glissement à gauche = série suivante ; à droite = précédente.
  const card = dialog.getByRole("group", { name: "Série en cours" });
  const box = await card.boundingBox();
  if (!box) throw new Error("carte introuvable");
  const y = box.y + 20;
  await page.mouse.move(box.x + box.width - 20, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 20, y, { steps: 8 });
  await page.mouse.up();
  await expect(dialog.getByRole("heading", { name: "Série 2 / 2" })).toBeVisible();
  await expect(dialog.getByRole("heading", { level: 3, name: "Tirage horizontal" })).toBeVisible();

  const previous = dialog.getByRole("button", { name: "Série précédente" });
  await previous.press("Enter");
  await expect(dialog.getByRole("heading", { name: "Série 1 / 2" })).toBeVisible();
  // Sur la première série, le bouton se désactive sans perdre le focus ni son anneau.
  await expect(previous).toHaveAttribute("aria-disabled", "true");
  await expectFocusRing(previous);
  // Valider la dernière série de Squat lance le repos qui le suit, visible sans quitter le mode.
  await dialog.getByRole("button", { name: "Valider la série 1 de Squat" }).click();
  const rest = dialog.getByRole("group", { name: "Repos avant l'exercice suivant" });
  await expect(rest).toContainText("En cours");
  await expect(dialog.getByRole("region", { name: "Chrono de repos" })).toBeVisible();
  // On l'arrête depuis le bandeau : le focus revient au chrono de ce repos.
  await dialog.getByRole("button", { name: /^Arrêter/ }).click();
  await expect(
    rest.getByRole("button", { name: "Chrono du repos avant l'exercice suivant" }),
  ).toBeFocused();
  await dialog.getByRole("button", { name: "Dernier exercice" }).click();
  await expect(dialog.getByRole("heading", { level: 3, name: "Tirage horizontal" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  // En quittant, on est amené à la première série non validée (ici celle de Tirage horizontal).
  await expect(
    page.getByRole("button", { name: "Valider la série 1 de Tirage horizontal" }),
  ).toBeFocused();
  await expect(page.getByRole("banner")).toContainText("1 série validée");

  // À la réouverture, le mode démarre sur cette même série non validée.
  await page.getByRole("button", { name: "Mode série par série" }).click();
  await expect(page.getByRole("dialog", { name: "Série 2 / 2" })).toBeVisible();
});

test("la synthèse d'une séance se lit dans l'historique, à 320 px, sans ouvrir la séance", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openToday(page);
  await addExercise(page, "Curl", "Haltère");
  await page.getByRole("button", { name: "Modifier l'exercice Curl" }).click();
  await page.getByText("Plus d'options").click();
  await page.getByRole("checkbox", { name: /Deux haltères/ }).check();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await page.getByRole("button", { name: "Valider la série 1 de Curl" }).click();
  await waitForValidatedSetStored(page);
  await page.getByRole("button", { name: "Terminer" }).click();
  await expect(page.getByText("Séance terminée", { exact: true })).toBeVisible();
  await waitForAllWorkoutsEnded(page);
  await page.goto("/historique");

  const entry = historyEntries(page).first();
  // Le volume figure déjà dans le résumé replié : 8 reps × (20 kg × 2) = 320 kg.
  await expect(entry).toContainText("1 exercice · 1 série · 320 kg");
  await entry.getByText("Terminée").click();

  const table = entry.getByRole("table", { name: /Séries de Curl/ });
  await expect(table).toBeVisible();
  await expect(table.getByRole("row").nth(1)).toContainText("20 kg × 2 = 40 kg");
  await expect(table.getByRole("row").nth(1)).toContainText("8 × 40 kg = 320 kg");
  await expect(entry.getByRole("definition").first()).toContainText("320 kg");
  expect(await wcagViolations(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test("en quittant le plein écran, la page défile jusqu'à la première série non validée", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 });
  // Une longue séance en cours (6 exercices de 4 séries) dont seul le dernier exercice reste à faire :
  // la série visée est loin sous la ligne de flottaison.
  const now = new Date();
  const iso = now.toISOString();
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const names = ["Tractions", "Tirage", "Pull over", "Curl", "Oiseau", "Dips"];
  const items = names.map((name, i) => ({
    type: "exercise",
    id: crypto.randomUUID(),
    exercise: { name },
    sets: Array.from({ length: 4 }, () => ({
      id: crypto.randomUUID(),
      reps: 8,
      weight: 20,
      unit: "kg",
      multiplier: 1,
      done: i < names.length - 1,
    })),
    createdAt: iso,
    updatedAt: iso,
    deletedAt: null,
  }));
  const backup = {
    app: "workout-manager",
    schemaVersion: 1,
    exportedAt: iso,
    workouts: [
      {
        id: crypto.randomUUID(),
        date,
        createdAt: iso,
        updatedAt: iso,
        deletedAt: null,
        endedAt: null,
        items,
      },
    ],
  };
  await page.goto("/reglages#sauvegarde-titre");
  await page.locator('input[type="file"]').setInputFiles({
    name: "longue-seance.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await expect(page.getByRole("status").filter({ hasText: "1 ajoutée" })).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "Dips" })).toBeAttached();

  await page.getByRole("button", { name: "Mode série par série" }).click();
  const dialog = page.getByRole("dialog", { name: "Série 21 / 24" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  // Focus ET défilement : la série visée est à l'écran, pas seulement focalisée hors champ.
  const target = page.getByRole("button", { name: "Valider la série 1 de Dips" });
  await expect(target).toBeFocused();
  await expect(target).toBeInViewport({ ratio: 1 });
});

test("exporte les séances puis les importe dans un autre navigateur", async ({
  page,
  browser,
}, testInfo) => {
  await openToday(page);
  await addExercise(page, "Squat", "Barre");
  await page.getByRole("button", { name: "Valider la série 1 de Squat" }).click();
  await waitForValidatedSetStored(page);
  // La sauvegarde est dans la page Réglages, plus dans l'historique.
  await page.goto("/reglages#sauvegarde-titre");

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exporter mes séances" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^workout-manager-\d{4}-\d{2}-\d{2}\.json$/);
  const file = testInfo.outputPath("sauvegarde.json");
  await download.saveAs(file);
  const backup = JSON.parse(await readFile(file, "utf8"));
  expect(backup).toMatchObject({ app: "workout-manager", schemaVersion: 1 });
  expect(backup.workouts).toHaveLength(1);

  // Un second navigateur, donc une base vide, restaure la sauvegarde.
  const other = await (await browser.newContext()).newPage();
  await other.goto("/historique");
  await expect(other.getByText(/Aucune séance enregistrée/)).toBeVisible();
  await other.goto("/reglages#sauvegarde-titre");
  await other.locator('input[type="file"]').setInputFiles(file);
  await expect(other.getByRole("status").filter({ hasText: "1 ajoutée" })).toBeVisible();
  await other.goto("/historique");
  await expect(other.getByRole("heading", { level: 2 })).toHaveCount(1);
  await expect(historyEntries(other)).toHaveCount(1);
  await historyEntries(other).first().getByText("En cours").click();
  await historyEntries(other)
    .first()
    .getByRole("link", { name: /Ouvrir la séance/ })
    .click();
  await expect(other.getByRole("heading", { level: 2, name: "Squat" })).toBeVisible();
  await expect(other.getByRole("button", { name: "Valider la série 1 de Squat" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // Rejouer le même fichier ne change rien ; un fichier invalide est refusé sans rien écrire.
  await other.goto("/reglages#sauvegarde-titre");
  await other.locator('input[type="file"]').setInputFiles(file);
  await expect(other.getByRole("status").filter({ hasText: "0 ajoutée" })).toBeVisible();
  await other.locator('input[type="file"]').setInputFiles({
    name: "faux.json",
    mimeType: "application/json",
    buffer: Buffer.from("pas du json"),
  });
  await expect(other.getByRole("alert").filter({ hasText: "Import refusé" })).toBeVisible();
  await other.goto("/historique");
  await expect(historyEntries(other)).toHaveCount(1);
});

// États interactifs importants, audités à part (RGAA : un état important mérite son propre test).
const A11Y = { tag: "@a11y" };

test.describe("accessibilité des états de la séance", A11Y, () => {
  test("séance remplie, à 390 px puis à 320 px sans défilement horizontal", async ({ page }) => {
    await openToday(page);
    await addExercise(page, "Développé couché", "Haltère");
    await page.getByRole("button", { name: "Valider la série 1 de Développé couché" }).click();
    await addExercise(page, "Tirage horizontal");
    await addRest(page, "1:30");
    await expect(page.getByRole("heading", { level: 2, name: "Tirage horizontal" })).toBeVisible();

    expect(await wcagViolations(page)).toEqual([]);

    await page.setViewportSize({ width: 320, height: 640 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    expect(await wcagViolations(page)).toEqual([]);
  });

  for (const [name, open] of [
    [
      "ajout d'un exercice",
      async (p: Page) => p.getByRole("button", { name: "+ Exercice" }).click(),
    ],
    ["ajout d'une pause", async (p: Page) => p.getByRole("button", { name: "+ Repos" }).click()],
    [
      "édition d'un exercice",
      async (p: Page) => p.getByRole("button", { name: "Modifier l'exercice Squat" }).click(),
    ],
    [
      "menu de l'app",
      async (p: Page) => p.getByRole("button", { name: "Menu de l'application" }).click(),
    ],
  ] as const) {
    test(`feuille « ${name} » ouverte`, async ({ page }) => {
      await openToday(page);
      await addExercise(page, "Squat", "Barre");
      await addExercise(page, "Tirage");
      await open(page);
      await expect(page.getByRole("dialog")).toBeVisible();
      await freezeTransitions(page);
      expect(await wcagViolations(page)).toEqual([]);

      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toBeHidden();
    });
  }

  test("les boutons des feuilles ne débordent pas à 320 px (WCAG 1.4.10)", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openToday(page);
    await addExercise(page, "Squat");
    await addExercise(page, "Tirage");

    // Un libellé qui dépasse son bouton recouvre le voisin : on mesure chaque bouton de la feuille.
    const clipped = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('[role="dialog"] button')]
          .filter((button) => button.scrollWidth > button.clientWidth + 1)
          .map((button) => button.textContent?.trim()),
      );

    await page.getByRole("button", { name: "+ Repos" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await freezeTransitions(page);
    expect(await clipped(), "feuille « ajout d'une pause »").toEqual([]);
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "+ Exercice" }).click();
    await page.getByRole("dialog").getByLabel("Nom de l'exercice").fill("Curl biceps");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /Créer « Curl biceps »/ })
      .click();
    await expect(page.getByRole("dialog").getByLabel(/Nom/)).toBeVisible();
    expect(await clipped(), "formulaire « nouvel exercice »").toEqual([]);
  });

  test("formulaire d'exercice avec erreur de saisie annoncée", async ({ page }) => {
    await openToday(page);
    await page.getByRole("button", { name: "+ Exercice" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nom de l'exercice").fill("Squat");
    await dialog.getByRole("button", { name: "+ Créer « Squat »" }).click();
    await dialog.getByLabel(/Nom/).fill("");
    await dialog.getByRole("button", { name: "Ajouter à la séance" }).click();

    await expect(dialog.getByRole("alert")).toHaveText("Donne un nom à l'exercice.");
    await expect(dialog.getByLabel(/Nom/)).toHaveAttribute("aria-invalid", "true");
    await expect(dialog.getByLabel(/Nom/)).toBeFocused();
    expect(await wcagViolations(page)).toEqual([]);
  });

  test("séance terminée et historique garni", async ({ page }) => {
    await openToday(page);
    await addExercise(page, "Squat");
    await page.getByRole("button", { name: "Terminer" }).click();
    await expect(page.getByText("Séance terminée", { exact: true })).toBeVisible();
    expect(await wcagViolations(page)).toEqual([]);

    await page.getByRole("link", { name: "Voir l'historique" }).click();
    await expect(page.getByRole("listitem")).toHaveCount(1);
    await freezeTransitions(page);
    expect(await wcagViolations(page)).toEqual([]);
  });
});

test("le chrono reste visible quand on fait défiler la séance, y compris en pause, à 320 px, sans défilement horizontal", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openToday(page);
  await addExercise(page, "Squat", "Barre");
  await addExercise(page, "Tirage horizontal");
  await addRest(page, "1:30");
  await page.getByRole("button", { name: "Lancer la pause" }).click();

  const banner = page.getByRole("region", { name: "Chrono de repos" });
  await expect(banner).toBeInViewport();
  await page.getByRole("button", { name: "+ Repos" }).scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(banner).toBeInViewport();

  await banner.getByRole("button", { name: "Pause du chrono" }).click();
  await expect(banner).toBeInViewport();
  await expect(banner.getByRole("button", { name: "Arrêter le chrono" })).toBeInViewport();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  const stop = await banner.getByRole("button", { name: "Arrêter le chrono" }).boundingBox();
  expect(stop?.height).toBeGreaterThanOrEqual(44);
});
