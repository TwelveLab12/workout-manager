import { expect, test, type Page } from "@playwright/test";
import { freezeTransitions, wcagViolations } from "./support";

const T = "2026-11-13T12:00:00.000Z";
const NAMES = [
  "Soulevé de terre roumain aux haltères, prise neutre et tempo lent",
  "Squat",
  "Fente bulgare",
  "Hip thrust",
  "Leg curl",
  "Mollets debout",
];

/** Écrit une routine de six exercices dans IndexedDB (la base existe dès que l'app l'a ouverte). */
async function seedRoutine(page: Page) {
  await page.evaluate(
    ({ names, now }) =>
      new Promise<void>((resolve, reject) => {
        const base = { createdAt: now, updatedAt: now, deletedAt: null };
        const routine = {
          ...base,
          id: crypto.randomUUID(),
          date: "2026-11-13",
          name: "Jambes complètes",
          endedAt: null,
          template: true,
          items: names.map((name, i) => ({
            ...base,
            type: "exercise",
            id: crypto.randomUUID(),
            exercise: { name },
            sets: Array.from({ length: i + 1 }, () => ({
              id: crypto.randomUUID(),
              reps: 8,
              weight: 20,
              unit: "kg",
              multiplier: 1,
              done: false,
            })),
          })),
        };
        const open = indexedDB.open("workout-manager");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction("workouts", "readwrite");
          tx.objectStore("workouts").put(routine);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { names: NAMES, now: T },
  );
}

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("une carte de routine liste ses exercices, se déplie et se replie, sans déborder à 320 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/routines");
  await expect(page.getByText(/Aucune routine pour le moment/)).toBeVisible();
  await seedRoutine(page);
  await page.reload();
  await freezeTransitions(page);

  const card = page.getByRole("main").getByRole("listitem").filter({ hasText: "Jambes complètes" });
  const exercises = card.getByRole("list").getByRole("listitem");
  await expect(exercises).toHaveCount(4);
  await expect(exercises.first()).toContainText(NAMES[0]!);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  expect(await wcagViolations(page)).toEqual([]);

  // Le nom du bouton change avec l'état : on le retrouve par la partie qui ne change pas.
  const toggle = card.getByRole("button", { name: /exercices de Jambes complètes$/ });
  await expect(toggle).toHaveAccessibleName("+ 2 autres exercices de Jambes complètes");
  await toggle.click();
  await expect(exercises).toHaveCount(6);
  await expect(toggle).toHaveAccessibleName("Réduire la liste des exercices de Jambes complètes");
  await expect(exercises.last()).toHaveText("Mollets debout, 6 séries");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(toggle).toBeFocused();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  expect(await wcagViolations(page)).toEqual([]);

  await toggle.press("Enter");
  await expect(exercises).toHaveCount(4);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});
