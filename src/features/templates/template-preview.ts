import { countItemsSets, countSets } from "@/domain/set-count";
import type { Workout } from "@/domain/workout";

/** Jusqu'à ce nombre d'exercices, la carte d'une routine les affiche tous (ADR 0044). */
export const PREVIEW_ALL_UP_TO = 5;
/**
 * Au-delà, les premiers seulement, puis « + N autres » : jamais « + 1 autre », qui prendrait
 * autant de place que l'exercice lui-même.
 */
export const PREVIEW_FIRST = 4;

export interface PreviewExercise {
  id: string;
  name: string;
  /** Séries prévues, un exercice unilatéral comptant double comme à l'écran (ADR 0016). */
  sets: number;
}

export const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

/** Résumé chiffré de la routine : « 3 exercices · 10 séries ». */
export function templateSummary(template: Workout): string {
  const exercises = template.items.filter((item) => item.type === "exercise").length;
  return `${plural(exercises, "exercice")} · ${plural(countItemsSets(template.items), "série")}`;
}

/** Les exercices de la routine, dans l'ordre, sans les pauses. */
export function templateExercises(template: Workout): PreviewExercise[] {
  return template.items.flatMap((item) =>
    item.type === "exercise"
      ? [{ id: item.id, name: item.exercise.name, sets: countSets(item) }]
      : [],
  );
}

/** Nombre d'exercices affichés quand la liste est repliée. */
export function collapsedCount(total: number): number {
  return total <= PREVIEW_ALL_UP_TO ? total : PREVIEW_FIRST;
}
