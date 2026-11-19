import { Maximize2 } from "lucide-react";

interface BottomBarProps {
  onAddExercise: () => void;
  onAddRest: () => void;
  /** Ouvre le mode « série par série » ; absent tant qu'il n'y a aucune série (ou sur un modèle). */
  onFullscreen?: () => void;
}

/** Actions principales en bas d'écran, à portée du pouce. */
export function BottomBar({ onAddExercise, onAddRest, onFullscreen }: BottomBarProps) {
  const secondary =
    "bg-card border-border hover:bg-secondary inline-flex h-13 items-center justify-center rounded-xl border px-4 font-semibold";
  return (
    <section
      aria-label="Actions de la séance"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))]"
    >
      <div
        className={`mx-auto grid max-w-md gap-2 ${onFullscreen ? "grid-cols-[1.4fr_1fr_3rem]" : "grid-cols-[2fr_1fr]"}`}
      >
        <button
          type="button"
          onClick={onAddExercise}
          data-focus="add-exercise"
          className="inline-flex h-13 items-center justify-center rounded-xl bg-primary text-lg font-semibold text-primary-foreground"
        >
          + Exercice
        </button>
        <button type="button" onClick={onAddRest} data-focus="add-rest" className={secondary}>
          + Repos
        </button>
        {onFullscreen && (
          // Même icône « agrandir » à l'entrée que « réduire » à la sortie : le nom, lui, est constant.
          <button
            type="button"
            onClick={onFullscreen}
            data-focus="fullscreen"
            aria-label="Mode série par série"
            // Bouton icône seul : bordure à 3:1 (`border-input`) pour que sa limite se voie (WCAG 1.4.11).
            className="grid h-13 place-items-center rounded-xl border border-input bg-card hover:bg-secondary"
          >
            <Maximize2 size={22} aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}

/** En mode « Réorganiser », la barre du bas ne propose que d'en sortir, à portée du pouce. */
export function ReorderBar({ onDone }: { onDone: () => void }) {
  return (
    <section
      aria-label="Réorganisation"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto max-w-md">
        <button
          type="button"
          onClick={onDone}
          data-focus="reorder-done"
          className="inline-flex h-13 w-full items-center justify-center rounded-xl bg-primary text-lg font-semibold text-primary-foreground"
        >
          Terminer la réorganisation
        </button>
      </div>
    </section>
  );
}
