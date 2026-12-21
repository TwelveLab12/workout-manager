import { expect, test, type Page } from "@playwright/test";
import { addExercise, freezeTransitions, openToday } from "./support";

// Synchro réelle entre deux appareils, contre un Supabase LOCAL (ADR 0041) : `pnpm db:start` en
// local, démarré par le job `supabase` de ci.yml en CI. La configuration vient des fichiers `.env*`,
// chargés comme Next par playwright.config.ts. Sans elle, le test se saute (build « compte
// facultatif »).
const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;

test.skip(!url || !key, "ce test suppose un Supabase configuré (en local : pnpm db:start)");

// Garde-fou : ce test crée des comptes et écrit des séances. Jamais contre une base hébergée.
test.beforeAll(() => {
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(url ?? "")) {
    throw new Error(`Supabase n'est pas local (${url}) : ce test refuse de s'exécuter.`);
  }
});

/** Crée un compte neuf, propre à ce test, par l'API publique (inscription sans confirmation en local). */
async function createUser() {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const password = "une phrase de passe pour les e2e";
  const response = await fetch(`${url}/auth/v1/signup`, {
    method: "POST",
    headers: { apikey: key!, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, data: { has_password: true } }),
  });
  expect(response.ok, `inscription refusée : ${response.status}`).toBe(true);
  return { email, password };
}

async function openAccount(page: Page) {
  await page.getByRole("button", { name: "Menu de l'application" }).click();
  await page.getByRole("link", { name: "Réglages" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Réglages" })).toBeVisible();
}

async function signIn(page: Page, user: { email: string; password: string }) {
  await page.getByLabel("Adresse e-mail").fill(user.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Me connecter" }).click();
}

async function expectSynced(page: Page) {
  await expect(page.getByRole("heading", { level: 2, name: "Connecté" })).toBeVisible();
  await expect(page.getByText(/^À jour, dernière synchronisation à/)).toBeVisible();
}

// Étiquette `@supabase` : le job `supabase` de ci.yml ne lance que ces tests.
test(
  "une séance saisie sur un appareil se retrouve sur un autre, une fois connecté",
  { tag: "@supabase" },
  async ({ browser }) => {
    const user = await createUser();

    // Premier appareil : une séance saisie hors compte, puis envoyée vers le compte à la connexion.
    const first = await browser.newContext();
    const pageA = await first.newPage();
    await openToday(pageA);
    await addExercise(pageA, "Squat");
    await openAccount(pageA);
    await signIn(pageA, user);
    await pageA.getByRole("button", { name: "Envoyer ma séance vers ce compte" }).click();
    await expectSynced(pageA);

    // Second appareil, vierge : la connexion rapatrie la séance.
    const second = await browser.newContext();
    const pageB = await second.newPage();
    await pageB.goto("/reglages");
    await freezeTransitions(pageB);
    await signIn(pageB, user);
    await expectSynced(pageB);
    await pageB.getByRole("button", { name: "Menu de l'application" }).click();
    await pageB.getByRole("link", { name: "Séance du jour" }).click();
    await expect(pageB.getByRole("heading", { level: 2, name: "Squat" })).toBeVisible();

    await first.close();
    await second.close();
  },
);
