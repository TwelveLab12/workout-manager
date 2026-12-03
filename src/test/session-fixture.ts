import {
  addExercise,
  createExercise,
  createRest,
  createSet,
  createWorkout,
  insertRestAfter,
  type OperationResult,
} from "@/domain/operations";
import type { ExerciseItem, Workout, WorkoutSet } from "@/domain/workout";
import { toLocalDate } from "@/lib/format";
import type { WorkoutRepository } from "@/lib/repositories/workout-repository";

const T = "2026-10-07T12:00:00.000Z";
/** Une série d'essai ; `set` peut en changer les valeurs. */
const SET_VALUES = { reps: 5, weight: 100 };

/** Un exercice de la séance d'essai : son nom, son nombre de séries, sa pause entre séries. */
interface SeededExercise {
  name: string;
  sets: number;
  restSec?: number;
  /** Ce que toutes ses séries ont de particulier. */
  set?: Partial<WorkoutSet>;
}

/** Enregistre la séance du jour avec ces exercices ; `restAfterFirstSec` place une pause après le premier. */
export async function seedSession(
  repository: WorkoutRepository,
  exercises: readonly SeededExercise[],
  { restAfterFirstSec }: { restAfterFirstSec?: number } = {},
): Promise<Workout> {
  const ok = (result: OperationResult) => {
    if (!result.ok) throw new Error("fixture");
    return result.workout;
  };
  const items: ExerciseItem[] = exercises.map(({ name, sets, restSec, set }) =>
    createExercise({
      id: crypto.randomUUID(),
      now: T,
      exercise: { name, restSec },
      sets: Array.from({ length: sets }, () =>
        createSet(crypto.randomUUID(), { ...SET_VALUES, ...set }),
      ),
    }),
  );
  let workout = createWorkout({ id: crypto.randomUUID(), date: toLocalDate(new Date()), now: T });
  for (const item of items) workout = ok(addExercise(workout, item, T));
  const first = items[0];
  if (restAfterFirstSec && first) {
    const rest = createRest({ id: crypto.randomUUID(), now: T, durationSec: restAfterFirstSec });
    workout = ok(insertRestAfter(workout, first.id, rest, T));
  }
  await repository.save(workout);
  return workout;
}
