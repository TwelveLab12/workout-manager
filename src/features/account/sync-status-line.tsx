"use client";

import Link from "next/link";
import { NAV_ITEMS } from "@/features/navigation/nav-items";
import { useAccount } from "./account-provider";
import { describeSync } from "./sync-label";

const TONE_CLASS = {
  ok: "text-success",
  busy: "text-muted-foreground",
  warn: "text-foreground",
  error: "text-destructive",
} as const;

/**
 * L'état de la synchro dans l'en-tête de la séance, lien vers la page des réglages. Rien tant qu'on n'est
 * pas connecté (le compte est facultatif) ; un appel à agir quand l'accord pour le premier envoi
 * est attendu, sinon la synchro ne démarrerait jamais. Invariant : toujours un lien, ou rien
 * (l'en-tête de la séance masque sa ligne sans lien).
 */
export function SyncStatusLine() {
  const { state } = useAccount();
  const link =
    "inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline-offset-2 hover:underline";

  if (state.status === "consent") {
    return (
      <Link href={NAV_ITEMS.settings.href} className={`${link} text-foreground`}>
        <span aria-hidden="true">⚠</span>
        <span className="sr-only">Compte : </span>
        Synchro à confirmer
      </Link>
    );
  }
  if (state.status !== "signed-in") return null;
  const label = describeSync(state.sync);
  return (
    <Link href={NAV_ITEMS.settings.href} className={`${link} ${TONE_CLASS[label.tone]}`}>
      <span aria-hidden="true">{label.glyph}</span>
      <span className="sr-only">Compte : </span>
      {label.short}
    </Link>
  );
}
