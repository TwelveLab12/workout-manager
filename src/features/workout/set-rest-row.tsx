import { useRef } from "react";
import { cn } from "cn";
import { formatClock } from "@/lib/format";
import type { RestTimerControls } from "./use-session-timer";

interface SetRestRowProps extends Pick<
  RestTimerControls,
  "remaining" | "paused" | "onPause" | "onResume" | "onReset"
> {
  /** Identifiant du chrono : celui de la série, ou de la pause entre exercices (`RestItem`). */
  setId: string;
  /** Numéro (à partir de 1) de la série après laquelle on se repose. */
  setNumber: number;
  /**
   * Pour la pause entre exercices : complète les noms (« avant l'exercice suivant ») à la place
   * de « après la série n ».
   */
  where?: string;
  durationSec: number;
  /** Ce repos est en cours, ou en pause : `remaining` n'est lu que dans ce cas. */
  running: boolean;
  onStart: () => void;
}

/**
 * Pause qui suit une série, visible que la série soit validée ou non : lancer (ou reprendre, ou
 * mettre en pause) d'un geste, et revenir à la durée pleine. Le nom du bouton reste constant, son
 * état passe par `aria-pressed` (une valeur lue une fois, pas un libellé qui change sous le doigt).
 */
export function SetRestRow({
  setId,
  setNumber,
  where = `après la série ${setNumber}`,
  durationSec,
  running,
  paused,
  remaining,
  onStart,
  onPause,
  onResume,
  onReset,
}: SetRestRowProps) {
  // Une fois le repos réinitialisé, le focus passe au bouton du chrono, prêt à relancer.
  const toggleButton = useRef<HTMLButtonElement>(null);
  const idle = !running;
  const ticking = running && !paused;
  const toggle = idle ? onStart : ticking ? onPause : onResume;
  return (
    <div
      role="group"
      aria-label={`Repos ${where}`}
      className={cn(
        "flex items-center gap-2 rounded-xl border py-1 pr-1 pl-3",
        idle ? "border-border bg-card" : "border-primary bg-accent",
      )}
    >
      <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        Repos
      </span>
      {/* `accent-foreground` : la paire `primary`/`accent` reste sous 4,5:1 en thème sombre. */}
      <b
        className={cn(
          "flex-1 font-heading text-2xl font-semibold tabular-nums",
          !idle && "text-accent-foreground",
        )}
      >
        {formatClock(idle ? durationSec : remaining)}
      </b>
      <span className="text-xs font-semibold text-muted-foreground">
        {running ? (paused ? "En pause" : "En cours") : ""}
      </span>
      <button
        type="button"
        ref={toggleButton}
        onClick={toggle}
        aria-pressed={ticking}
        aria-label={`Chrono du repos ${where}`}
        data-focus={`set-rest:${setId}`}
        className="grid size-11 place-items-center rounded-full bg-primary text-primary-foreground"
      >
        {ticking ? <PauseIcon /> : <PlayIcon />}
      </button>
      {/* `aria-disabled` et non `disabled` : le repos peut finir seul pendant que ce bouton a le focus,
          qui tomberait sur <body> (WCAG 2.4.3). À l'arrêt, il reste hors de la tabulation. Ce sont ses
          couleurs qui pâlissent, pas son opacité : elle affaiblirait aussi l'anneau de focus. Le
          contraste élevé de Windows remplace ces couleurs, d'où `GrayText`. */}
      <button
        type="button"
        onClick={() => {
          if (idle) return;
          onReset();
          toggleButton.current?.focus();
        }}
        aria-disabled={idle}
        tabIndex={idle ? -1 : undefined}
        aria-label={`Réinitialiser le repos ${where}`}
        className="grid size-11 place-items-center rounded-full border border-input bg-card text-foreground not-aria-disabled:hover:bg-secondary aria-disabled:border-input/50 aria-disabled:bg-card/50 aria-disabled:text-foreground/50 forced-colors:aria-disabled:border-[GrayText] forced-colors:aria-disabled:text-[GrayText]"
      >
        <ResetIcon />
      </button>
    </div>
  );
}

export function PlayIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
    </svg>
  );
}

export function PauseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  );
}

function ResetIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </svg>
  );
}
