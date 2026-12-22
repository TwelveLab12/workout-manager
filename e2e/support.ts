import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";

// WCAG 2.0 → 2.2, niveaux A et AA, plus les bonnes pratiques d'axe : même périmètre que a11y.spec.ts.
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

export async function wcagViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  return results.violations.map((v) => ({
    rule: v.id,
    impact: v.impact,
    help: v.help,
    targets: v.nodes.map((n) => n.target.join(" ")),
  }));
}

/** Fige les transitions : axe mesure les contrastes pendant un fondu et verrait de faux écarts. */
export async function freezeTransitions(page: Page) {
  await page.addStyleTag({
    content: "*, *::before, *::after { transition: none !important; animation: none !important; }",
  });
}

/** Dans la page : l'opacité d'un élément, celles de ses ancêtres comprises. */
function effectiveOpacity(element: Element) {
  let opacity = 1;
  for (let node: Element | null = element; node; node = node.parentElement) {
    opacity *= Number(getComputedStyle(node).opacity);
  }
  return opacity;
}

/**
 * L'anneau de focus d'un élément focalisé au clavier. Une cible focalisée par script
 * (`tabIndex={-1}` : titre, message de statut) porte l'anneau global du kit, un contour plein de
 * 3 px en `--ring`, dont le contraste est mesuré par `a11y.spec.ts`. Un `outline-none` posé par une
 * classe l'annulerait (RGAA 10.7 ; WCAG 2.4.7, 1.4.11) ; l'opacité de l'élément ou d'un ancêtre le
 * ferait passer sous 3:1 (#300). Déplacer le focus par une action au clavier, pour que
 * `:focus-visible` s'applique.
 */
export async function expectFocusRing(target: Locator) {
  await expect(target).toBeFocused();
  expect(await target.evaluate((el) => el.matches(":focus-visible"))).toBe(true);
  await expect(target).toHaveCSS("outline-style", "solid");
  await expect(target).toHaveCSS("outline-width", "3px");
  await expect.poll(() => target.evaluate(effectiveOpacity)).toBe(1);
}

/** Ouvre la séance du jour, vide, prête à l'emploi. */
export async function openToday(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Séance du jour" })).toBeVisible();
  await freezeTransitions(page);
  await expect(page.getByText("Aucun exercice", { exact: true })).toBeVisible();
}

/** Ajoute un exercice par « + Exercice » : recherche, puis création si le nom est nouveau. */
export async function addExercise(page: Page, name: string, equipment?: string) {
  await page.getByRole("button", { name: "+ Exercice" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nom de l'exercice").fill(name);
  await dialog.getByRole("button", { name: `+ Créer « ${name} »` }).click();
  if (equipment) await dialog.getByRole("radio", { name: equipment }).check();
  // « Ajouter à la séance », ou « Ajouter à la routine » dans une routine.
  await dialog.getByRole("button", { name: /^Ajouter à la (séance|routine)$/ }).click();
  await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  await expect(dialog).toBeHidden();
}

/** Ajoute une pause entre deux exercices, par l'écran « + Repos ». */
export async function addRest(page: Page, duration: string) {
  await page.getByRole("button", { name: "+ Repos" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: duration, exact: true }).click();
  await dialog.getByRole("button", { name: "Ajouter la pause" }).click();
  await expect(dialog).toBeHidden();
}

/** Attend qu'une série validée soit réellement écrite dans IndexedDB (l'écriture suit l'appui). */
export async function waitForValidatedSetStored(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<boolean>((resolve) => {
            const open = indexedDB.open("workout-manager");
            open.onsuccess = () => {
              const db = open.result;
              const all = db.transaction("workouts").objectStore("workouts").getAll();
              all.onsuccess = () => {
                db.close();
                resolve(
                  (all.result as { items: { type: string; sets?: { done: boolean }[] }[] }[]).some(
                    (workout) =>
                      workout.items.some(
                        (item) => item.type === "exercise" && item.sets?.some((set) => set.done),
                      ),
                  ),
                );
              };
            };
          }),
      ),
    )
    .toBe(true);
}

/** Attend que toutes les séances enregistrées soient marquées terminées dans IndexedDB. */
export async function waitForAllWorkoutsEnded(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<boolean>((resolve) => {
            const open = indexedDB.open("workout-manager");
            open.onsuccess = () => {
              const db = open.result;
              const all = db.transaction("workouts").objectStore("workouts").getAll();
              all.onsuccess = () => {
                db.close();
                const workouts = all.result as { endedAt?: string | null }[];
                resolve(
                  workouts.length > 0 && workouts.every((workout) => Boolean(workout.endedAt)),
                );
              };
            };
          }),
      ),
    )
    .toBe(true);
}

/** Attend que l'ordre des exercices de la séance soit écrit dans IndexedDB (avant de recharger). */
export async function waitForExerciseOrderStored(page: Page, names: string[]) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<string[]>((resolve) => {
            const open = indexedDB.open("workout-manager");
            open.onsuccess = () => {
              const db = open.result;
              const all = db.transaction("workouts").objectStore("workouts").getAll();
              all.onsuccess = () => {
                db.close();
                const workout = (
                  all.result as {
                    items: { type: string; exercise?: { name: string } }[];
                  }[]
                )[0];
                resolve(
                  (workout?.items ?? [])
                    .filter((item) => item.type === "exercise")
                    .map((item) => item.exercise?.name ?? ""),
                );
              };
            };
          }),
      ),
    )
    .toEqual(names);
}
