import "fake-indexeddb/auto";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { a11yViolations } from "@/test/a11y";
import { ALICE, createAccountFixture, workout } from "@/test/account-fixture";
import { AccountProvider } from "./account-provider";
import { AccountScreen } from "./account-screen";

const closers: Array<() => void> = [];
afterEach(() => {
  for (const close of closers.splice(0)) close();
});

async function renderAccount(options: Parameters<typeof createAccountFixture>[0] = {}) {
  const fixture = createAccountFixture(options);
  closers.push(fixture.close);
  await fixture.seed();
  const user = userEvent.setup();
  const view = render(
    <AccountProvider store={fixture.store}>
      <AccountScreen />
    </AccountProvider>,
  );
  return { ...fixture, user, ...view };
}

describe("AccountScreen (accessibilité)", () => {
  it("projet non configuré : aucune violation, un seul h1, un repère principal", async () => {
    const { container } = await renderAccount({ auth: null });
    expect(await a11yViolations(container)).toEqual([]);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("main")).toHaveAttribute("id", "contenu");
  });

  it("connexion : champ étiqueté, aide reliée, aucune violation", async () => {
    const { container } = await renderAccount();
    const field = await screen.findByLabelText("Adresse e-mail");
    expect(field).toHaveAttribute("type", "email");
    expect(field).toHaveAttribute("autocomplete", "email");
    expect(field.getAttribute("aria-describedby")).toContain("account-email-help");
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("connexion avec une erreur : annoncée, reliée au champ, sans violation", async () => {
    const { container, user } = await renderAccount();
    await user.type(await screen.findByLabelText("Adresse e-mail"), "x");
    await user.click(screen.getByRole("button", { name: "Recevoir un lien de connexion" }));
    const alert = await screen.findByRole("alert");
    const field = screen.getByLabelText("Adresse e-mail");
    expect(field.getAttribute("aria-describedby")).toContain(alert.id);
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("lien envoyé : la confirmation est dans une région d'état, sans violation", async () => {
    const { container, user } = await renderAccount();
    await user.type(await screen.findByLabelText("Adresse e-mail"), "alice@exemple.fr");
    await user.click(screen.getByRole("button", { name: "Recevoir un lien de connexion" }));
    const confirmation = await screen.findByText(/Lien envoyé à/);
    expect(confirmation.closest('[role="status"]')).not.toBeNull();
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("accord pour le premier envoi : aucune violation, la note sur l'autre compte est un repère « note »", async () => {
    const { container, user, auth } = await renderAccount({ user: ALICE, seed: [workout("a")] });
    await user.click(await screen.findByRole("button", { name: /Envoyer ma séance/ }));
    await screen.findByRole("heading", { level: 2, name: "Connecté" });
    auth?.emit({ id: "22222222-2222-4222-8222-222222222222", email: "bob@exemple.fr" });
    expect(await screen.findByRole("note")).toBeInTheDocument();
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("connecté : aucune violation, boutons nommés, titres sans saut de niveau", async () => {
    const { container } = await renderAccount({ user: ALICE });
    await screen.findByText(/À jour/);
    expect(await a11yViolations(container)).toEqual([]);
    const levels = screen.getAllByRole("heading").map((h) => Number(h.tagName[1]));
    expect(levels.filter((l) => l === 1)).toHaveLength(1);
    expect(levels.every((level, i) => i === 0 || level <= (levels[i - 1] ?? 0) + 1)).toBe(true);
  });

  it("état de la synchro : dit en texte, jamais seulement par un pictogramme ou une couleur", async () => {
    await renderAccount({ user: ALICE });
    const line = await screen.findByText(/À jour, dernière synchronisation à/);
    const glyph = line.parentElement?.querySelector('[aria-hidden="true"]');
    expect(glyph).not.toBeNull();
    expect(line.textContent?.length).toBeGreaterThan(10);
  });
});

describe("AccountScreen : clavier et focus", () => {
  it("envoie le lien avec Entrée depuis le champ", async () => {
    const { user, auth } = await renderAccount();
    await user.type(await screen.findByLabelText("Adresse e-mail"), "alice@exemple.fr{Enter}");
    await waitFor(() => expect(auth?.calls).toEqual(["signInWithEmail:alice@exemple.fr"]));
  });

  it("parcourt la page dans l'ordre du DOM : lien de l'en-tête, champ, puis bouton", async () => {
    const { user } = await renderAccount();
    const field = await screen.findByLabelText("Adresse e-mail");
    await user.tab();
    expect(screen.getByRole("link", { name: "Séance du jour" })).toHaveFocus();
    await user.tab();
    expect(field).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Recevoir un lien de connexion" })).toHaveFocus();
  });

  it("la feuille de suppression : titre, aucune violation, Échap la ferme et rend le focus au bouton", async () => {
    const { user } = await renderAccount({ user: ALICE });
    await screen.findByText(/À jour/);
    const trigger = screen.getByRole("button", { name: "Supprimer mon compte" });
    await user.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Supprimer le compte ?" });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    expect(await a11yViolations(dialog)).toEqual([]);

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("la feuille garde « Annuler » avant l'action destructive dans l'ordre de tabulation", async () => {
    const { user } = await renderAccount({ user: ALICE });
    await screen.findByText(/À jour/);
    await user.click(screen.getByRole("button", { name: "Supprimer mon compte" }));
    const dialog = await screen.findByRole("dialog");
    const buttons = within(dialog).getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(["Annuler", "Supprimer définitivement"]);
  });
});
