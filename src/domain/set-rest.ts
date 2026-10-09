import type { ExerciseItem } from "./workout";

/** Durées proposées pour la pause entre deux séries, en secondes. */
export const SET_REST_PRESETS: readonly number[] = [30, 45, 60, 90, 120, 180];

/**
 * Pause à prendre après la série `index` d'un exercice (ADR 0014) : celle de la série, sinon celle
 * de l'exercice, sinon aucune (0). Après la dernière série, c'est la pause entre exercices (ADR
 * 0005) qui prend le relais : il n'y a donc rien à lancer ici.
 */
export function restAfterSet(exercise: ExerciseItem, index: number): number {
  const set = exercise.sets[index];
  if (!set || index >= exercise.sets.length - 1) return 0;
  return set.restSec ?? exercise.exercise.restSec ?? 0;
}

/** La série s'enchaîne sans pause avec la suivante (dropset, ADR 0024). */
export function isChainedToNext(exercise: ExerciseItem, index: number): boolean {
  return index < exercise.sets.length - 1 && exercise.sets[index]?.restSec === 0;
}
