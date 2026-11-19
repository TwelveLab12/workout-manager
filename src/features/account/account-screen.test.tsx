import "fake-indexeddb/auto";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { ALICE, createAccountFixture, workout } from "@/test/account-fixture";
import { FakeAuthService } from "@/test/fake-auth-service";
import { AccountProvider } from "./account-provider";
import { AccountScreen } from "./account-screen";
import { SyncStatusLine } from "./sync-status-line";

const closers: Array<() => void> = [];
afterEach(() => {
  for (const close of closers.splice(0)) close();
});

async function renderAccount(
  options: Parameters<typeof createAccountFixture>[0] & { form?: "link" | "password" } = {},
  ui = <AccountScreen />,
) {
  const { form = "link", ...fixtureOptions } = options;
  const fixture = createAccountFixture(fixtureOptions);
  closers.push(fixture.close);
  await fixture.seed();
  const user = userEvent.setup();
  render(<AccountProvider store={fixture.store}>{ui}</AccountProvider>);
  const signedOut = !fixtureOptions.user && fixtureOptions.auth !== null;
  if (signedOut && form === "link" && ui.type === AccountScreen) {
    await user.click(
      await screen.findByRole("button", { name: "Créer un compte ou recevoir un lien" }),
    );
  }
  return { ...fixture, user };
}

describe("sans projet configuré", () => {
  it("explique que l'application reste locale, sans proposer de connexion", async () => {
    await renderAccount({ auth: null });
    expect(screen.getByRole("heading", { level: 1, name: "Réglages" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Compte : Synchronisation indisponible" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Adresse e-mail")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /sauvegarde ci-dessous/ })).toHaveAttribute(
      "href",
      "#sauvegarde-titre",
    );
  });

  it("fonctionne sans fournisseur (rendu isolé)", () => {
    render(<AccountScreen />);
    expect(
      screen.getByRole("heading", { level: 2, name: "Compte : Synchronisation indisponible" }),
    ).toBeInTheDocument();
  });
});

