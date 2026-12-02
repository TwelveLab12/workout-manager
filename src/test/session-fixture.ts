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
const uuid = () => crypto.randomUUID();

/** Un exercice de la séance d'essai : son nom, son nombre de séries, sa pause entre séries. */
interface SeededExercise {
  name: string;
  sets: number;
  restSec?: number;
  /** Ce que toutes ses séries ont de particulier. */
  set?: Partial<WorkoutSet>;
}

/** Enregistre la séance du jour avec ces exercices ; `restSec` place une pause après le premier. */
export async function seedSession(
  repository: WorkoutRepository,
  exercises: readonly SeededExercise[],
  { restSec }: { restSec?: number } = {},
): Promise<Workout> {
  const ok = (result: OperationResult) => {
    if (!result.ok) throw new Error("fixture");
    return result.workout;
  };
  const items: ExerciseItem[] = exercises.map(({ name, sets, restSec: between, set }) =>
    createExercise({
      id: uuid(),
      now: T,
      exercise: { name, restSec: between },
      sets: Array.from({ length: sets }, () => createSet(uuid(), { reps: 5, weight: 100, ...set })),
    }),
  );
  let workout = createWorkout({ id: uuid(), date: toLocalDate(new Date()), now: T });
  for (const item of items) workout = ok(addExercise(workout, item, T));
  const first = items[0];
  if (restSec && first) {
    const rest = createRest({ id: uuid(), now: T, durationSec: restSec });
    workout = ok(insertRestAfter(workout, first.id, rest, T));
  }
  await repository.save(workout);
  return workout;
}
