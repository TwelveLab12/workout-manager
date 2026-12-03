import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";

/** La base du test en cours, et son repository : remplacés avant chaque test. */
export let database: WorkoutDatabase;
export let repository: DexieWorkoutRepository;

/**
 * Ce module remplace `get-workout-repository` dans les tests de l'écran de séance :
 * `vi.mock("@/lib/repositories/get-workout-repository", () => import("@/test/session-database"))`.
 */
export const getWorkoutDatabase = () => database;

/** À appeler une fois par fichier : une base neuve avant chaque test, fermée après lui. */
export function setupSessionDatabase() {
  beforeEach(() => {
    database = new WorkoutDatabase(crypto.randomUUID());
    repository = new DexieWorkoutRepository(database);
    window.scrollTo = vi.fn();
  });
  afterEach(async () => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    // Une lecture passe après les écritures en cours : aucune ne finit après la fin du fichier.
    await repository.list();
    database.close();
  });
}
