import Dexie, { type EntityTable } from "dexie";
import { validateItems } from "@/domain/rules";
import type { IsoDateTime, Workout } from "@/domain/workout";
import {
  InvalidWorkoutError,
  type SaveIfNewerOutcome,
  type WorkoutRepository,
} from "./workout-repository";

export const DEFAULT_DATABASE_NAME = "workout-manager";

export class WorkoutDatabase extends Dexie {
  // `declare` : un champ de classe émis (ES2022) écraserait la table que Dexie pose lui-même.
  declare workouts: EntityTable<Workout, "id">;

  constructor(name: string = DEFAULT_DATABASE_NAME) {
    super(name);
    // Les éléments et les séries vivent dans le document de la séance : seuls les champs
    // interrogés sont indexés. Un changement de forme passe par une nouvelle `version(n)`.
    this.version(1).stores({ workouts: "id, date, updatedAt" });
  }
}

function assertValid(workout: Workout): void {
  const issues = validateItems(workout.items);
  if (issues.length > 0) throw new InvalidWorkoutError(issues);
}

export class DexieWorkoutRepository implements WorkoutRepository {
  private readonly db: WorkoutDatabase;

  constructor(db: WorkoutDatabase = new WorkoutDatabase()) {
    this.db = db;
  }

  async get(id: string): Promise<Workout | undefined> {
    const workout = await this.db.workouts.get(id);
    return workout?.deletedAt === null ? workout : undefined;
  }

  async list(): Promise<Workout[]> {
    // `deletedAt: null` n'est pas une clé IndexedDB valide : filtre en mémoire, à l'échelle d'un
    // journal personnel de séances.
    const workouts = await this.db.workouts
      .filter((workout) => workout.deletedAt === null)
      .toArray();
    return workouts.sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
    );
  }

  async save(workout: Workout): Promise<void> {
    assertValid(workout);
    await this.db.workouts.put(workout);
  }

  async delete(id: string, now: IsoDateTime): Promise<void> {
    await this.db.transaction("rw", this.db.workouts, async () => {
      const workout = await this.db.workouts.get(id);
      if (!workout || workout.deletedAt !== null) return;
      await this.db.workouts.put({ ...workout, deletedAt: now, updatedAt: now });
    });
  }

  async saveIfNewer(workout: Workout): Promise<SaveIfNewerOutcome> {
    assertValid(workout);
    return this.db.transaction("rw", this.db.workouts, async () => {
      const existing = await this.db.workouts.get(workout.id);
      if (!existing) {
        await this.db.workouts.put(workout);
        return "added";
      }
      // Comparer les instants, pas les chaînes : `…:44Z` et `…:44.000Z` se trient mal en texte.
      if (Date.parse(workout.updatedAt) <= Date.parse(existing.updatedAt)) return "skipped";
      await this.db.workouts.put(workout);
      return "updated";
    });
  }
}
