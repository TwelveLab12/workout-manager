interface BottomBarProps {
  onAddExercise: () => void;
  onAddRest: () => void;
  onMore: () => void;
}

/** Actions principales en bas d'écran, à portée du pouce. */
export function BottomBar({ onAddExercise, onAddRest, onMore }: BottomBarProps) {
  const secondary =
    "bg-card border-border hover:bg-secondary inline-flex h-13 items-center justify-center rounded-xl border px-4 font-semibold";
  return (
    <section
      aria-label="Actions de la séance"
      className="bg-background border-border fixed inset-x-0 bottom-0 z-20 border-t px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto grid max-w-md grid-cols-[1fr_auto_auto] gap-2">
        <button
          type="button"
          onClick={onAddExercise}
          data-focus="add-exercise"
          className="bg-primary text-primary-foreground inline-flex h-13 items-center justify-center rounded-xl text-lg font-semibold"
        >
          + Exercice
        </button>
        <button type="button" onClick={onAddRest} data-focus="add-rest" className={secondary}>
          + Repos
        </button>
        <button type="button" onClick={onMore} aria-label="Plus d'actions" className={secondary}>
          <span aria-hidden="true">⋯</span>
        </button>
      </div>
    </section>
  );
}
