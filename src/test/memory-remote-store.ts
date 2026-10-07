import type { Workout } from "@/domain/workout";
import type { PullCursor, PullPage, RemoteWorkoutStore } from "@/lib/sync/remote";

/**
 * Un serveur en mémoire pour les tests de l'interface : même contrat, mêmes règles essentielles (la
 * plus récente gagne, ordre d'écriture), sans Postgres. Le comportement réel du serveur est testé
 * sur le vrai SQL (sync.test.ts) ; ici on veut un serveur simple qu'on peut lire et fausser.
 */
export class MemoryRemoteStore implements RemoteWorkoutStore {
  readonly rows = new Map<string, { workout: Workout; seq: number }>();
  failWith: Error | null = null;
  pushes = 0;
  private seq = 0;

  async pull(after: PullCursor | null, limit: number): Promise<PullPage> {
    if (this.failWith) throw this.failWith;
    const afterSeq = after ? Number(after.syncedAt) : 0;
    const sorted = [...this.rows.values()]
      .sort((a, b) => a.seq - b.seq)
      .filter((row) => row.seq > afterSeq);
    const page = sorted.slice(0, limit);
    const last = page.at(-1);
    return {
      rows: page.map((row) => ({ workout: row.workout, syncedAt: String(row.seq) })),
      invalid: 0,
      last: last ? { syncedAt: String(last.seq), id: last.workout.id } : null,
      hasMore: sorted.length > limit,
    };
  }

  async push(_userId: string, workout: Workout): Promise<void> {
    if (this.failWith) throw this.failWith;
    this.pushes += 1;
    const existing = this.rows.get(workout.id);
    if (existing && Date.parse(workout.updatedAt) <= Date.parse(existing.workout.updatedAt)) return;
    this.rows.set(workout.id, { workout, seq: (this.seq += 1) });
  }
}
