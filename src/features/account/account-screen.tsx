"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConsentPrompt } from "./consent-prompt";
import { DeleteAccountSheet } from "./delete-account-sheet";
import { SignInForm } from "./sign-in-form";
import { useAccount } from "./account-provider";
import { describeSync } from "./sync-label";
import type { AccountState } from "./account-store";

const TONE_CLASS = {
  ok: "text-success",
  busy: "text-muted-foreground",
  warn: "text-foreground",
  error: "text-destructive",
} as const;

/** Page du compte : connexion facultative, état de la synchro, déconnexion et suppression. */
export function AccountScreen() {
  const { state, store } = useAccount();
  const [notice, setNotice] = useState("");
  const [deleting, setDeleting] = useState(false);

  return (
    <>
      <header className="mx-auto flex w-full max-w-md items-center justify-between gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2">
        <h1 className="font-heading text-2xl font-bold tracking-wide uppercase">Compte</h1>
        <Link
          href="/"
          className="border-border bg-card hover:bg-secondary inline-flex h-12 items-center rounded-xl border px-4 font-semibold"
        >
          Séance du jour
        </Link>
      </header>
      <main id="contenu" className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pb-10">
        <div role="status" className="font-semibold empty:hidden">
          {notice}
        </div>
        {renderState(state)}
      </main>
    </>
  );

  function renderState(current: AccountState) {
    switch (current.status) {
      case "loading":
        return <p className="text-muted-foreground">Chargement du compte…</p>;

      case "unavailable":
        return (
          <section aria-labelledby="account-title" className="flex flex-col gap-3">
            <h2 id="account-title" className="font-heading text-xl font-bold">
              Synchronisation indisponible
            </h2>
            <p>
              Cette installation n&apos;est pas reliée à un service en ligne. Tes séances sont
              enregistrées sur cet appareil, et tu peux en garder une copie depuis{" "}
              <Link
                href="/historique#sauvegarde-titre"
                className="text-primary font-semibold underline"
              >
                la sauvegarde de l&apos;historique
              </Link>
              .
            </p>
          </section>
        );

      case "signed-out":
        return (
          <section aria-labelledby="account-title" className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <h2 id="account-title" className="font-heading text-xl font-bold">
                Retrouve tes séances sur tous tes appareils
              </h2>
              <p>
                Le compte est facultatif : sans lui, tout fonctionne comme avant, sur cet appareil.
                Avec lui, tes séances sont synchronisées, même saisies hors ligne.
              </p>
            </div>
            <SignInForm onSend={(email) => store!.signInWithEmail(email)} />
          </section>
        );

      case "consent":
        return (
          <ConsentPrompt
            user={current.user}
            localCount={current.localCount}
            otherAccount={current.otherAccount}
            onChoose={(choice) => store!.chooseConsent(choice)}
            onSignOut={() => store!.signOut()}
          />
        );

      case "signed-in": {
        const label = describeSync(current.sync);
        return (
          <>
            <section aria-labelledby="account-title" className="flex flex-col gap-3">
              <h2 id="account-title" className="font-heading text-xl font-bold">
                Connecté
              </h2>
              <p>
                Compte : <strong>{current.user.email ?? "sans adresse e-mail"}</strong>
              </p>
              <p className={`flex items-start gap-2 font-semibold ${TONE_CLASS[label.tone]}`}>
                <span aria-hidden="true">{label.glyph}</span>
                <span>{label.long}</span>
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  className="h-12 text-base"
                  disabled={current.sync.status === "syncing" || current.sync.status === "offline"}
                  onClick={() => store!.syncNow()}
                >
                  Synchroniser maintenant
                </Button>
                <Button
                  variant="outline"
                  className="h-12 text-base"
                  onClick={() =>
                    void store!
                      .signOut()
                      .then(() =>
                        setNotice("Tu es déconnecté. Tes séances restent sur cet appareil."),
                      )
                  }
                >
                  Me déconnecter
                </Button>
              </div>
            </section>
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
                variant="outline"
                className="border-destructive text-destructive h-12 text-base font-semibold"
                onClick={() => setDeleting(true)}
              >
                Supprimer mon compte
              </Button>
            </section>
            <DeleteAccountSheet
              open={deleting}
              onOpenChange={setDeleting}
              onConfirm={async () => {
                await store!.deleteAccount();
                setNotice("Compte supprimé. Les séances de cet appareil sont conservées.");
              }}
            />
          </>
        );
      }
    }
  }
}
