"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { focusWhenReady } from "@/lib/focus";
import { Button } from "@/components/ui/button";
import { NAV_ITEMS } from "@/features/navigation/nav-items";
import { PageHeader } from "@/features/navigation/page-header";
import { SectionNav } from "@/features/navigation/section-nav";
import { BackupActions } from "@/features/backup/backup-actions";
import { AlertSettings } from "@/features/preferences/alert-settings";
import { getWorkoutRepository } from "@/lib/repositories/get-workout-repository";
import type { WorkoutRepository } from "@/lib/repositories/workout-repository";
import { AccountHeadingPrefix } from "./account-heading-prefix";
import { authErrorMessage } from "./auth-error-message";
import { ConsentPrompt } from "./consent-prompt";
import { DeleteAccountSheet } from "./delete-account-sheet";
import { ForgotPasswordForm } from "./forgot-password-form";
import { PasswordSignInForm } from "./password-sign-in-form";
import { SetPasswordSection } from "./set-password-section";
import { SignInForm } from "./sign-in-form";
import { useAccount } from "./account-provider";
import { describeSync, showsErrorDetail } from "./sync-label";
import type { AccountState } from "./account-store";

const TONE_CLASS = {
  ok: "text-success",
  busy: "text-muted-foreground",
  warn: "text-foreground",
  error: "text-destructive",
} as const;

/**
 * Page Réglages (ADR 0042) : le compte (connexion facultative, état de la synchro, déconnexion,
 * suppression), puis les réglages de l'appareil et la sauvegarde, annoncés par un sommaire.
 */
