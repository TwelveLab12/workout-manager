import { findExercise } from "./find-exercise";
import { setExerciseMultiplier, updateExerciseRef, type OperationResult } from "./operations";
import type { ExerciseItem, ExerciseRef, IsoDateTime, Workout } from "./workout";

/** Deux éléments chargés : le réglage vaut pour l'exercice, donc toutes ses séries le portent. */
export function isDoubled(exercise: Pick<ExerciseItem, "sets">): boolean {
  return exercise.sets.length > 0 && exercise.sets.every((set) => set.multiplier === 2);
}

/**
 * Modifie la fiche d'un exercice et, si l'option « 2 éléments chargés » a changé, le multiplicateur de
 * ses séries. Sans changement d'option, les multiplicateurs restent tels quels, même différents entre
 * eux.
 */
export function editExercise(
  workout: Workout,
  exerciseId: string,
  next: { exercise: ExerciseRef; doubled: boolean },
  now: IsoDateTime,
): OperationResult {
  const current = findExercise(workout.items, exerciseId);
  const wasDoubled = current !== undefined && isDoubled(current);
  const updated = updateExerciseRef(workout, exerciseId, next.exercise, now);
  if (!updated.ok || next.doubled === wasDoubled) return updated;
  return setExerciseMultiplier(updated.workout, exerciseId, next.doubled ? 2 : 1, now);
}
