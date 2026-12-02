"use client";

import { useState } from "react";
import type { ExerciseItem, WorkoutItem } from "@/domain/workout";
import { findFocusTarget } from "@/lib/focus";
import { scrollBehavior } from "@/lib/motion";
import { firstUnvalidatedSet, flattenSets } from "./fullscreen-session";

/**
 * Le retour de focus d'un dialogue ne fait pas défiler la page (le focus se pose sans défilement,
 * puis le verrou de défilement du dialogue se relâche) : on amène l'élément à l'écran une fois le
 * dialogue refermé. Doux seulement sans `prefers-reduced-motion: reduce`.
 */
function revealAfterClose(element: HTMLElement) {
  const behavior = scrollBehavior();
  window.setTimeout(() => element.scrollIntoView({ block: "center", behavior }), 0);
}

interface FullscreenSessionOptions {
  items: readonly WorkoutItem[];
  announce: (text: string) => void;
}

/** Entrer dans le mode « série par série » plein écran (#68), et en sortir. */
export function useFullscreenSession({ items, announce }: FullscreenSessionOptions) {
  const [open, setOpen] = useState(false);

  /** La série où mène un changement de mode : première non validée, sinon la dernière (#106). */
  const positions = flattenSets(
    items.filter((item): item is ExerciseItem => item.type === "exercise"),
  );
  const target = positions[firstUnvalidatedSet(positions)];

  function leave() {
    setOpen(false);
    if (!target) return;
    announce(
      `Série ${target.rank + 1} de ${target.exercise.exercise.name}, ${
        target.set.done ? "dernière série" : "première non validée"
      }`,
    );
  }

  /**
   * En sortant, on amène à la première série non validée (sinon la dernière) : son bouton
   * « Valider » prend le focus et la page défile jusqu'à elle ; à défaut, le bouton d'ouverture.
   */
  function getReturnFocus(): HTMLElement | null {
    const element = findFocusTarget([
      ...(target ? [`validate:${target.set.id}`] : []),
      "fullscreen",
    ]);
    if (element) revealAfterClose(element);
    return element;
  }

  return {
    open,
    /** Sans aucune série, il n'y a rien à parcourir. */
    available: positions.length > 0,
    enter: () => setOpen(true),
    leave,
    getReturnFocus,
  };
}
