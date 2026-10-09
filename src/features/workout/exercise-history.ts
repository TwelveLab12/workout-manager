import type { ExerciseItem, Workout, WorkoutSet } from "@/domain/workout";
import { normalize } from "./exercise-catalog";

/** Ce qu'un exercice a donné lors d'une séance passée. */
export interface ExerciseSession {
  workoutId: string;
  /** Jour de la séance, `YYYY-MM-DD`. */
  date: string;
  name?: string;
  endedAt: boolean;
  unilateral: boolean;
  sets: WorkoutSet[];
}

export const MAX_HISTORY_SESSIONS = 10;

/**
 * Les séances où l'exercice a été fait, la plus récente d'abord : de quoi comparer avec la fois
 * d'avant. Lit les séances de l'appareil (hors ligne). Les modèles n'en font pas partie, ni la
 * séance en cours d'affichage (`excludeId`), ni les séances où il n'a aucune série.
 */
export function exerciseHistory(
  workouts: readonly Workout[],
  name: string,
  excludeId?: string,
  limit = MAX_HISTORY_SESSIONS,
): ExerciseSession[] {
  const key = normalize(name);
  if (!key) return [];
  return [...workouts]
    .filter((workout) => !workout.template && workout.id !== excludeId)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .flatMap((workout): ExerciseSession[] => {
      const sets = workout.items
        .filter((item): item is ExerciseItem => item.type === "exercise")
        .filter((item) => normalize(item.exercise.name) === key)
        .flatMap((item) => item.sets);
      if (sets.length === 0) return [];
      const unilateral = workout.items.some(
        (item) =>
          item.type === "exercise" &&
          normalize(item.exercise.name) === key &&
          Boolean(item.exercise.unilateral),
      );
      return [
        {
          workoutId: workout.id,
          date: workout.date,
          name: workout.name,
          endedAt: Boolean(workout.endedAt),
          unilateral,
          sets,
        },
      ];
    })
    .slice(0, limit);
}
