import type { ExerciseRef, WorkoutSet } from "./workout";

/** Cran suivant ou précédent, sans plafond : le nombre de crans de la machine n'est pas suivi. */
export function stepCablePosition(
  position: number | undefined,
  direction: -1 | 1,
): number | undefined {
  if (position === undefined) return direction === 1 ? 1 : undefined;
  const next = position + direction;
  return next < 1 ? position : next;
}

/** `7` ou `7 et 9` ; chaîne vide sans réglage. */
export function formatCablePositions(positions: readonly number[] | undefined): string {
  return positions?.join(" et ") ?? "";
}

/** Réglage de poulie d'une série : le sien s'il en a un, sinon celui de l'exercice (ADR 0024). */
export function cablePositionsOf(
  exercise: Pick<ExerciseRef, "cablePositions">,
  set: Pick<WorkoutSet, "cablePositions">,
): number[] | undefined {
  return set.cablePositions ?? exercise.cablePositions;
}
