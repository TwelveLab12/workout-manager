import type { SyncState } from "@/lib/sync/sync-controller";

export type SyncTone = "ok" | "busy" | "warn" | "error";

export interface SyncLabel {
  /** Pour l'en-tête de la séance, où la place manque. */
  short: string;
  /** Pour la page des réglages, section du compte. */
  long: string;
  tone: SyncTone;
  /** Pictogramme décoratif : l'état se lit toujours dans le texte, jamais à la couleur seule. */
  glyph: string;
}

const time = (date: Date) =>
  new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }).format(date);

/**
 * Faut-il montrer le détail technique de l'erreur ? Pendant l'échec, et pendant le nouvel essai qui le
 * suit (l'erreur reste connue tant qu'une passe n'a pas réussi). Le retirer à chaque essai refermerait
 * le détail en cours de lecture et ferait perdre le focus de son résumé (WCAG 2.4.3).
 */
export function showsErrorDetail(sync: SyncState): boolean {
  return sync.status === "error" || (sync.status === "syncing" && sync.error !== null);
}

/** Ce que l'on dit de la synchro, dans les mots de l'utilisateur. */
export function describeSync(sync: SyncState): SyncLabel {
  switch (sync.status) {
    case "syncing":
      return {
        short: "Synchronisation…",
        long: "Synchronisation en cours…",
        tone: "busy",
        glyph: "⟳",
      };
    case "offline":
      return {
        short: "Hors ligne",
        long: "Hors ligne : tes séances seront envoyées au retour du réseau.",
        tone: "warn",
        glyph: "⏸",
      };
    case "error":
      return {
        short: "Synchro en échec",
        long: "La synchronisation a échoué. Nouvelle tentative automatique.",
        tone: "error",
        glyph: "⚠",
      };
    case "idle":
      return sync.lastSyncedAt
        ? {
            short: "Synchronisé",
            long: `À jour, dernière synchronisation à ${time(sync.lastSyncedAt)}.`,
            tone: "ok",
            glyph: "✓",
          }
        : {
            short: "En attente",
            long: "En attente de la première synchronisation.",
            tone: "busy",
            glyph: "⟳",
          };
  }
}
