import type { LibraryEntry } from "@/domain/exercise-library";
import type { LocalLibrarySyncStore } from "./local-library-sync-store";
import type { PullCursor, RemoteLibraryStore } from "./remote";
import {
  decodeCursor,
  encodeCursor,
  isAfter,
  isoMinus,
  NIL_ID,
  PULL_OVERLAP_MS,
  PULL_PAGE_SIZE,
} from "./sync";

export interface LibrarySyncResult {
  pulled: number;
  pushed: number;
  invalid: number;
}

export interface LibrarySyncDeps {
  local: LocalLibrarySyncStore;
  remote: RemoteLibraryStore;
  userId: string;
}

/** Les documents locaux que le serveur n'a pas dans leur dernière version. */
function dirtyEntries(all: LibraryEntry[], known: Map<string, string>): LibraryEntry[] {
  return all.filter((entry) => {
    const remoteUpdatedAt = known.get(entry.doc.id);
    return (
      remoteUpdatedAt === undefined || Date.parse(entry.doc.updatedAt) > Date.parse(remoteUpdatedAt)
    );
  });
}

/**
 * Une passe de synchro de la bibliothèque (ADR 0035), au même schéma que `syncOnce` (ADR 0012) : lire
 * d'abord, puis envoyer ce qui est en retard. Idempotente, et ce qui est fait reste fait si elle
 * échoue en route. Son curseur de lecture est distinct de celui des séances.
 */
export async function syncLibraryOnce({
  local,
  remote,
  userId,
}: LibrarySyncDeps): Promise<LibrarySyncResult> {
  const result: LibrarySyncResult = { pulled: 0, pushed: 0, invalid: 0 };

  const stored = decodeCursor(await local.getCursor(userId));
  let cursor = stored;
  let after: PullCursor | null = stored
    ? { syncedAt: isoMinus(stored.syncedAt, PULL_OVERLAP_MS), id: NIL_ID }
    : null;
  for (;;) {
    const page = await remote.pullLibrary(after, PULL_PAGE_SIZE);
    for (const row of page.rows) {
      await local.applyRemote(userId, row.entry);
      result.pulled += 1;
    }
    result.invalid += page.invalid;
    const last = page.last;
    if (last) {
      if (!cursor || isAfter(last, cursor)) cursor = last;
      after = last;
    }
    if (!page.hasMore || !last) break;
  }
  if (cursor && cursor !== stored) await local.setCursor(userId, encodeCursor(cursor));

  const known = await local.knownRemote(userId);
  for (const entry of dirtyEntries(await local.listAll(), known)) {
    await remote.pushLibrary(userId, entry);
    await local.markSynced(userId, entry.doc.id, entry.doc.updatedAt);
    result.pushed += 1;
  }
  return result;
}
