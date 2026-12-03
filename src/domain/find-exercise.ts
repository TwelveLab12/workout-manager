import type { ExerciseItem, WorkoutItem } from "./workout";

/** L'exercice qui porte cet identifiant, s'il y en a un : une pause n'en est pas un. */
export function findExercise(
  items: readonly WorkoutItem[],
  exerciseId: string,
): ExerciseItem | undefined {
  return items.find(
    (item): item is ExerciseItem => item.type === "exercise" && item.id === exerciseId,
  );
}
