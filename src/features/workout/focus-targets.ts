import type { ExerciseItem, WorkoutItem } from "@/domain/workout";

// Où poser le focus après une suppression : des repères `data-focus`, du plus au moins précis.

/** L'exercice suivant, sinon le dernier qui reste. */
export function focusKeysAfterExerciseRemoved(
  items: readonly WorkoutItem[],
  exerciseId: string,
): string[] {
  const position = items.findIndex((item) => item.id === exerciseId);
  const isOther = (item: WorkoutItem) => item.type === "exercise" && item.id !== exerciseId;
  const neighbour = items.slice(position + 1).find(isOther) ?? items.filter(isOther).at(-1);
  return neighbour ? [`exercise:${neighbour.id}`] : [];
}

/** La série suivante, sinon la précédente, sinon « + Série » de l'exercice. */
export function focusKeysAfterSetRemoved(
  exercise: Pick<ExerciseItem, "id" | "sets">,
  setId: string,
): string[] {
  const index = exercise.sets.findIndex((set) => set.id === setId);
  const neighbour = exercise.sets[index + 1] ?? exercise.sets[index - 1];
  return [...(neighbour ? [`set:${neighbour.id}`] : []), `add-set:${exercise.id}`];
}

/** L'exercice qui précède la pause, sinon « + Repos ». */
export function focusKeysAfterRestRemoved(items: readonly WorkoutItem[], restId: string): string[] {
  const before = items[items.findIndex((item) => item.id === restId) - 1];
  return [...(before ? [`exercise:${before.id}`] : []), "add-rest"];
}
