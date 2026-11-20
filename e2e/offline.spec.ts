import { expect, test, type Page } from "@playwright/test";
import { waitForValidatedSetStored } from "./support";

// Le service worker n'est enregistré que sur le build de production (désactivé en développement,
// où il masquerait les changements). En local : `pnpm build && CI=1 pnpm test:e2e`.
test.skip(!process.env.CI, "service worker actif seulement sur le build de production (CI=1)");

/** Attend que le worker contrôle la page : l'installation, donc le précache, est terminée. */
async function waitForServiceWorker(page: Page) {
  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, undefined, {
    timeout: 30_000,
  });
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
    await page.getByRole("button", { name: "Menu de l'application" }).click();
    await page.getByRole("link", { name: "Historique" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Historique" })).toBeVisible();

    // Le détail de la séance se déplie dans l'historique, lu hors ligne depuis IndexedDB.
    const entry = page.getByRole("listitem").first();
    await entry.getByText("En cours").click();
    await expect(entry.getByRole("table", { name: /Séries de Tractions/ })).toBeVisible();
    await entry.getByRole("link", { name: /Ouvrir la séance/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Séance passée" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Tractions" })).toBeVisible();

    // Adresse saisie directement, hors ligne.
    await page.goto("/historique");
    await expect(page.getByRole("heading", { level: 1, name: "Historique" })).toBeVisible();
  });

  test("les réglages s'ouvrent sans réseau sans avoir été visités, alerte et sauvegarde comprises", async ({
    page,
    context,
  }) => {
    // Installation neuve : la page n'a jamais été ouverte en ligne, seul le précache peut la servir.
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Séance du jour" })).toBeVisible();
    await waitForServiceWorker(page);

    await context.setOffline(true);
    await page.getByRole("button", { name: "Menu de l'application" }).click();
    await page.getByRole("link", { name: "Réglages" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Réglages" })).toBeVisible();
    // Rechargée sans réseau, la page vient du précache, pas du repli sur `/`.
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Réglages" })).toBeVisible();

    // L'alerte se règle sans réseau.
    const sound = page.getByRole("checkbox", { name: /Jouer un son à la fin du repos/ });
    await expect(sound).toBeEnabled();
    const before = await sound.isChecked();
    await sound.setChecked(!before);
    await expect(sound).toBeChecked({ checked: !before });

    // La sauvegarde s'exporte sans réseau.
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Exporter mes séances" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^workout-manager-\d{4}-\d{2}-\d{2}\.json$/);
  });

  test("une adresse inconnue hors ligne retombe sur l'application", async ({ page, context }) => {
    await page.goto("/");
    await waitForServiceWorker(page);
    await context.setOffline(true);
    await page.goto("/une-page-qui-n-existe-pas");
    await expect(page.getByRole("main")).toBeVisible();
  });
});
