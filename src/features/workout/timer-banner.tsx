import { formatClock } from "@/lib/format";
import { PauseIcon, PlayIcon } from "./set-rest-row";

interface TimerBannerProps {
  /** Secondes restantes du chrono actif. */
  remaining: number;
  paused: boolean;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
}

/**
 * Chrono de pause actif, collé en haut de l'écran pour rester visible quel que soit le défilement.
 * Le temps est un `role="timer"` (non annoncé à chaque seconde) ; « Repos terminé », « en pause »,
 * « repris » passent par la région `status` de l'écran. Le focus n'est jamais masqué par le
 * bandeau : `scroll-padding-top` de `globals.css` le réserve (WCAG 2.4.11).
 */
export function TimerBanner({ remaining, paused, onPause, onResume, onStop }: TimerBannerProps) {
  return (
    <section
      aria-label="Chrono de repos"
      className="bg-accent border-primary sticky top-0 z-20 border-b-2 px-4 pt-[max(0.25rem,env(safe-area-inset-top))] pb-1"
    >
      <div className="mx-auto flex w-full max-w-md flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-accent-foreground text-xs font-semibold tracking-wider uppercase">
          Repos
        </span>
        <b
          role="timer"
          aria-label="Temps de repos restant"
          className="font-heading text-accent-foreground flex-1 text-2xl font-semibold tracking-wide tabular-nums"
        >
          {formatClock(remaining)}
        </b>
        {paused && <span className="text-accent-foreground text-sm font-semibold">En pause</span>}
        <button
          type="button"
          onClick={paused ? onResume : onPause}
          aria-pressed={paused}
          className="bg-card border-border min-h-11 min-w-11 rounded-full border px-3.5 font-semibold"
        >
          {/* Libellé constant : l'état passe par aria-pressed. */}
          <span className="sr-only">Pause du chrono</span>
          {paused ? <PlayIcon /> : <PauseIcon />}
        </button>
        <button
          type="button"
          onClick={onStop}
          className="bg-primary text-primary-foreground min-h-11 rounded-full px-3.5 font-semibold"
        >
          Arrêter <span className="sr-only">le chrono</span>
        </button>
      </div>
    </section>
  );
}