export function AccountScreen({
  repository = getWorkoutRepository(),
}: {
  repository?: WorkoutRepository;
}) {
  const { state, store } = useAccount();
  const [notice, setNotice] = useState("");
  const [deleting, setDeleting] = useState(false);
  // Une action de l'utilisateur change le contenu de la page : le focus va au titre de la nouvelle section
  // (l'élément qui l'avait vient de disparaître).
  const moveFocus = useRef(false);
  useEffect(() => {
    if (!moveFocus.current) return;
    const heading = document.querySelector<HTMLElement>("[data-account-focus]");
    if (heading) {
      heading.focus();
      moveFocus.current = false;
    }
  }, [state]);
  // Le message de fin d'action ne concerne que l'écran de connexion qui suit.
  const [recoveryNotice, setRecoveryNotice] = useState("");

  const visibleNotice =
    state.status === "signed-out"
      ? state.notice === "link-expired"
        ? "Ce lien a expiré ou a déjà été utilisé. Demande-en un nouveau avec « Mot de passe oublié ? »."
        : state.notice === "sign-in-failed"
          ? "La connexion avec Google n'a pas abouti. Réessaie, ou connecte-toi avec un lien ou un mot de passe."
          : notice
      : recoveryNotice;

  // Les sections, dans l'ordre de la page. Le titre du compte dépend de son état : celui de l'accord
  // attendu remplace « Connecté ».
  const sections = [
    { id: state.status === "consent" ? "consent-title" : "account-title", label: "Compte" },
    { id: "alert-title", label: "Alerte de fin de repos" },
    { id: "sauvegarde-titre", label: "Sauvegarde" },
  ];

  return (
    <>
      <PageHeader title={NAV_ITEMS.settings.label} />
      <main id="contenu" className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-10">
        <SectionNav sections={sections} />
        {/* Toujours présente : une région d'état qui apparaît en même temps que son texte est annoncée de façon peu fiable. */}
        <div role="status" className="font-semibold not-empty:mb-6">
          {visibleNotice}
        </div>
        <div className="flex flex-col gap-6">
          {(state.status === "signed-in" || state.status === "consent") && state.recovery && (
            <SetPasswordSection
              recovery
              hasPassword={false}
              email={state.user.email}
              onSet={async (password) => {
                // La section disparaît au succès : le focus va au titre de ce qui reste (comme les autres actions).
                moveFocus.current = true;
                try {
                  await store!.setPassword(password);
                } catch (error) {
                  moveFocus.current = false;
                  throw error;
                }
                setRecoveryNotice("Mot de passe modifié. Tu es connecté.");
              }}
            />
          )}
          {renderState(state)}
          <AlertSettings />
          <BackupActions repository={repository} />
          {renderAfter(state)}
        </div>
      </main>
    </>
  );

  function renderState(current: AccountState) {
    switch (current.status) {
      case "loading":
        // Le titre existe dès le chargement : le lien « Compte » du sommaire a toujours sa cible.
        return (
          <section aria-labelledby="account-title" className="flex flex-col gap-3">
            <h2
              id="account-title"
              tabIndex={-1}
              className="font-heading text-xl font-bold outline-offset-4"
            >
              Compte
            </h2>
            <p role="status" className="text-muted-foreground">
              Chargement du compte…
            </p>
          </section>
        );

      case "unavailable":
        return (
          <section aria-labelledby="account-title" className="flex flex-col gap-3">
            <h2
              id="account-title"
              tabIndex={-1}
              className="font-heading text-xl font-bold outline-offset-4"
            >
              <AccountHeadingPrefix />
              Synchronisation indisponible
            </h2>
            <p>
              Cette installation n&apos;est pas reliée à un service en ligne. Tes séances sont
              enregistrées sur cet appareil, et tu peux en garder une copie depuis{" "}
              <Link
                href="#sauvegarde-titre"
                onClick={() => focusWhenReady(() => document.getElementById("sauvegarde-titre"))}
                className="text-primary font-semibold underline"
              >
                la sauvegarde ci-dessous
              </Link>
              .
            </p>
          </section>
        );

      case "signed-out":
        return (
          <section aria-labelledby="account-title" className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <h2
                id="account-title"
                tabIndex={-1}
                data-account-focus
                className="font-heading text-xl font-bold outline-offset-4"
              >
                <AccountHeadingPrefix />
                Retrouve tes séances sur tous tes appareils
              </h2>
              <p>
                Le compte est facultatif : sans lui, tout fonctionne comme avant, sur cet appareil.
                Avec lui, tes séances sont synchronisées, même saisies hors ligne.
              </p>
            </div>
            <SignedOutForms
              expiredLink={current.notice === "link-expired"}
              onForgot={(email) => store!.requestPasswordReset(email)}
              onSignIn={(email, password) => store!.signInWithPassword(email, password)}
              onSendLink={(email) => store!.signInWithEmail(email)}
              onGoogle={() => store!.signInWithGoogle()}
            />
          </section>
        );

      case "consent":
        return (
          <ConsentPrompt
            user={current.user}
            localCount={current.localCount}
            otherAccount={current.otherAccount}
            onChoose={(choice) => {
              moveFocus.current = true;
              return store!.chooseConsent(choice);
            }}
            onSignOut={() => {
              moveFocus.current = true;
              return store!.signOut();
            }}
          />
        );

      case "signed-in": {
        const label = describeSync(current.sync);
        const syncBusy = current.sync.status === "syncing" || current.sync.status === "offline";
        return (
          <>
            <section aria-labelledby="account-title" className="flex flex-col gap-3">
              <h2
                id="account-title"
                tabIndex={-1}
                data-account-focus
                className="font-heading text-xl font-bold outline-offset-4"
              >
                <AccountHeadingPrefix />
                Connecté
              </h2>
              <p>
                Compte : <strong>{current.user.email ?? "sans adresse e-mail"}</strong>
              </p>
              {/* Région d'état : on lit ici le résultat d'un « Synchroniser maintenant » (le fournisseur se tait sur cette page). */}
              <p
                aria-live="polite"
                className={`flex items-start gap-2 font-semibold ${TONE_CLASS[label.tone]}`}
              >
                <span aria-hidden="true">{label.glyph}</span>
                <span>{label.long}</span>
              </p>
              {showsErrorDetail(current.sync) && <SyncErrorDetail error={current.sync.error} />}
              <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                <Button
                  variant="outline"
                  // aria-disabled et non disabled : le bouton garde le focus pendant la passe.
                  aria-disabled={syncBusy}
                  className="h-auto min-h-12 py-2 text-base whitespace-normal aria-disabled:pointer-events-none aria-disabled:opacity-50"
                  onClick={() => {
                    if (!syncBusy) store!.syncNow();
                  }}
                >
                  Synchroniser maintenant
                </Button>
                <Button
                  variant="outline"
                  className="h-auto min-h-12 py-2 text-base whitespace-normal"
                  onClick={() => {
                    moveFocus.current = true;
                    // Le message de fin de réinitialisation ne survit pas à une déconnexion.
                    setRecoveryNotice("");
                    void store!
                      .signOut()
                      .then(() =>
                        setNotice("Tu es déconnecté. Tes séances restent sur cet appareil."),
                      )
                      .catch(() => {
                        moveFocus.current = false;
                      });
                  }}
                >
                  Me déconnecter
                </Button>
              </div>
            </section>
          </>
        );
      }
    }
  }

  /**
   * Après les réglages de l'appareil et la sauvegarde : le mot de passe, puis la suppression du
   * compte, **en dernier** (l'action destructive ne sépare jamais les réglages).
   */
  function renderAfter(current: AccountState) {
    if (current.status !== "signed-in") return null;
    return (
      <>
        {/* Pendant la réinitialisation, la section de tête s'en charge : un seul formulaire (identifiants uniques). */}
        {!current.recovery && (
          <SetPasswordSection
            hasPassword={current.user.hasPassword === true}
            email={current.user.email}
            onSet={(password) => store!.setPassword(password)}
          />
        )}
        <section
          aria-labelledby="danger-title"
          className="border-destructive flex flex-col gap-3 rounded-2xl border p-3.5"
        >
          <h2 id="danger-title" className="font-heading text-xl font-bold">
            Supprimer le compte
          </h2>
          <p className="text-sm">
            Supprime ton compte et toutes tes séances en ligne. Les séances de cet appareil sont
            conservées.
          </p>
          <Button
            id="delete-account-trigger"
            variant="outline"
            className="border-destructive text-destructive h-auto min-h-12 py-2 text-base font-semibold whitespace-normal"
            onClick={() => setDeleting(true)}
          >
            Supprimer mon compte
          </Button>
        </section>
        <DeleteAccountSheet
          open={deleting}
          onOpenChange={setDeleting}
          onConfirm={async () => {
            moveFocus.current = true;
            try {
              await store!.deleteAccount();
            } catch (error) {
              moveFocus.current = false;
              throw error;
            }
            setNotice("Compte supprimé. Les séances de cet appareil sont conservées.");
          }}
        />
      </>
    );
  }
}

