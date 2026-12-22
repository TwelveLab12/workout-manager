import type { Ref } from "react";
import { formatClock } from "@/lib/format";
import { PauseIcon, PlayIcon } from "./set-rest-row";
import type { RestTimerControls } from "./use-session-timer";

interface TimerBannerProps extends Pick<
  RestTimerControls,
  "remaining" | "paused" | "onPause" | "onResume" | "onStop"
> {
  ref?: Ref<HTMLElement>;
}

/**
 * Chrono de pause actif, collé en haut de l'écran pour rester visible quel que soit le défilement.
 * Le temps est un `role="timer"` (non annoncé à chaque seconde) ; « Repos terminé », « en pause »,
 * « repris » passent par la région `status` de l'écran. Le focus n'est jamais masqué par le
 * bandeau : `scroll-padding-top` de `globals.css` le réserve (WCAG 2.4.11).
 */
export function TimerBanner({
  ref,
  remaining,
  paused,
  onPause,
  onResume,
  onStop,
}: TimerBannerProps) {
  return (
    <section
      ref={ref}
      aria-label="Chrono de repos"
      className="sticky top-0 z-20 border-b-2 border-primary bg-accent px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2"
    >
      <div className="mx-auto flex w-full max-w-md flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-xs font-semibold tracking-wider text-accent-foreground uppercase">
          Repos
        </span>
        <b
          role="timer"
          aria-label="Temps de repos restant"
          className="flex-1 font-heading text-2xl font-semibold tracking-wide text-accent-foreground tabular-nums"
        >
          {formatClock(remaining)}
        </b>
        {paused && <span className="text-sm font-semibold text-accent-foreground">En pause</span>}
        <button
          type="button"
          onClick={paused ? onResume : onPause}
          aria-pressed={paused}
          className="min-h-11 min-w-11 rounded-full border border-border bg-card px-3.5 font-semibold"
        >
          {/* Libellé constant : l'état passe par aria-pressed. */}
          <span className="sr-only">Pause du chrono</span>
          {paused ? <PlayIcon /> : <PauseIcon />}
        </button>
        <button
          type="button"
          onClick={onStop}
          className="min-h-11 rounded-full bg-primary px-3.5 font-semibold text-primary-foreground"
        >
          Arrêter <span className="sr-only">le chrono</span>
        </button>
      </div>
    </section>
  );
}
