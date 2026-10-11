import {
  parseGlobalDefaults,
  parseLibraryExercise,
  type ExerciseDefaults,
  type LibraryExercise,
} from "@/domain/exercise-library";
import type { WorkoutDatabase } from "@/lib/repositories/dexie-workout-repository";

const DEFAULTS_KEY = "exercise-defaults";

/**
 * Toutes les lignes de la bibliothèque, supprimées comprises (elles masquent les exercices de
 * l'historique du même nom). Une ligne illisible est écartée : elle ne doit pas bloquer les autres.
 */
export async function listLibrary(db: WorkoutDatabase): Promise<LibraryExercise[]> {
  const rows = await db.exercises.toArray();
  return rows.flatMap((row) => parseLibraryExercise(row) ?? []);
}

export async function saveLibraryExercise(
  db: WorkoutDatabase,
  exercise: LibraryExercise,
): Promise<void> {
  await db.exercises.put(exercise);
}

/** Suppression logique : la ligne reste, `deletedAt` et `updatedAt` passent à `now`. */
export async function removeLibraryExercise(
  db: WorkoutDatabase,
  id: string,
  now: string,
): Promise<void> {
  await db.transaction("rw", db.exercises, async () => {
    const row = await db.exercises.get(id);
    if (row) await db.exercises.put({ ...row, deletedAt: now, updatedAt: now });
  });
}

/** Les réglages globaux ; les valeurs de l'application si rien n'est enregistré. */
export async function loadGlobalDefaults(db: WorkoutDatabase): Promise<ExerciseDefaults> {
  return parseGlobalDefaults((await db.preferences.get(DEFAULTS_KEY))?.value);
}

export async function saveGlobalDefaults(
  db: WorkoutDatabase,
  defaults: ExerciseDefaults,
): Promise<void> {
  await db.preferences.put({ key: DEFAULTS_KEY, value: defaults });
}