/**
 * Le détail de l'échec de synchro, replié par défaut. Il disparaît quand une passe réussit ou que le
 * réseau tombe : s'il tenait le focus, on le rend au titre du compte plutôt que de le laisser tomber
 * sur le corps de la page (WCAG 2.4.3).
 */
function SyncErrorDetail({ error }: { error: unknown }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useLayoutEffect(() => {
    const details = ref.current;
    // Ce nettoyage passe avant le retrait du nœud : le focus y est encore.
    return () => {
      if (details?.contains(document.activeElement)) {
        document.getElementById("account-title")?.focus();
      }
    };
  }, []);
  return (
    <details ref={ref} className="text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
        Détail du dernier échec
      </summary>
      <p lang="en" className="text-muted-foreground mt-2 break-words">
        {technicalDetail(error)}
      </p>
    </details>
  );
}

/** Le message de l'erreur de synchro, pour qu'un échec puisse se diagnostiquer (ex. table absente). */
function technicalDetail(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return typeof error === "string" && error ? error : "Aucun détail fourni par le service.";
}

/** Le « G » de Google en couleurs d'origine (marque), purement décoratif : le nom du bouton porte le sens. */
function GoogleLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

/**
 * Connexion avec Google, en tête des formulaires. En cas de succès, le navigateur part chez Google et
 * revient sur cette page connecté ; la rubrique reste donc « en cours » sans changer d'état. L'échec
 * (hors ligne, fournisseur indisponible) est annoncé sous le bouton, qui garde le focus.
 */
