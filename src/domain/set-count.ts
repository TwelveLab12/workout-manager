import type { ExerciseItem, WorkoutItem } from "./workout";

/**
 * Nombre de séries réalisées d'un exercice (ADR 0016). Un exercice unilatéral se fait d'un côté
 * puis de l'autre : 10 séries notées sont 10 à gauche et 10 à droite, donc 20.
 * `doneOnly` ne compte que les séries validées.
 */
export function countSets(exercise: ExerciseItem, doneOnly = false): number {
  const sets = doneOnly ? exercise.sets.filter((set) => set.done) : exercise.sets;
  return sets.length * (exercise.exercise.unilateral ? 2 : 1);
}

export function countItemsSets(items: readonly WorkoutItem[], doneOnly = false): number {
  return items.reduce(
    (total, item) => (item.type === "exercise" ? total + countSets(item, doneOnly) : total),
    0,
  );
}
