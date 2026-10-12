import { expect, test } from "@playwright/test";
import { addExercise, openToday } from "./support";

// Le compte est facultatif (ADR 0011). Sur le build de test, le projet Supabase n'est pas configuré
// (pas de NEXT_PUBLIC_SUPABASE_*) : l'application doit rester entièrement utilisable et le dire sur
// la page du compte, sans proposer une connexion qui ne peut pas aboutir.
test.skip(
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL),
  "ce test suppose un projet Supabase non configuré",
);

test("le compte est facultatif : la séance marche sans, et la page du compte l'explique", async ({
  page,
}) => {
  await openToday(page);
  await addExercise(page, "Squat");

  // Aucun indicateur de synchro tant qu'on n'est pas connecté.
  await expect(page.getByRole("banner").getByRole("link", { name: /synchro/i })).toHaveCount(0);

  await page.getByRole("button", { name: "Menu de l'application" }).click();
  await page.getByRole("link", { name: "Compte" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Compte" })).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "Synchronisation indisponible" }),
  ).toBeVisible();
  await expect(page.getByLabel("Adresse e-mail")).toHaveCount(0);

  // De là, on revient à la séance, intacte.
  await page.getByRole("button", { name: "Menu de l'application" }).click();
  await page.getByRole("link", { name: "Séance du jour" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Squat" })).toBeVisible();
});
