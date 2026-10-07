import { expect, test, type Page } from "@playwright/test";

// Le service worker n'est enregistré que sur le build de production (désactivé en développement,
// où il masquerait les changements). En local : `pnpm build && CI=1 pnpm test:e2e`.
test.skip(!process.env.CI, "service worker actif seulement sur le build de production (CI=1)");

/** Attend que le worker contrôle la page : l'installation, donc le précache, est terminée. */
async function waitForServiceWorker(page: Page) {
  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, undefined, {
    timeout: 30_000,
  });
}

/** Attend qu'une série validée soit réellement écrite dans IndexedDB (l'écriture suit l'appui). */
async function waitForValidatedSetStored(page: Page) {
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

test.describe("PWA installable", () => {
  test("le manifeste est lié et ses icônes existent", async ({ page, request }) => {
    await page.goto("/");
    const href = await page.locator('link[rel="manifest"]').getAttribute("href");
    expect(href).toBeTruthy();

    const manifest = await (await request.get(href ?? "")).json();
    expect(manifest).toMatchObject({
      name: "Workout Manager",
      lang: "fr",
      start_url: "/",
      display: "standalone",
    });
    const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
    expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    expect(manifest.icons.some((icon: { purpose: string }) => icon.purpose === "maskable")).toBe(
      true,
    );
    for (const icon of manifest.icons as { src: string; type: string }[]) {
      const response = await request.get(icon.src);
      expect(response.status(), icon.src).toBe(200);
      expect(response.headers()["content-type"]).toBe(icon.type);
    }
    const appleIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
    expect((await request.get(appleIcon ?? "")).status()).toBe(200);
  });

  test("le service worker est servi avec la portée de l'application", async ({ request }) => {
    const response = await request.get("/serwist/sw.js");
    expect(response.status()).toBe(200);
    expect(response.headers()["service-worker-allowed"]).toBe("/");
  });
});

test.describe("hors ligne", () => {
  test("l'application se recharge sans réseau et les séances restent utilisables", async ({
    page,
    context,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Séance du jour" })).toBeVisible();
    await waitForServiceWorker(page);

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Séance du jour" })).toBeVisible();
    await expect(page.getByText("Aucun exercice", { exact: true })).toBeVisible();

    // Créer une séance sans réseau.
    await page.getByRole("button", { name: "+ Exercice" }).click();
    await page.getByLabel("Nom de l'exercice").fill("Squat");
    await page.getByRole("button", { name: /Créer « Squat »/ }).click();
    await page.getByRole("button", { name: "Ajouter à la séance" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Squat" })).toBeVisible();
    await page.getByRole("button", { name: "Valider la série 1 de Squat" }).click();
    await waitForValidatedSetStored(page);

    // La séance survit à un rechargement hors ligne.
    await page.reload();
    await expect(page.getByRole("heading", { level: 2, name: "Squat" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Valider la série 1 de Squat" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  test("l'historique et une séance passée s'ouvrent sans réseau", async ({ page, context }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "+ Exercice" }).click();
    await page.getByLabel("Nom de l'exercice").fill("Tractions");
    await page.getByRole("button", { name: /Créer « Tractions »/ }).click();
    await page.getByRole("button", { name: "Ajouter à la séance" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Tractions" })).toBeVisible();
    await waitForServiceWorker(page);

    await context.setOffline(true);
    // Navigation interne : sans réseau, la requête client échoue et Next recharge la page, que le
    // worker sert depuis son précache.
    await page.getByRole("button", { name: "Plus d'actions" }).click();
    await page.getByRole("link", { name: "Historique des séances" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Historique" })).toBeVisible();

    await page.getByRole("listitem").first().getByRole("link").click();
    await expect(page.getByRole("heading", { level: 1, name: "Séance passée" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Tractions" })).toBeVisible();

    // Adresse saisie directement, hors ligne.
    await page.goto("/historique");
    await expect(page.getByRole("heading", { level: 1, name: "Historique" })).toBeVisible();
  });

  test("une adresse inconnue hors ligne retombe sur l'application", async ({ page, context }) => {
    await page.goto("/");
    await waitForServiceWorker(page);
    await context.setOffline(true);
    await page.goto("/une-page-qui-n-existe-pas");
    await expect(page.getByRole("main")).toBeVisible();
  });
});