function GoogleSignIn({ onSignIn }: { onSignIn: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Retour arrière depuis la page de Google : le navigateur restaure la page telle qu'elle était, bouton
  // occupé compris. Sans ceci, il resterait inerte jusqu'au rechargement.
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) setBusy(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);
  async function start() {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await onSignIn();
    } catch (failure) {
      setError(authErrorMessage(failure));
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="outline"
        aria-disabled={busy}
        aria-describedby={error ? "google-sign-in-error" : undefined}
        onClick={() => void start()}
        className="h-auto min-h-12 gap-3 py-2 text-base font-semibold whitespace-normal aria-disabled:pointer-events-none aria-disabled:opacity-50"
      >
        <GoogleLogo />
        Continuer avec Google
      </Button>
      {/* Libellé du bouton constant : l'état occupé se lit ici, dans une région d'état toujours présente. */}
      <p role="status" className="sr-only">
        {busy ? "Redirection vers Google…" : ""}
      </p>
      {error && (
        <p
          id="google-sign-in-error"
          role="alert"
          className="text-destructive text-sm font-semibold"
        >
          {error}
        </p>
      )}
      <p className="text-muted-foreground text-center text-sm" aria-hidden="true">
        ou
      </p>
    </div>
  );
}

/**
 * Connexion : par mot de passe d'abord (ADR 0018) ; le lien par e-mail sert à créer le compte et de repli
 * pour un compte sans mot de passe. Le focus suit le changement de formulaire.
 */
function SignedOutForms({
  onSignIn,
  onSendLink,
  onForgot,
  onGoogle,
  expiredLink,
}: {
  onSignIn: (email: string, password: string) => Promise<void>;
  /** Redirige vers Google (la page quitte l'application en cas de succès). */
  onGoogle: () => Promise<void>;
  onSendLink: (email: string) => Promise<void>;
  onForgot: (email: string) => Promise<void>;
  /** Le lien ouvert ne marche plus : on propose tout de suite d'en demander un nouveau. */
  expiredLink: boolean;
}) {
  const [mode, setMode] = useState<"password" | "link" | "forgot">(
    expiredLink ? "forgot" : "password",
  );
  const switched = useRef(false);
  useEffect(() => {
    if (!switched.current) return;
    const id = { password: "login-email", link: "account-email", forgot: "forgot-email" }[mode];
    document.getElementById(id)?.focus();
  }, [mode]);
  function switchTo(next: "password" | "link" | "forgot") {
    switched.current = true;
    setMode(next);
  }

  if (mode === "forgot") {
    return <ForgotPasswordForm onSend={onForgot} onBack={() => switchTo("password")} />;
  }
  return mode === "password" ? (
    <>
      <GoogleSignIn onSignIn={onGoogle} />
      <PasswordSignInForm onSignIn={onSignIn} onForgot={() => switchTo("forgot")} />
      <div className="border-border flex flex-col gap-3 border-t pt-4">
        <p>Première visite, ou pas encore de mot de passe ?</p>
        <Button
          variant="outline"
          className="h-auto min-h-12 py-2 text-base whitespace-normal"
          onClick={() => switchTo("link")}
        >
          Créer un compte ou recevoir un lien
        </Button>
      </div>
    </>
  ) : (
    <>
      <GoogleSignIn onSignIn={onGoogle} />
      <SignInForm onSend={onSendLink} />
      <div className="border-border flex flex-col gap-3 border-t pt-4">
        <p>Tu as déjà un mot de passe ?</p>
        <Button
          variant="outline"
          className="h-auto min-h-12 py-2 text-base whitespace-normal"
          onClick={() => switchTo("password")}
        >
          Me connecter avec mon mot de passe
        </Button>
      </div>
    </>
  );
}
