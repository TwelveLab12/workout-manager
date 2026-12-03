import Link from "next/link";
import { NAV_ITEMS } from "@/features/navigation/nav-items";

interface SessionEndedProps {
  /** Séance passée, ouverte depuis l'historique : elle y retourne, au lieu d'en démarrer une autre. */
  past: boolean;
  onResume: () => void;
  onNewSession: () => void;
}

/** Ce qui remplace les commandes d'une séance terminée. Elle reçoit le focus de « Terminer ». */
export function SessionEnded({ past, onResume, onNewSession }: SessionEndedProps) {
  return (
    <section
      aria-label="Séance terminée"
      tabIndex={-1}
      data-focus="session-ended"
      className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3.5 outline-none focus-visible:border-ring focus-visible:ring-2"
    >
      <p className="font-heading text-xl font-bold">Séance terminée</p>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onResume}
          className="h-12 rounded-xl border border-border bg-card font-semibold hover:bg-secondary"
        >
          Reprendre
        </button>
        {past ? (
          <Link
            href={NAV_ITEMS.history.href}
            className="inline-flex h-12 items-center justify-center rounded-xl bg-primary font-semibold text-primary-foreground"
          >
            Historique
          </Link>
        ) : (
          <button
            type="button"
            onClick={onNewSession}
            className="h-12 rounded-xl bg-primary font-semibold text-primary-foreground"
          >
            Nouvelle séance
          </button>
        )}
      </div>
      {!past && (
        <Link href={NAV_ITEMS.history.href} className="font-semibold text-primary underline">
          Voir l&apos;historique
        </Link>
      )}
    </section>
  );
}
