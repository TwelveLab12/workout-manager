"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { AuthUser } from "@/lib/auth/auth-service";
import type { SyncConsent } from "@/lib/sync/consent";
import { AccountHeadingPrefix } from "./account-heading-prefix";

interface ConsentPromptProps {
  user: AuthUser;
  localCount: number;
  otherAccount: boolean;
  onChoose: (choice: SyncConsent) => Promise<void>;
  onSignOut: () => Promise<void>;
}

/**
 * Première connexion sur un appareil qui contient déjà des séances : rien ne part vers le compte avant
 * que l'utilisateur ait répondu. Un appareil déjà relié à un autre compte est signalé.
 */
export function ConsentPrompt({
  user,
  localCount,
  otherAccount,
  onChoose,
  onSignOut,
}: ConsentPromptProps) {
  const [busy, setBusy] = useState(false);
  const plural = localCount > 1;

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="consent-title" className="flex flex-col gap-3">
      <h2
        id="consent-title"
        tabIndex={-1}
        data-account-focus
        className="font-heading text-xl font-bold outline-offset-4"
      >
        <AccountHeadingPrefix />
        Que faire des séances de cet appareil ?
      </h2>
      <p>
        Tu es connecté avec <strong>{user.email ?? "ce compte"}</strong>. Cet appareil contient déjà{" "}
        {localCount} séance{plural ? "s" : ""}.
      </p>
      {otherAccount && (
        <p className="rounded-xl border border-border bg-card p-3 font-semibold">
          Attention : cet appareil a déjà servi avec un autre compte. Si tu les envoies, ces séances
          s&apos;ajouteront à celles de ce compte-ci.
        </p>
      )}
      <div className="flex flex-col gap-2">
        <Button
          aria-disabled={busy}
          aria-describedby="consent-help"
          className="h-auto min-h-12 bg-primary py-2 text-base font-semibold whitespace-normal text-primary-foreground aria-disabled:pointer-events-none aria-disabled:opacity-50"
          onClick={() => void run(() => onChoose("send"))}
        >
          Envoyer {plural ? `mes ${localCount} séances` : "ma séance"} vers ce compte
        </Button>
        <Button
          variant="outline"
          aria-disabled={busy}
          aria-describedby="consent-help"
          className="h-auto min-h-12 py-2 text-base font-semibold whitespace-normal aria-disabled:pointer-events-none aria-disabled:opacity-50"
          onClick={() => void run(() => onChoose("keep"))}
        >
          Les garder sur cet appareil seulement
        </Button>
        <p id="consent-help" className="text-sm text-muted-foreground">
          Si tu les gardes ici, elles ne sont envoyées que si tu les modifies ensuite. Les nouvelles
          séances sont toujours synchronisées.
        </p>
      </div>
      <Button
        variant="ghost"
        aria-disabled={busy}
        className="h-12 self-start text-base underline aria-disabled:pointer-events-none aria-disabled:opacity-50"
        onClick={() => void run(onSignOut)}
      >
        Me déconnecter
      </Button>
    </section>
  );
}
