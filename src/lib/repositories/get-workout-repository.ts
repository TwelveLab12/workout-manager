import { DexieWorkoutRepository } from "./dexie-workout-repository";
import type { WorkoutRepository } from "./workout-repository";

let instance: WorkoutRepository | undefined;

/**
 * Le repository de l'application, partagé. Dexie n'ouvre IndexedDB qu'à la première requête : le
 * créer pendant le prérendu serveur est sans effet, tant qu'on ne l'interroge que depuis un effet
 * ou un gestionnaire d'événement.
 */
export function getWorkoutRepository(): WorkoutRepository {
  instance ??= new DexieWorkoutRepository();
  return instance;
}
