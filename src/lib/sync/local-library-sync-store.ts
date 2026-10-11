import type { LibraryEntry } from "@/domain/exercise-library";
import {
  listLibrary,
  readLibrarySettings,
  writeLibrarySettings,
} from "@/lib/exercise-library/exercise-library-store";
import type { WorkoutDatabase } from "@/lib/repositories/dexie-workout-repository";

/** Ce dont la synchro de la bibliothèque a besoin côté appareil (ADR 0035). */
export interface LocalLibrarySyncStore {
  /** Tous les documents locaux : exercices (supprimés compris) et réglages, s'ils ont été réglés. */
  listAll(): Promise<LibraryEntry[]>;
  /** Reçoit un document du serveur : il remplace le local s'il est plus récent (à date égale, le serveur fait foi). */
  applyRemote(userId: string, entry: LibraryEntry): Promise<void>;
  knownRemote(userId: string): Promise<Map<string, string>>;
  markSynced(userId: string, id: string, remoteUpdatedAt: string): Promise<void>;
  getCursor(userId: string): Promise<string | null>;
  setCursor(userId: string, cursor: string): Promise<void>;
}

const cursorKey = (userId: string) => `libraryCursor:${userId}`;

/** Les identifiants des deux sortes de documents sont des UUID : ils ne se croisent pas dans `syncState`. */
export class DexieLocalLibrarySyncStore implements LocalLibrarySyncStore {
  private readonly db: WorkoutDatabase;

  constructor(db: WorkoutDatabase) {
    this.db = db;
  }

  async listAll(): Promise<LibraryEntry[]> {
    const entries: LibraryEntry[] = (await listLibrary(this.db)).map((doc) => ({
      kind: "exercise",
      doc,
    }));
    const settings = await readLibrarySettings(this.db);
    if (settings) entries.push({ kind: "settings", doc: settings });
    return entries;
  }

  async applyRemote(userId: string, entry: LibraryEntry): Promise<void> {
    if (entry.kind === "exercise") {
      const local = await this.db.exercises.get(entry.doc.id);
      const remote = Date.parse(entry.doc.updatedAt);
      // Plus récent, ou même date mais contenu différent : le serveur fait foi (comme pour les séances).
      if (
        !local ||
        remote > Date.parse(local.updatedAt) ||
        (remote === Date.parse(local.updatedAt) &&
          JSON.stringify(local) !== JSON.stringify(entry.doc))
      ) {
        await this.db.exercises.put(entry.doc);
      }
    } else {
      const local = await readLibrarySettings(this.db);
      if (!local || Date.parse(entry.doc.updatedAt) >= Date.parse(local.updatedAt)) {
        await writeLibrarySettings(this.db, entry.doc);
      }
    }
    // Une copie locale plus récente reste à envoyer : on note seulement la version du serveur.
    await this.markSynced(userId, entry.doc.id, entry.doc.updatedAt);
  }

  async knownRemote(userId: string): Promise<Map<string, string>> {
    const rows = await this.db.syncState.where("userId").equals(userId).toArray();
    return new Map(rows.map((row) => [row.workoutId, row.remoteUpdatedAt]));
  }

  async markSynced(userId: string, id: string, remoteUpdatedAt: string): Promise<void> {
    await this.db.syncState.put({ userId, workoutId: id, remoteUpdatedAt });
  }

  async getCursor(userId: string): Promise<string | null> {
    return (await this.db.syncMeta.get(cursorKey(userId)))?.value ?? null;
  }

  async setCursor(userId: string, cursor: string): Promise<void> {
    await this.db.syncMeta.put({ key: cursorKey(userId), value: cursor });
  }
}
