import { DexieWorkoutRepository, WorkoutDatabase } from "./dexie-workout-repository";
import type { WorkoutRepository } from "./workout-repository";

let database: WorkoutDatabase | undefined;
let repository: DexieWorkoutRepository | undefined;

/**
 * La base locale de l'application, partagée. Dexie n'ouvre IndexedDB qu'à la première requête : la
 * créer pendant le prérendu serveur est sans effet, tant qu'on ne l'interroge que depuis un effet
 * ou un gestionnaire d'événement.
 */
export function getWorkoutDatabase(): WorkoutDatabase {
  database ??= new WorkoutDatabase();
  return database;
}

/** Le même repository que `getWorkoutRepository`, avec ses extensions pour la synchro. */
export function getDexieWorkoutRepository(): DexieWorkoutRepository {
  repository ??= new DexieWorkoutRepository(getWorkoutDatabase());
  return repository;
}

export function getWorkoutRepository(): WorkoutRepository {
  return getDexieWorkoutRepository();
}
