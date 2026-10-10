import type { Workout } from "@/domain/workout";
import {
  DexieWorkoutRepository,
  type WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";

/** Ce dont le moteur de synchro a besoin côté appareil. */
export interface LocalSyncStore {
  /** Toutes les séances locales, suppressions logiques comprises. */
  listAll(): Promise<Workout[]>;
  /**
   * Reçoit une séance du serveur : elle remplace la locale si elle est plus récente (ou de même date mais de contenu différent : le serveur fait foi), puis
   * la version du serveur est notée comme connue (une séance locale plus récente restera à envoyer).
   */
  applyRemote(userId: string, workout: Workout): Promise<void>;
  /** Pour chaque séance, la version que le serveur détient d'après ce qu'on lui a envoyé ou reçu. */
  knownRemote(userId: string): Promise<Map<string, string>>;
  markSynced(userId: string, workoutId: string, remoteUpdatedAt: string): Promise<void>;
  getCursor(userId: string): Promise<string | null>;
  setCursor(userId: string, cursor: string): Promise<void>;
}

const cursorKey = (userId: string) => `pullCursor:${userId}`;

export class DexieLocalSyncStore implements LocalSyncStore {
  private readonly db: WorkoutDatabase;
  private readonly repository: DexieWorkoutRepository;

  constructor(db: WorkoutDatabase, repository: DexieWorkoutRepository) {
    this.db = db;
    this.repository = repository;
  }

  listAll(): Promise<Workout[]> {
    return this.repository.listAllIncludingDeleted();
  }

  async applyRemote(userId: string, workout: Workout): Promise<void> {
    await this.repository.saveFromServer(workout);
    await this.markSynced(userId, workout.id, workout.updatedAt);
  }

  async knownRemote(userId: string): Promise<Map<string, string>> {
    const rows = await this.db.syncState.where("userId").equals(userId).toArray();
    return new Map(rows.map((row) => [row.workoutId, row.remoteUpdatedAt]));
  }

  async markSynced(userId: string, workoutId: string, remoteUpdatedAt: string): Promise<void> {
    await this.db.syncState.put({ userId, workoutId, remoteUpdatedAt });
  }

  async getCursor(userId: string): Promise<string | null> {
    return (await this.db.syncMeta.get(cursorKey(userId)))?.value ?? null;
  }

  async setCursor(userId: string, cursor: string): Promise<void> {
    await this.db.syncMeta.put({ key: cursorKey(userId), value: cursor });
  }
}
