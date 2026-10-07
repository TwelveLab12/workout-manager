import { DexieWorkoutRepository } from "./dexie-workout-repository";
import type { WorkoutRepository } from "./workout-repository";

let instance: WorkoutRepository | undefined;

/**
 * Le repository de l'application, créé au premier appel côté navigateur. Dexie n'ouvre IndexedDB
 * qu'à la première requête, mais ce garde-fou évite toute surprise pendant le prérendu serveur.
 */
export function getWorkoutRepository(): WorkoutRepository {
  if (typeof indexedDB === "undefined") {
    throw new Error(
      "IndexedDB est indisponible : le repository ne s'utilise que dans le navigateur.",
    );
  }
  instance ??= new DexieWorkoutRepository();
  return instance;
}
