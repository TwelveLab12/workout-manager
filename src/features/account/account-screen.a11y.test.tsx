import "fake-indexeddb/auto";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { a11yViolations } from "@/test/a11y";
import { ALICE, createAccountFixture, workout } from "@/test/account-fixture";
import { FakeAuthService } from "@/test/fake-auth-service";
import { AccountProvider } from "./account-provider";
import { AccountScreen } from "./account-screen";

const closers: Array<() => void> = [];
afterEach(() => {
  for (const close of closers.splice(0)) close();
});

async function renderAccount(
  options: Parameters<typeof createAccountFixture>[0] & { form?: "link" | "password" } = {},
) {
  const { form = "link", ...fixtureOptions } = options;
  const fixture = createAccountFixture(fixtureOptions);
  closers.push(fixture.close);
  await fixture.seed();
  const user = userEvent.setup();
  const view = render(
    <AccountProvider store={fixture.store}>
      <AccountScreen />
    </AccountProvider>,
  );
  const signedOut = !fixtureOptions.user && fixtureOptions.auth !== null;
  if (signedOut && form === "link") {
    await user.click(
      await screen.findByRole("button", { name: "Créer un compte ou recevoir un lien" }),
    );
  }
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
    await screen.findByRole("heading", { level: 2, name: "Compte : Connecté" });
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

describe("AccountScreen : connexion avec Google (accessibilité)", () => {
  it("est sans violation, le bouton est atteignable au clavier avant les formulaires", async () => {
    const { user, container } = await renderAccount({ form: "password" });
    const google = await screen.findByRole("button", { name: "Continuer avec Google" });
    expect(await a11yViolations(container)).toEqual([]);
    // Le logo est décoratif : le nom accessible est le texte seul.
    expect(google.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(google.className).toContain("min-h-12");
    google.focus();
    await user.keyboard("{Tab}");
    expect(screen.getByLabelText("Adresse e-mail")).toHaveFocus();
  });

  it("annonce un échec dans une région d'alerte reliée au bouton", async () => {
    const auth = new FakeAuthService(null);
    auth.failWith = "offline";
    const { user, container } = await renderAccount({ auth, form: "password" });
    const google = await screen.findByRole("button", { name: "Continuer avec Google" });
    await user.click(google);
    const alert = await screen.findByText(/Tu es hors ligne : cette étape demande du réseau/);
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveAttribute("id", "google-sign-in-error");
    expect(google.getAttribute("aria-describedby")).toBe("google-sign-in-error");
    expect(await a11yViolations(container)).toEqual([]);
  });
});

describe("AccountScreen : clavier et focus", () => {
  it("envoie le lien avec Entrée depuis le champ", async () => {
    const { user, auth } = await renderAccount();
    await user.type(await screen.findByLabelText("Adresse e-mail"), "alice@exemple.fr{Enter}");
    await waitFor(() => expect(auth?.calls).toEqual(["signInWithEmail:alice@exemple.fr"]));
  });

  it("parcourt la page dans l'ordre du DOM : menu de l'en-tête, sommaire, Google, champ, puis bouton", async () => {
    const { user } = await renderAccount();
    const field = await screen.findByLabelText("Adresse e-mail");
    // Le changement de formulaire a posé le focus dans le champ : on repart du début de la page.
    expect(field).toHaveFocus();
    (document.activeElement as HTMLElement).blur();
    await user.tab();
    expect(screen.getByRole("button", { name: "Menu de l'application" })).toHaveFocus();
    for (const name of ["Compte", "Alerte de fin de repos", "Sauvegarde"]) {
      await user.tab();
      expect(screen.getByRole("link", { name })).toHaveFocus();
    }
    await user.tab();
    expect(screen.getByRole("button", { name: "Continuer avec Google" })).toHaveFocus();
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
    const heading = await screen.findByRole("heading", { level: 2, name: "Compte : Connecté" });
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
    await screen.findByRole("heading", { level: 2, name: "Compte : Connecté" });
    expect(screen.queryByText(/Tu es déconnecté/)).not.toBeInTheDocument();
  });
});

describe("AccountScreen : mot de passe (accessibilité)", () => {
  it("connexion par mot de passe : champs étiquetés, autocomplete, aucune violation", async () => {
    const { container } = await renderAccount({ form: "password" });
    const email = await screen.findByLabelText("Adresse e-mail");
    const password = screen.getByLabelText("Mot de passe");
    expect(email).toHaveAttribute("autocomplete", "username");
    expect(password).toHaveAttribute("autocomplete", "current-password");
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("connexion par mot de passe en erreur : annoncée et sans violation", async () => {
    const { container, user } = await renderAccount({ form: "password" });
    await user.click(await screen.findByRole("button", { name: "Me connecter" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("adresse e-mail valide");
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("définir le mot de passe : champs en new-password, erreur reliée, aucune violation", async () => {
    const { container, user } = await renderAccount({ user: ALICE });
    const field = await screen.findByLabelText("Nouveau mot de passe");
    expect(field).toHaveAttribute("autocomplete", "new-password");
    expect(screen.getByLabelText("Confirme le mot de passe")).toHaveAttribute(
      "autocomplete",
      "new-password",
    );
    await user.click(screen.getByRole("button", { name: "Définir le mot de passe" }));
    await screen.findByText(/au moins 8 caractères\./);
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field.getAttribute("aria-describedby")).toContain("new-password-error");
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("bascule entre mot de passe et lien en posant le focus sur le premier champ", async () => {
    const { user } = await renderAccount({ form: "password" });
    await user.click(
      await screen.findByRole("button", { name: "Créer un compte ou recevoir un lien" }),
    );
    expect(
      await screen.findByRole("button", { name: "Recevoir un lien de connexion" }),
    ).toBeVisible();
    expect(screen.getByLabelText("Adresse e-mail")).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Me connecter avec mon mot de passe" }));
    expect(await screen.findByLabelText("Mot de passe")).toBeInTheDocument();
    expect(screen.getByLabelText("Adresse e-mail")).toHaveFocus();
  });

  it("l'erreur d'adresse est reliée au champ adresse, pas au mot de passe", async () => {
    const { user } = await renderAccount({ form: "password" });
    await user.click(await screen.findByRole("button", { name: "Me connecter" }));
    const email = await screen.findByLabelText("Adresse e-mail");
    expect(email).toHaveFocus();
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(email.getAttribute("aria-describedby")).toBe("login-error");
    expect(screen.getByLabelText("Mot de passe")).not.toHaveAttribute("aria-invalid");
  });

  it("définir le mot de passe : seul le champ en cause est invalide, et le focus ne se perd pas ensuite", async () => {
    const { user } = await renderAccount({ user: ALICE });
    await user.type(await screen.findByLabelText("Nouveau mot de passe"), "une phrase longue");
    await user.type(screen.getByLabelText("Confirme le mot de passe"), "une autre phrase");
    await user.click(screen.getByRole("button", { name: "Définir le mot de passe" }));
    await screen.findByText(/sont différents/);
    expect(screen.getByLabelText("Confirme le mot de passe")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText("Nouveau mot de passe")).not.toHaveAttribute("aria-invalid");

    await user.clear(screen.getByLabelText("Confirme le mot de passe"));
    await user.type(screen.getByLabelText("Confirme le mot de passe"), "une phrase longue");
    const submit = screen.getByRole("button", { name: "Définir le mot de passe" });
    await user.click(submit);
    await screen.findByText(/Mot de passe enregistré/);
    // Le formulaire n'est pas remonté : le bouton garde le focus (il change seulement de libellé).
    const same = await screen.findByRole("button", { name: "Changer le mot de passe" });
    expect(same).toBe(submit);
    expect(same).toHaveFocus();
  });

  it("donne l'adresse du compte aux gestionnaires de mots de passe à la définition", async () => {
    const { container } = await renderAccount({ user: ALICE });
    await screen.findByLabelText("Nouveau mot de passe");
    const username = container.querySelector<HTMLInputElement>('input[name="username"]');
    expect(username?.value).toBe("alice@exemple.fr");
    expect(username).toHaveAttribute("autocomplete", "username");
  });
});

describe("AccountScreen : mot de passe oublié (accessibilité)", () => {
  it("formulaire : champ étiqueté, aide reliée, aucune violation, focus sur le champ à l'ouverture", async () => {
    const { container, user } = await renderAccount({ form: "password" });
    await user.click(await screen.findByRole("button", { name: "Mot de passe oublié ?" }));
    const field = await screen.findByLabelText("Adresse e-mail");
    expect(field).toHaveFocus();
    expect(field.getAttribute("aria-describedby")).toContain("forgot-email-help");
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("envoi : le focus va à la confirmation, lue dans une région d'état", async () => {
    const { container, user } = await renderAccount({ form: "password" });
    await user.click(await screen.findByRole("button", { name: "Mot de passe oublié ?" }));
    await user.type(await screen.findByLabelText("Adresse e-mail"), "alice@exemple.fr");
    await user.click(screen.getByRole("button", { name: "Envoyer le lien de réinitialisation" }));
    const note = await screen.findByText(/Si un compte existe pour/);
    await waitFor(() => expect(note).toHaveFocus());
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("arrivée par le lien : titre sans saut de niveau, aucune violation", async () => {
    const auth = new FakeAuthService(ALICE);
    auth.linkResult = "recovery";
    const { container } = await renderAccount({ auth, form: "password" });
    await screen.findByRole("heading", { level: 2, name: "Choisis un nouveau mot de passe" });
    expect(await a11yViolations(container)).toEqual([]);
    const levels = screen.getAllByRole("heading").map((h) => Number(h.tagName[1]));
    expect(levels.filter((l) => l === 1)).toHaveLength(1);
    expect(levels.every((level, i) => i === 0 || level <= (levels[i - 1] ?? 0) + 1)).toBe(true);
    // Un seul formulaire de mot de passe, donc des identifiants uniques.
    const ids = [...container.querySelectorAll("[id]")].map((element) => element.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    expect(screen.getAllByLabelText("Nouveau mot de passe")).toHaveLength(1);
  });

  it("lien expiré : message dans la région d'état, aucune violation", async () => {
    const auth = new FakeAuthService(null);
    auth.linkResult = "link-expired";
    const { container } = await renderAccount({ auth, form: "password" });
    const notice = await screen.findByText(/Ce lien a expiré/);
    expect(notice.closest('[role="status"]')).not.toBeNull();
    expect(await a11yViolations(container)).toEqual([]);
  });
});
