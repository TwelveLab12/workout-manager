import "fake-indexeddb/auto";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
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
    const error = await screen.findByText(/Saisis une adresse e-mail valide/);
    const field = screen.getByLabelText("Adresse e-mail");
    expect(error.id).toBe("account-email-error");
    expect(field.getAttribute("aria-describedby")).toContain(error.id);
    expect(field).toHaveFocus();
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

  it("accord pour le premier envoi : aucune violation, l'avertissement sur l'autre compte est lu", async () => {
    const { container, user, auth } = await renderAccount({ user: ALICE, seed: [workout("a")] });
    await user.click(await screen.findByRole("button", { name: /Envoyer ma séance/ }));
    await screen.findByRole("heading", { level: 2, name: "Connecté" });
    auth?.emit({ id: "22222222-2222-4222-8222-222222222222", email: "bob@exemple.fr" });
    expect(await screen.findByText(/Attention : cet appareil a déjà servi/)).toBeInTheDocument();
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

describe("AccountScreen : le focus suit le contenu", () => {
  it("après l'envoi du lien, le focus va à la confirmation (le formulaire a disparu)", async () => {
    const { user } = await renderAccount();
    await user.type(await screen.findByLabelText("Adresse e-mail"), "alice@exemple.fr");
    await user.click(screen.getByRole("button", { name: "Recevoir un lien de connexion" }));
    const confirmation = await screen.findByText(/Lien envoyé à alice@exemple.fr/);
    await waitFor(() => expect(confirmation).toHaveFocus());
  });

  it("« Renvoyer le lien » garde le focus sur le bouton et annonce le nouvel envoi", async () => {
    const { user, auth } = await renderAccount();
    await user.type(await screen.findByLabelText("Adresse e-mail"), "alice@exemple.fr");
    await user.click(screen.getByRole("button", { name: "Recevoir un lien de connexion" }));
    const resend = await screen.findByRole("button", { name: "Renvoyer le lien" });
    // Le délai de 60 s par adresse est écoulé (seule l'horloge est simulée).
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 61_000 });
    try {
      await user.click(resend);
    } finally {
      vi.useRealTimers();
    }

    expect(await screen.findByText(/Nouveau lien envoyé à alice@exemple.fr/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Renvoyer le lien" })).toBe(resend);
    expect(resend).toHaveFocus();
    expect(auth?.calls).toHaveLength(2);
  });

  it("« Autre adresse » remet le focus dans le champ", async () => {
    const { user } = await renderAccount();
    await user.type(await screen.findByLabelText("Adresse e-mail"), "alice@exemple.fr");
    await user.click(screen.getByRole("button", { name: "Recevoir un lien de connexion" }));
    await user.click(await screen.findByRole("button", { name: "Autre adresse" }));
    await waitFor(() => expect(screen.getByLabelText("Adresse e-mail")).toHaveFocus());
  });

  it("après une erreur d'envoi, le focus revient dans le champ, adresse conservée", async () => {
    const { user, auth } = await renderAccount();
    auth!.failWith = "rate-limited";
    await user.type(await screen.findByLabelText("Adresse e-mail"), "alice@exemple.fr");
    await user.click(screen.getByRole("button", { name: "Recevoir un lien de connexion" }));
    await screen.findByText(/limite d'envoi d'e-mails est atteinte/);
    const field = screen.getByLabelText("Adresse e-mail");
    await waitFor(() => expect(field).toHaveFocus());
    expect(field).toHaveValue("alice@exemple.fr");
  });

  it("le bouton d'envoi n'est jamais désactivé pour de bon : il garde le focus (aria-disabled)", async () => {
    await renderAccount();
    await screen.findByLabelText("Adresse e-mail");
    expect(
      screen.getByRole("button", { name: "Recevoir un lien de connexion" }),
    ).not.toBeDisabled();
  });

  it("se déconnecter envoie le focus au titre de l'écran de connexion", async () => {
    const { user } = await renderAccount({ user: ALICE });
    await screen.findByText(/À jour/);
    await user.click(screen.getByRole("button", { name: "Me déconnecter" }));
    const heading = await screen.findByRole("heading", { level: 2, name: /Retrouve tes séances/ });
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it("répondre à l'accord envoie le focus au titre « Connecté »", async () => {
    const { user } = await renderAccount({ user: ALICE, seed: [workout("a")] });
    await user.click(await screen.findByRole("button", { name: /Envoyer ma séance/ }));
    const heading = await screen.findByRole("heading", { level: 2, name: "Connecté" });
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it("se déconnecter depuis l'accord envoie aussi le focus au titre de connexion", async () => {
    const { user } = await renderAccount({ user: ALICE, seed: [workout("a")] });
    await user.click(await screen.findByRole("button", { name: "Me déconnecter" }));
    const heading = await screen.findByRole("heading", { level: 2, name: /Retrouve tes séances/ });
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it("annuler la suppression rend le focus au bouton qui l'a ouverte", async () => {
    const { user } = await renderAccount({ user: ALICE });
    await screen.findByText(/À jour/);
    const trigger = screen.getByRole("button", { name: "Supprimer mon compte" });
    await user.click(trigger);
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Annuler" }),
    );
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("la suppression réussie envoie le focus au titre de l'écran de connexion (le bouton n'existe plus)", async () => {
    const { user } = await renderAccount({ user: ALICE });
    await screen.findByText(/À jour/);
    await user.click(screen.getByRole("button", { name: "Supprimer mon compte" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Supprimer définitivement",
      }),
    );
    const heading = await screen.findByRole("heading", { level: 2, name: /Retrouve tes séances/ });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(await screen.findByText(/Compte supprimé/)).toBeInTheDocument();
  });

  it("« Synchroniser maintenant » garde le focus pendant la passe, et l'état se lit dans une région live", async () => {
    const { user } = await renderAccount({ user: ALICE });
    await screen.findByText(/À jour/);
    const button = screen.getByRole("button", { name: "Synchroniser maintenant" });
    await user.click(button);
    expect(button).toHaveFocus();
    expect(button).not.toBeDisabled();
    const line = screen.getByText(/À jour|Synchronisation en cours|En attente/).closest("p");
    expect(line).toHaveAttribute("aria-live", "polite");
  });

  it("un message de fin d'action n'est montré que sur l'écran de connexion qui suit", async () => {
    const { user, auth } = await renderAccount({ user: ALICE });
    await screen.findByText(/À jour/);
    await user.click(screen.getByRole("button", { name: "Me déconnecter" }));
    expect(await screen.findByText(/Tu es déconnecté/)).toBeInTheDocument();
    auth?.emit(ALICE);
    await screen.findByRole("heading", { level: 2, name: "Connecté" });
    expect(screen.queryByText(/Tu es déconnecté/)).not.toBeInTheDocument();
  });
});
