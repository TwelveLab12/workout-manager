import type { Workout } from "@/domain/workout";
import type { LocalSyncStore } from "./local-sync-store";
import type { PullCursor, RemoteWorkoutStore } from "./remote";

/** Taille d'une page de lecture. */
export const PULL_PAGE_SIZE = 200;

/**
 * La lecture reprend un peu avant le curseur. L'horloge d'une écriture est celle du début de sa
 * transaction, pas de sa validation : une écriture lente peut apparaître après une plus récente.
 * Relire quelques secondes est sans effet (une séance déjà à jour est ignorée) et évite d'en manquer.
 */
export const PULL_OVERLAP_MS = 5_000;

export interface SyncResult {
  /** Séances reçues du serveur (même celles déjà à jour : la lecture se recoupe). */
  pulled: number;
  /** Séances envoyées au serveur. */
  pushed: number;
  /** Documents du serveur écartés parce qu'invalides. */
  invalid: number;
}

export interface SyncDeps {
  local: LocalSyncStore;
  remote: RemoteWorkoutStore;
  userId: string;
}

export const isoMinus = (iso: string, ms: number) => new Date(Date.parse(iso) - ms).toISOString();

/** Plus petit identifiant possible : « tout ce qui est à cette horloge ou après ». */
export const NIL_ID = "00000000-0000-0000-0000-000000000000";

/** Ordre total des positions : l'horloge d'abord, l'identifiant pour départager. */
export const isAfter = (a: PullCursor, b: PullCursor) =>
  a.syncedAt > b.syncedAt || (a.syncedAt === b.syncedAt && a.id > b.id);

export const encodeCursor = (cursor: PullCursor) => `${cursor.syncedAt}|${cursor.id}`;
export function decodeCursor(value: string | null): PullCursor | null {
  if (!value) return null;
  const at = value.lastIndexOf("|");
  return at < 0 ? null : { syncedAt: value.slice(0, at), id: value.slice(at + 1) };
}

/** Les séances locales que le serveur n'a pas dans leur dernière version. */
function dirtyWorkouts(all: Workout[], known: Map<string, string>): Workout[] {
  return all.filter((workout) => {
    const remoteUpdatedAt = known.get(workout.id);
    return (
      remoteUpdatedAt === undefined || Date.parse(workout.updatedAt) > Date.parse(remoteUpdatedAt)
    );
  });
}

/**
 * Une passe de synchro (ADR 0012) : lire d'abord ce que le serveur a de nouveau, puis envoyer ce qui
 * est en retard. Lire d'abord laisse la règle « la plus récente gagne » trancher avec les dernières
 * versions du serveur ; un envoi que le serveur juge trop ancien est simplement ignoré, et la
 * version du serveur arrive à la passe suivante. Idempotente : relancer ne change rien.
 * Les erreurs remontent telles quelles ; ce qui a déjà été fait reste fait.
 */
export async function syncOnce({ local, remote, userId }: SyncDeps): Promise<SyncResult> {
  const result: SyncResult = { pulled: 0, pushed: 0, invalid: 0 };

  // --- Lecture ---
  const stored = decodeCursor(await local.getCursor(userId));
  let cursor = stored;
  let after: PullCursor | null = stored
    ? { syncedAt: isoMinus(stored.syncedAt, PULL_OVERLAP_MS), id: NIL_ID }
    : null;
  for (;;) {
    const page = await remote.pull(after, PULL_PAGE_SIZE);
    for (const row of page.rows) {
      await local.applyRemote(userId, row.workout);
      result.pulled += 1;
    }
    result.invalid += page.invalid;
    const last = page.last;
    if (last) {
      // L'horloge est une chaîne du serveur, jamais reconstruite : les microsecondes comptent.
      if (!cursor || isAfter(last, cursor)) cursor = last;
      after = last;
    }
    if (!page.hasMore || !last) break;
  }
  if (cursor && cursor !== stored) await local.setCursor(userId, encodeCursor(cursor));

  // --- Envoi ---
  const known = await local.knownRemote(userId);
  for (const workout of dirtyWorkouts(await local.listAll(), known)) {
    await remote.push(userId, workout);
    await local.markSynced(userId, workout.id, workout.updatedAt);
    result.pushed += 1;
  }
  return result;
}