describe("connexion par lien magique", () => {
  it("propose la connexion, présente le compte comme facultatif, et rien d'autre", async () => {
    await renderAccount();
    expect(await screen.findByLabelText("Adresse e-mail")).toBeInTheDocument();
    expect(screen.getByText(/Le compte est facultatif/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Recevoir un lien de connexion" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /déconnecter/i })).not.toBeInTheDocument();
  });

  it("refuse une adresse invalide, le dit, remet le focus sur le champ et n'envoie rien", async () => {
    const { user, auth } = await renderAccount();
    const field = await screen.findByLabelText("Adresse e-mail");
    await user.type(field, "pas-une-adresse");
    await user.click(screen.getByRole("button", { name: "Recevoir un lien de connexion" }));

    expect(await screen.findByText(/Saisis une adresse e-mail valide/)).toBeInTheDocument();
    expect(field.getAttribute("aria-describedby")).toContain("account-email-error");
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveFocus();
    expect(auth?.calls).toEqual([]);
  });

  it("envoie le lien, confirme à quelle adresse, et propose de le renvoyer", async () => {
    const { user, auth } = await renderAccount();
    await user.type(await screen.findByLabelText("Adresse e-mail"), "alice@exemple.fr");
    await user.click(screen.getByRole("button", { name: "Recevoir un lien de connexion" }));

    expect(await screen.findByText(/Lien envoyé à alice@exemple.fr/)).toBeInTheDocument();
    expect(auth?.calls).toEqual(["signInWithEmail:alice@exemple.fr"]);
    expect(screen.queryByLabelText("Adresse e-mail")).not.toBeInTheDocument();

    // Supabase refuse un second lien pour la même adresse dans la minute : on ne l'envoie pas, on le dit.
    const resend = screen.getByRole("button", { name: "Renvoyer le lien" });
    expect(resend).toHaveAttribute("aria-disabled", "true");
    expect(resend).toHaveAccessibleDescription(/Nouveau lien possible dans (59|60) s/);
    await user.click(resend);
    expect(await screen.findByRole("alert")).toHaveTextContent(/Attends encore (59|60) s/);
    expect(auth?.calls).toHaveLength(1);
  });

  it("annonce le délai par adresse avec la durée donnée, et n'interroge plus le serveur pour la même adresse", async () => {
    const { user, auth } = await renderAccount();
    auth!.failWith = "cooldown";
    auth!.retryAfterSeconds = 42;
    await user.type(await screen.findByLabelText("Adresse e-mail"), "alice@exemple.fr");
    await user.click(screen.getByRole("button", { name: "Recevoir un lien de connexion" }));
    expect(
      await screen.findByText(
        /Un lien vient d'être demandé pour cette adresse. Attends encore 42 s/,
      ),
    ).toBeInTheDocument();
    expect(auth?.calls).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Recevoir un lien de connexion" }));
    expect(await screen.findByText(/Attends encore (41|42) s/)).toBeInTheDocument();
    expect(auth?.calls).toHaveLength(1);
  });

  it("une autre adresse n'est pas retenue par le délai", async () => {
    const { user, auth } = await renderAccount();
    await user.type(await screen.findByLabelText("Adresse e-mail"), "alice@exemple.fr");
    await user.click(screen.getByRole("button", { name: "Recevoir un lien de connexion" }));
    await user.click(await screen.findByRole("button", { name: "Autre adresse" }));
    const field = await screen.findByLabelText("Adresse e-mail");
    await user.clear(field);
    await user.type(field, "bob@exemple.fr");
    await user.click(screen.getByRole("button", { name: "Recevoir un lien de connexion" }));
    await waitFor(() => expect(auth?.calls).toHaveLength(2));
  });

  it("permet de changer d'adresse après l'envoi", async () => {
    const { user } = await renderAccount();
    await user.type(await screen.findByLabelText("Adresse e-mail"), "alice@exemple.fr");
    await user.click(screen.getByRole("button", { name: "Recevoir un lien de connexion" }));
    await user.click(await screen.findByRole("button", { name: "Autre adresse" }));
    expect(await screen.findByLabelText("Adresse e-mail")).toBeInTheDocument();
  });

  it.each([
    ["rate-limited", /limite d'envoi d'e-mails est atteinte/],
    ["cooldown", /Un lien vient d'être demandé/],
    ["offline", /Tu es hors ligne : cette étape/],
    ["invalid-email", /n'est pas acceptée/],
    ["unknown", /Une erreur est survenue/],
  ] as const)("dit ce qui s'est passé quand le service répond « %s »", async (code, message) => {
    const { user, auth } = await renderAccount();
    auth!.failWith = code;
    await user.type(await screen.findByLabelText("Adresse e-mail"), "alice@exemple.fr");
    await user.click(screen.getByRole("button", { name: "Recevoir un lien de connexion" }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText("Adresse e-mail")).toHaveValue("alice@exemple.fr");
  });

  it("passe à l'écran connecté quand le lien reçu par e-mail est ouvert", async () => {
    const { auth } = await renderAccount();
    await screen.findByLabelText("Adresse e-mail");
    auth?.emit(ALICE);
    expect(
      await screen.findByRole("heading", { level: 2, name: "Compte : Connecté" }),
    ).toBeInTheDocument();
  });
});

describe("premier envoi : l'accord", () => {
  it("demande avant d'envoyer, et n'envoie qu'après la réponse", async () => {
    const { user, remote } = await renderAccount({
      user: ALICE,
      seed: [workout("a"), workout("b")],
    });
    expect(
      await screen.findByRole("heading", {
        name: "Compte : Que faire des séances de cet appareil ?",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/contient déjà\s+2 séances/)).toBeInTheDocument();
    expect(remote.pushes).toBe(0);

    await user.click(screen.getByRole("button", { name: /Envoyer mes 2 séances vers ce compte/ }));
    expect(
      await screen.findByRole("heading", { level: 2, name: "Compte : Connecté" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(remote.rows.size).toBe(2));
  });

  it("« garder sur cet appareil » connecte sans rien envoyer", async () => {
    const { user, remote } = await renderAccount({ user: ALICE, seed: [workout("a")] });
    await user.click(
      await screen.findByRole("button", { name: "Les garder sur cet appareil seulement" }),
    );
    expect(
      await screen.findByRole("heading", { level: 2, name: "Compte : Connecté" }),
    ).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(remote.rows.size).toBe(0);
  });

  it("signale un appareil déjà relié à un autre compte", async () => {
    const { user, auth } = await renderAccount({ user: ALICE, seed: [workout("a")] });
    await user.click(await screen.findByRole("button", { name: /Envoyer ma séance/ }));
    await screen.findByRole("heading", { level: 2, name: "Compte : Connecté" });

    auth?.emit({ id: "22222222-2222-4222-8222-222222222222", email: "bob@exemple.fr" });
    expect(
      await screen.findByText(/cet appareil a déjà servi avec un autre compte/),
    ).toBeInTheDocument();
  });

  it("permet de se déconnecter sans répondre", async () => {
    const { user, auth } = await renderAccount({ user: ALICE, seed: [workout("a")] });
    await user.click(await screen.findByRole("button", { name: "Me déconnecter" }));
    expect(auth?.calls).toContain("signOut");
    expect(await screen.findByLabelText("Adresse e-mail")).toBeInTheDocument();
  });
});

describe("connecté", () => {
  it("montre le compte, l'état de la synchro et les actions", async () => {
    await renderAccount({ user: ALICE });
    expect(
      await screen.findByRole("heading", { level: 2, name: "Compte : Connecté" }),
    ).toBeInTheDocument();
    expect(screen.getByText("alice@exemple.fr")).toBeInTheDocument();
    expect(
      await screen.findByText(/À jour, dernière synchronisation à \d{2}:\d{2}/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Synchroniser maintenant" })).toBeEnabled();
  });

  it("« Synchroniser maintenant » envoie ce qui est en retard", async () => {
    const { user, remote, db } = await renderAccount({ user: ALICE });
    await screen.findByText(/À jour/);
    await db.workouts.put(workout("z"));
    await user.click(screen.getByRole("button", { name: "Synchroniser maintenant" }));
    await waitFor(() => expect(remote.rows.has("z")).toBe(true));
  });

  it("se déconnecter ramène à la connexion, avec un message, et garde les séances", async () => {
    const { user, repository } = await renderAccount({ user: ALICE });
    await screen.findByText(/À jour/);
    await user.click(screen.getByRole("button", { name: "Me déconnecter" }));
    expect(await screen.findByLabelText("Adresse e-mail")).toBeInTheDocument();
    expect(screen.getByText(/Tu es déconnecté/)).toBeInTheDocument();
    expect(await repository.list()).toEqual([]);
  });
});

describe("suppression du compte", () => {
  async function openSheet() {
    const context = await renderAccount({ user: ALICE });
    await screen.findByText(/À jour/);
    await context.user.click(screen.getByRole("button", { name: "Supprimer mon compte" }));
    const dialog = await screen.findByRole("dialog", { name: "Supprimer le compte ?" });
    return { ...context, dialog };
  }

  it("demande confirmation en expliquant ce qui est supprimé et ce qui est gardé", async () => {
    const { dialog } = await openSheet();
    expect(dialog).toHaveTextContent("définitivement");
    expect(dialog).toHaveTextContent("ne sont pas touchées");
  });

  it("annuler ne supprime rien", async () => {
    const { user, auth, dialog } = await openSheet();
    await user.click(within(dialog).getByRole("button", { name: "Annuler" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(auth?.calls).not.toContain("deleteAccount");
  });

  it("confirmer supprime le compte, ramène à la connexion et le dit", async () => {
    const { user, auth, dialog } = await openSheet();
    await user.click(within(dialog).getByRole("button", { name: "Supprimer définitivement" }));
    expect(await screen.findByLabelText("Adresse e-mail")).toBeInTheDocument();
    expect(auth?.calls).toContain("deleteAccount");
    expect(await screen.findByText(/Compte supprimé/)).toBeInTheDocument();
  });

  it("une suppression qui échoue le dit, garde la feuille ouverte et le compte en place", async () => {
    const { user, auth, dialog } = await openSheet();
    auth!.failWith = "offline";
    await user.click(within(dialog).getByRole("button", { name: "Supprimer définitivement" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/hors ligne/);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByLabelText("Adresse e-mail")).not.toBeInTheDocument();
  });
});

describe("annonces de la synchro", () => {
  it("annonce le passage hors ligne puis le rétablissement, une seule fois chacun", async () => {
    const { setOnline } = await renderAccount({ user: ALICE });
    await screen.findByText(/À jour/);

    setOnline(false);
    expect(
      await screen.findByText("Hors ligne : tes séances seront envoyées au retour du réseau.", {
        selector: "p.sr-only",
      }),
    ).toBeInTheDocument();

    setOnline(true);
    expect(
      await screen.findByText("Synchronisation rétablie.", { selector: "p.sr-only" }),
    ).toBeInTheDocument();
  });
});

describe("échec de synchro", () => {
  it("donne le détail technique de l'erreur, replié par défaut", async () => {
    const { user, remote } = await renderAccount({ user: ALICE });
    await screen.findByText(/À jour/);
    remote.failWith = new Error('relation "public.workouts" does not exist');
    await user.click(screen.getByRole("button", { name: "Synchroniser maintenant" }));
    const summary = await screen.findByText("Détail du dernier échec");
    expect(summary.closest("details")).not.toHaveAttribute("open");
    await user.click(summary);
    expect(screen.getByText(/relation "public.workouts" does not exist/)).toBeInTheDocument();
  });

  it("garde le détail ouvert, et le focus sur son résumé, pendant le nouvel essai", async () => {
    const { user, remote } = await renderAccount({ user: ALICE });
    await screen.findByText(/À jour/);
    remote.failWith = new Error('relation "public.workouts" does not exist');
    await user.click(screen.getByRole("button", { name: "Synchroniser maintenant" }));
    const summary = await screen.findByText("Détail du dernier échec");
    // Le prochain essai ne répond plus : on regarde l'écran pendant qu'il tourne.
    remote.pull = () => new Promise(() => {});
    await user.click(summary);
    await screen.findByText("Synchronisation en cours…");
    expect(screen.getByText("Détail du dernier échec")).toBe(summary);
    expect(summary.closest("details")).toHaveAttribute("open");
    expect(summary).toHaveFocus();
  });

  it("rend le focus au titre du compte quand le détail disparaît, à la synchro rétablie", async () => {
    const { user, remote } = await renderAccount({ user: ALICE });
    await screen.findByText(/À jour/);
    remote.failWith = new Error('relation "public.workouts" does not exist');
    await user.click(screen.getByRole("button", { name: "Synchroniser maintenant" }));
    const summary = await screen.findByText("Détail du dernier échec");
    await user.click(summary);
    expect(summary).toHaveFocus();
    remote.failWith = null;
    await screen.findByText(/À jour/);
    expect(screen.queryByText("Détail du dernier échec")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: /Connecté/ })).toHaveFocus();
  });

  it("rend le focus au titre du compte quand le détail disparaît, au passage hors ligne", async () => {
    const { user, remote, setOnline } = await renderAccount({ user: ALICE });
    await screen.findByText(/À jour/);
    remote.failWith = new Error('relation "public.workouts" does not exist');
    await user.click(screen.getByRole("button", { name: "Synchroniser maintenant" }));
    const summary = await screen.findByText("Détail du dernier échec");
    await user.click(summary);
    expect(summary).toHaveFocus();
    setOnline(false);
    await waitFor(() =>
      expect(screen.queryByText("Détail du dernier échec")).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { level: 2, name: /Connecté/ })).toHaveFocus();
  });

  it("n'affiche pas de détail quand tout va bien", async () => {
    await renderAccount({ user: ALICE });
    await screen.findByText(/À jour/);
    expect(screen.queryByText("Détail du dernier échec")).not.toBeInTheDocument();
  });
});

describe("SyncStatusLine (en-tête de la séance)", () => {
  it("n'affiche rien hors connexion : le compte est facultatif", async () => {
    await renderAccount({}, <SyncStatusLine />);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("renvoie vers les réglages avec l'état de la synchro, en texte", async () => {
    await renderAccount({ user: ALICE }, <SyncStatusLine />);
    const link = await screen.findByRole("link", {
      name: /Synchronisé|En attente|Synchronisation…/,
    });
    expect(link).toHaveAttribute("href", "/reglages");
  });

  it("appelle à agir quand l'accord pour le premier envoi est attendu", async () => {
    await renderAccount({ user: ALICE, seed: [workout("a")] }, <SyncStatusLine />);
    expect(await screen.findByRole("link", { name: /Synchro à confirmer/ })).toHaveAttribute(
      "href",
      "/reglages",
    );
  });
});

describe("connexion par mot de passe", () => {
  it("est la connexion proposée d'abord, le lien restant un second choix", async () => {
    await renderAccount({ form: "password" });
    expect(await screen.findByLabelText("Adresse e-mail")).toBeInTheDocument();
    expect(screen.getByLabelText("Mot de passe")).toHaveAttribute("type", "password");
    expect(screen.getByRole("button", { name: "Me connecter" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Créer un compte ou recevoir un lien" }),
    ).toBeInTheDocument();
  });

  it("connecte avec l'adresse et le mot de passe", async () => {
    const { user, auth } = await renderAccount({ form: "password" });
    await user.type(await screen.findByLabelText("Adresse e-mail"), " alice@exemple.fr ");
    await user.type(screen.getByLabelText("Mot de passe"), "correct horse");
    await user.click(screen.getByRole("button", { name: "Me connecter" }));
    expect(
      await screen.findByRole("heading", { level: 2, name: "Compte : Connecté" }),
    ).toBeInTheDocument();
    expect(auth?.calls).toEqual(["signInWithPassword:alice@exemple.fr"]);
  });

  it("affiche ou masque le mot de passe", async () => {
    const { user } = await renderAccount({ form: "password" });
    const field = await screen.findByLabelText("Mot de passe");
    await user.click(screen.getByRole("checkbox", { name: "Afficher le mot de passe" }));
    expect(field).toHaveAttribute("type", "text");
  });

  it("refuse les champs vides sans interroger le serveur", async () => {
    const { user, auth } = await renderAccount({ form: "password" });
    await user.click(await screen.findByRole("button", { name: "Me connecter" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("adresse e-mail valide");
    await user.type(screen.getByLabelText("Adresse e-mail"), "alice@exemple.fr");
    await user.click(screen.getByRole("button", { name: "Me connecter" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Saisis ton mot de passe");
    expect(screen.getByLabelText("Mot de passe")).toHaveFocus();
    expect(auth?.calls).toEqual([]);
  });

  it("dit « adresse ou mot de passe incorrect » sans dire lequel, et garde la saisie", async () => {
    const { user, auth } = await renderAccount({ form: "password" });
    if (auth) auth.failWith = "invalid-credentials";
    await user.type(await screen.findByLabelText("Adresse e-mail"), "alice@exemple.fr");
    await user.type(screen.getByLabelText("Mot de passe"), "mauvais");
    await user.click(screen.getByRole("button", { name: "Me connecter" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Adresse ou mot de passe incorrect");
    expect(screen.getByLabelText("Mot de passe")).toHaveValue("mauvais");
    expect(screen.getByLabelText("Mot de passe")).toHaveFocus();
  });
});

describe("définir un mot de passe", () => {
  it("invite à en définir un après la première connexion, sans bloquer le compte", async () => {
    await renderAccount({ user: ALICE });
    expect(
      await screen.findByRole("heading", { level: 2, name: "Définis un mot de passe" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Synchroniser maintenant" })).toBeInTheDocument();
  });

  it("refuse un mot de passe trop court puis deux saisies différentes", async () => {
    const { user, auth } = await renderAccount({ user: ALICE });
    await user.type(await screen.findByLabelText("Nouveau mot de passe"), "court");
    await user.click(screen.getByRole("button", { name: "Définir le mot de passe" }));
    expect(await screen.findByText(/au moins 8 caractères\./)).toHaveAttribute("role", "alert");

    await user.clear(screen.getByLabelText("Nouveau mot de passe"));
    await user.type(screen.getByLabelText("Nouveau mot de passe"), "une phrase longue");
    await user.type(screen.getByLabelText("Confirme le mot de passe"), "une autre phrase");
    await user.click(screen.getByRole("button", { name: "Définir le mot de passe" }));
    expect(await screen.findByText(/sont différents/)).toBeInTheDocument();
    expect(screen.getByLabelText("Confirme le mot de passe")).toHaveFocus();
    expect(auth?.calls).toEqual([]);
  });

  it("enregistre le mot de passe, le confirme, et ne le propose plus qu'à changer", async () => {
    const { user, auth } = await renderAccount({ user: ALICE });
    await user.type(await screen.findByLabelText("Nouveau mot de passe"), "une phrase longue");
    await user.type(screen.getByLabelText("Confirme le mot de passe"), "une phrase longue");
    await user.click(screen.getByRole("button", { name: "Définir le mot de passe" }));

    expect(await screen.findByText(/Mot de passe enregistré/)).toBeInTheDocument();
    expect(auth?.calls).toEqual(["setPassword:une phrase longue"]);
    expect(await screen.findByRole("heading", { level: 2, name: "Mot de passe" })).toBeVisible();
    expect(
      screen.getByText("Changer le mot de passe", { selector: "summary" }),
    ).toBeInTheDocument();
  });

  it("dit pourquoi un mot de passe est refusé par le service", async () => {
    const { user, auth } = await renderAccount({ user: ALICE });
    if (auth) auth.failWith = "weak-password";
    await user.type(await screen.findByLabelText("Nouveau mot de passe"), "password123");
    await user.type(screen.getByLabelText("Confirme le mot de passe"), "password123");
    await user.click(screen.getByRole("button", { name: "Définir le mot de passe" }));
    expect(await screen.findByText(/déjà divulgué/)).toHaveAttribute("role", "alert");
  });

  it("ne propose que de le changer quand il est déjà défini", async () => {
    await renderAccount({ user: { ...ALICE, hasPassword: true } });
    expect(
      await screen.findByRole("heading", { level: 2, name: "Mot de passe" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Définis un mot de passe" }),
    ).not.toBeInTheDocument();
  });
});

describe("mot de passe oublié", () => {
  it("envoie le lien, sans dire si l'adresse a un compte, et permet de revenir", async () => {
    const { user, auth } = await renderAccount({ form: "password" });
    await user.click(await screen.findByRole("button", { name: "Mot de passe oublié ?" }));
    await user.type(await screen.findByLabelText("Adresse e-mail"), "alice@exemple.fr");
    await user.click(screen.getByRole("button", { name: "Envoyer le lien de réinitialisation" }));

    const note = await screen.findByText(/Si un compte existe pour alice@exemple.fr/);
    expect(note.closest('[role="status"]')).not.toBeNull();
    expect(auth?.calls).toEqual(["requestPasswordReset:alice@exemple.fr"]);
    await user.click(screen.getByRole("button", { name: "Retour à la connexion" }));
    expect(await screen.findByLabelText("Mot de passe")).toBeInTheDocument();
  });

  it("refuse une adresse invalide sans interroger le serveur", async () => {
    const { user, auth } = await renderAccount({ form: "password" });
    await user.click(await screen.findByRole("button", { name: "Mot de passe oublié ?" }));
    await user.type(await screen.findByLabelText("Adresse e-mail"), "pas-une-adresse");
    await user.click(screen.getByRole("button", { name: "Envoyer le lien de réinitialisation" }));
    expect(await screen.findByText(/adresse e-mail valide/)).toHaveAttribute("role", "alert");
    expect(screen.getByLabelText("Adresse e-mail")).toHaveFocus();
    expect(auth?.calls).toEqual([]);
  });

  it("dit pourquoi l'envoi échoue", async () => {
    const { user, auth } = await renderAccount({ form: "password" });
    if (auth) auth.failWith = "rate-limited";
    await user.click(await screen.findByRole("button", { name: "Mot de passe oublié ?" }));
    await user.type(await screen.findByLabelText("Adresse e-mail"), "alice@exemple.fr");
    await user.click(screen.getByRole("button", { name: "Envoyer le lien de réinitialisation" }));
    expect(await screen.findByText(/limite d'envoi d'e-mails/)).toBeInTheDocument();
  });

  it("arrivé par le lien : propose de choisir un nouveau mot de passe, puis confirme", async () => {
    const auth = new FakeAuthService(ALICE);
    auth.linkResult = "recovery";
    const { user } = await renderAccount({ auth, form: "password" });
    const heading = await screen.findByRole("heading", {
      level: 2,
      name: "Choisis un nouveau mot de passe",
    });
    await waitFor(() => expect(heading).toHaveFocus());

    await user.type(screen.getByLabelText("Nouveau mot de passe"), "une phrase longue");
    await user.type(screen.getByLabelText("Confirme le mot de passe"), "une phrase longue");
    await user.click(screen.getByRole("button", { name: "Enregistrer le nouveau mot de passe" }));

    expect(await screen.findByText("Mot de passe modifié. Tu es connecté.")).toBeInTheDocument();
    // Le focus suit le contenu : la section a disparu, il va au titre de la page du compte.
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Compte : Connecté" })).toHaveFocus(),
    );
    expect(auth.calls).toEqual(["setPassword:une phrase longue"]);
    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { name: "Choisis un nouveau mot de passe" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { level: 2, name: "Mot de passe" })).toBeInTheDocument();
  });

  it("échec de la connexion Google au retour : le dit, et propose les autres façons de se connecter", async () => {
    const auth = new FakeAuthService(null);
    auth.linkResult = "sign-in-failed";
    await renderAccount({ auth, form: "password" });
    expect(await screen.findByText(/La connexion avec Google n'a pas abouti/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continuer avec Google" })).toBeInTheDocument();
    expect(screen.getByLabelText("Adresse e-mail")).toBeInTheDocument();
  });

  it("lien expiré : le dit et propose tout de suite d'en demander un nouveau", async () => {
    const auth = new FakeAuthService(null);
    auth.linkResult = "link-expired";
    await renderAccount({ auth, form: "password" });
    expect(await screen.findByText(/Ce lien a expiré ou a déjà été utilisé/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Envoyer le lien de réinitialisation" }),
    ).toBeInTheDocument();
  });
});

describe("AccountScreen : connexion avec Google", () => {
  it("propose « Continuer avec Google » avec le mot de passe comme avec le lien par e-mail", async () => {
    const { user } = await renderAccount({ form: "password" });
    expect(
      await screen.findByRole("button", { name: "Continuer avec Google" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Créer un compte ou recevoir un lien" }));
    expect(
      await screen.findByRole("button", { name: "Continuer avec Google" }),
    ).toBeInTheDocument();
  });

  it("lance la connexion Google, indique la redirection et garde le bouton occupé", async () => {
    const { user, auth } = await renderAccount({ form: "password" });
    await user.click(await screen.findByRole("button", { name: "Continuer avec Google" }));
    expect(auth?.calls).toEqual(["signInWithGoogle"]);
    // Le libellé reste le même : l'état occupé s'annonce dans la région d'état.
    const busy = screen.getByRole("button", { name: "Continuer avec Google" });
    expect(busy).toHaveAttribute("aria-disabled", "true");
    expect(await screen.findByText("Redirection vers Google…")).toHaveAttribute("role", "status");
    // Occupé : un second appui ne relance rien.
    await user.click(busy);
    expect(auth?.calls).toEqual(["signInWithGoogle"]);

    // Retour arrière depuis Google : la page restaurée du cache rend le bouton disponible.
    const restored = new Event("pageshow") as PageTransitionEvent;
    Object.defineProperty(restored, "persisted", { value: true });
    act(() => window.dispatchEvent(restored));
    await waitFor(() => expect(busy).toHaveAttribute("aria-disabled", "false"));
    expect(screen.queryByText("Redirection vers Google…")).not.toBeInTheDocument();
  });

  it("dit pourquoi la connexion Google échoue (hors ligne) et rend le bouton", async () => {
    const auth = new FakeAuthService(null);
    auth.failWith = "offline";
    const { user } = await renderAccount({ auth, form: "password" });
    await user.click(await screen.findByRole("button", { name: "Continuer avec Google" }));
    const alert = await screen.findByText(/Tu es hors ligne : cette étape demande du réseau/);
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveAttribute("id", "google-sign-in-error");
    const button = screen.getByRole("button", { name: "Continuer avec Google" });
    expect(button).toHaveAttribute("aria-disabled", "false");
  });

  it("au retour de Google, la session ouvre le compte comme une autre connexion", async () => {
    const auth = new FakeAuthService(null);
    await renderAccount({ auth, form: "password" });
    await screen.findByRole("button", { name: "Continuer avec Google" });
    // Google ramène sur la page avec une session : même chemin qu'un lien magique ouvert.
    auth.emit({ id: ALICE.id, email: ALICE.email });
    expect(
      await screen.findByRole("heading", { level: 2, name: /Connecté|Synchroniser/ }),
    ).toBeInTheDocument();
  });
});

describe("page Réglages : sections et sommaire", () => {
  /** Chaque lien du sommaire mène à un titre de section présent et focalisable. */
  function expectSummaryTargetsHeadings() {
    const summary = screen.getByRole("navigation", { name: "Sections de la page" });
    const links = within(summary).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      "Compte",
      "Alerte de fin de repos",
      "Sauvegarde",
    ]);
    for (const link of links) {
      const target = document.getElementById(link.getAttribute("href")!.slice(1));
      expect(target?.tagName, link.textContent!).toBe("H2");
      expect(target).toHaveAttribute("tabindex", "-1");
    }
  }

  it("le sommaire a sa cible dès le chargement du compte, avant que la session soit lue", async () => {
    const fixture = createAccountFixture({ user: ALICE });
    closers.push(fixture.close);
    render(
      <AccountProvider store={fixture.store}>
        <AccountScreen />
      </AccountProvider>,
    );
    expect(screen.getByText("Chargement du compte…")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Compte" })).toBeInTheDocument();
    expectSummaryTargetsHeadings();
    await screen.findByRole("heading", { level: 2, name: "Compte : Connecté" });
  });

  it("le sommaire mène aux titres, sans projet configuré", async () => {
    await renderAccount({ auth: null });
    await screen.findByRole("heading", { level: 2, name: "Compte : Synchronisation indisponible" });
    expectSummaryTargetsHeadings();
  });

  it("le sommaire mène aux titres, déconnecté", async () => {
    await renderAccount({ form: "password" });
    await screen.findByRole("heading", { level: 2, name: /Retrouve tes séances/ });
    expectSummaryTargetsHeadings();
  });

  it("le sommaire mène aux titres, connecté", async () => {
    await renderAccount({ user: ALICE });
    await screen.findByRole("heading", { level: 2, name: "Compte : Connecté" });
    expectSummaryTargetsHeadings();
  });

  it("le sommaire mène au titre de l'accord quand il est attendu", async () => {
    await renderAccount({ user: ALICE, seed: [workout("a")] });
    await screen.findByRole("heading", {
      name: "Compte : Que faire des séances de cet appareil ?",
    });
    expectSummaryTargetsHeadings();
  });

  it("range le compte, l'alerte de repos, la sauvegarde, le mot de passe, puis la suppression en dernier", async () => {
    await renderAccount({ user: ALICE });
    await screen.findByRole("heading", { level: 2, name: "Compte : Connecté" });
    const titles = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(titles).toEqual([
      "Compte : Connecté",
      "Alerte de fin de repos",
      "Sauvegarde",
      expect.stringMatching(/mot de passe/i),
      "Supprimer le compte",
    ]);
  });

  it("propose la sauvegarde même sans compte", async () => {
    await renderAccount({ auth: null });
    expect(await screen.findByRole("heading", { level: 2, name: "Sauvegarde" })).toBeVisible();
    expect(screen.getByRole("button", { name: /Exporter/ })).toBeVisible();
  });
});
