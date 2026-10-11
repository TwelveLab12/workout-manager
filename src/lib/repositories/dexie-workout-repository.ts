import Dexie, { type EntityTable, type Table } from "dexie";
import { validateItems } from "@/domain/rules";
import type { LibraryExercise } from "@/domain/exercise-library";
import type { IsoDateTime, Workout } from "@/domain/workout";
import {
  InvalidWorkoutError,
  type SaveIfNewerOutcome,
  type WorkoutRepository,
} from "./workout-repository";

export const DEFAULT_DATABASE_NAME = "workout-manager";

/** Ce que le serveur sait d'une séance, pour un compte : sert à repérer ce qu'il reste à envoyer. */
export interface SyncStateRow {
  userId: string;
  workoutId: string;
  /** `updatedAt` de la version que le serveur détient (reçue ou envoyée). */
  remoteUpdatedAt: string;
}

/** Valeurs de la synchro propres à un compte (curseur de lecture). */
export interface SyncMetaRow {
  key: string;
  value: string;
}

/** Réglage de l'appareil (ADR 0021) ou réglages par défaut des exercices (ADR 0032) : clé unique, valeur lue de façon défensive par `parsePreferences`. */
export interface PreferencesRow {
  key: string;
  value: unknown;
}

export class WorkoutDatabase extends Dexie {
  // `declare` : un champ de classe émis (ES2022) écraserait la table que Dexie pose lui-même.
  declare workouts: EntityTable<Workout, "id">;
  declare syncState: Table<SyncStateRow, [string, string]>;
  declare syncMeta: EntityTable<SyncMetaRow, "key">;
  declare preferences: EntityTable<PreferencesRow, "key">;
  declare exercises: EntityTable<LibraryExercise, "id">;

  constructor(name: string = DEFAULT_DATABASE_NAME) {
    super(name);
    // Les éléments et les séries vivent dans le document de la séance : seuls les champs
    // interrogés sont indexés. Un changement de forme passe par une nouvelle `version(n)`.
    this.version(1).stores({ workouts: "id, date, updatedAt" });
    // Version 2 : état de la synchro (ADR 0012), séparé des séances pour ne pas toucher à leur format.
    this.version(2).stores({
      workouts: "id, date, updatedAt",
      syncState: "[userId+workoutId], userId",
      syncMeta: "key",
    });
    // Version 3 : réglages de l'appareil (son de fin de repos…), jamais synchronisés.
    this.version(3).stores({
      workouts: "id, date, updatedAt",
      syncState: "[userId+workoutId], userId",
      syncMeta: "key",
      preferences: "key",
    });
    // Version 4 : bibliothèque d'exercices de l'utilisateur (ADR 0032). Les réglages par défaut
    // vivent dans `preferences`, sous une clé à eux.
    this.version(4).stores({
      workouts: "id, date, updatedAt",
      syncState: "[userId+workoutId], userId",
      syncMeta: "key",
      preferences: "key",
      exercises: "id, updatedAt",
    });
  }
}

/** Égalité de contenu, indépendante de l'ordre des clés. */
function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  return (
    keysA.length === keysB.length &&
    keysA.every(
      (key) =>
        Object.hasOwn(b, key) &&
        sameJson((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
    )
  );
}

function assertValid(workout: Workout): void {
  const issues = validateItems(workout.items);
  if (issues.length > 0) throw new InvalidWorkoutError(issues);
}

export class DexieWorkoutRepository implements WorkoutRepository {
  private readonly db: WorkoutDatabase;
  private readonly listeners = new Set<() => void>();

  constructor(db: WorkoutDatabase = new WorkoutDatabase()) {
    this.db = db;
  }

  /**
   * Prévient après chaque écriture réellement faite (enregistrement, suppression, import, séance
   * reçue du serveur) : la synchro s'en sert pour savoir qu'il y a peut-être quelque chose à envoyer.
   */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }

  /** Toutes les séances, y compris les supprimées : la synchro doit aussi envoyer les suppressions. */
  async listAllIncludingDeleted(): Promise<Workout[]> {
    return this.db.workouts.toArray();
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
    this.notify();
  }

  async delete(id: string, now: IsoDateTime): Promise<void> {
    let deleted = false;
    await this.db.transaction("rw", this.db.workouts, async () => {
      const workout = await this.db.workouts.get(id);
      if (!workout || workout.deletedAt !== null) return;
      await this.db.workouts.put({ ...workout, deletedAt: now, updatedAt: now });
      deleted = true;
    });
    if (deleted) this.notify();
  }

  /**
   * Écrit une séance reçue du serveur : comme `saveIfNewer`, mais à `updatedAt` égal le serveur fait
   * foi quand le contenu diffère. Répare une copie locale abîmée (champ perdu par une version plus
   * ancienne de l'application) que `saveIfNewer` ne remplacerait jamais.
   */
  async saveFromServer(workout: Workout): Promise<SaveIfNewerOutcome> {
    assertValid(workout);
    const outcome = await this.db.transaction("rw", this.db.workouts, async () => {
      const existing = await this.db.workouts.get(workout.id);
      if (!existing) {
        await this.db.workouts.put(workout);
        return "added";
      }
      const local = Date.parse(existing.updatedAt);
      const remote = Date.parse(workout.updatedAt);
      if (remote < local || (remote === local && sameJson(existing, workout))) return "skipped";
      await this.db.workouts.put(workout);
      return "updated";
    });
    if (outcome !== "skipped") this.notify();
    return outcome;
  }

  async saveIfNewer(workout: Workout): Promise<SaveIfNewerOutcome> {
    assertValid(workout);
    const outcome = await this.db.transaction("rw", this.db.workouts, async () => {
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
    if (outcome !== "skipped") this.notify();
    return outcome;
  }
}
