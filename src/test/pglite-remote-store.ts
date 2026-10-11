import { parseWorkoutDocument } from "@/lib/import-export/backup";
import type { Workout } from "@/domain/workout";
import { parseLibraryEntry, type LibraryEntry } from "@/domain/exercise-library";
import type {
  LibraryPullPage,
  PullCursor,
  PullPage,
  RemoteLibraryStore,
  RemoteWorkoutStore,
} from "@/lib/sync/remote";
import type { SupabaseTestDatabase } from "./supabase-database";

/**
 * Le serveur de l'ADR 0010 pour les tests : le vrai SQL de la migration, exécuté sous l'identité
 * d'un compte par PGlite. Fait ce que fait `SupabaseRemoteStore` via PostgREST, avec la même base
 * (sécurité par ligne, déclencheur « la plus récente gagne », horloge serveur au microseconde).
 */
export class PgliteRemoteStore implements RemoteWorkoutStore, RemoteLibraryStore {
  private readonly server: SupabaseTestDatabase;
  private readonly sub: string;

  constructor(server: SupabaseTestDatabase, sub: string) {
    this.server = server;
    this.sub = sub;
  }

  async pull(after: PullCursor | null, limit: number): Promise<PullPage> {
    // L'horloge est lue en texte, au microseconde : un `Date` JavaScript la tronquerait à la milliseconde.
    const { rows } = await this.server.as<{ id: string; data: unknown; synced_at: string }>(
      this.sub,
      `select id, data, to_char(synced_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as synced_at
         from public.workouts
        ${after ? "where (synced_at, id) > ($2::timestamptz, $3::uuid)" : ""}
        order by public.workouts.synced_at, id
        limit $1`,
      after ? [limit, after.syncedAt, after.id] : [limit],
    );
    const page: PullPage = {
      rows: [],
      invalid: 0,
      last: rows.length
        ? { syncedAt: rows[rows.length - 1]!.synced_at, id: rows[rows.length - 1]!.id }
        : null,
      hasMore: rows.length === limit,
    };
    for (const row of rows) {
      const parsed = parseWorkoutDocument(row.data);
      if (parsed.ok) page.rows.push({ workout: parsed.workout, syncedAt: row.synced_at });
      else page.invalid += 1;
    }
    return page;
  }

  async push(userId: string, workout: Workout): Promise<void> {
    if (userId !== this.sub) throw new Error("push au nom d'un autre compte que la session");
    await this.server.as(
      this.sub,
      `insert into public.workouts (user_id, id, date, data, created_at, updated_at, deleted_at)
       values ($1, $2, $3, $4::jsonb, $5, $6, $7)
       on conflict (user_id, id) do update set date = excluded.date, data = excluded.data,
         created_at = excluded.created_at, updated_at = excluded.updated_at,
         deleted_at = excluded.deleted_at, synced_at = excluded.synced_at`,
      [
        userId,
        workout.id,
        workout.date,
        JSON.stringify(workout),
        workout.createdAt,
        workout.updatedAt,
        workout.deletedAt,
      ],
    );
  }

  async pullLibrary(after: PullCursor | null, limit: number): Promise<LibraryPullPage> {
    const { rows } = await this.server.as<{
      id: string;
      kind: string;
      data: unknown;
      synced_at: string;
    }>(
      this.sub,
      `select id, kind, data, to_char(synced_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as synced_at
         from public.library_items
        ${after ? "where (synced_at, id) > ($2::timestamptz, $3::uuid)" : ""}
        order by public.library_items.synced_at, id
        limit $1`,
      after ? [limit, after.syncedAt, after.id] : [limit],
    );
    const page: LibraryPullPage = {
      rows: [],
      invalid: 0,
      last: rows.length
        ? { syncedAt: rows[rows.length - 1]!.synced_at, id: rows[rows.length - 1]!.id }
        : null,
      hasMore: rows.length === limit,
    };
    for (const row of rows) {
      const entry = parseLibraryEntry(row.kind, row.data);
      if (entry) page.rows.push({ entry, syncedAt: row.synced_at });
      else page.invalid += 1;
    }
    return page;
  }

  async pushLibrary(userId: string, entry: LibraryEntry): Promise<void> {
    if (userId !== this.sub) throw new Error("push au nom d'un autre compte que la session");
    const { doc } = entry;
    await this.server.as(
      this.sub,
      `insert into public.library_items (user_id, id, kind, data, created_at, updated_at, deleted_at)
       values ($1, $2, $3, $4::jsonb, $5, $6, $7)
       on conflict (user_id, id) do update set kind = excluded.kind, data = excluded.data,
         created_at = excluded.created_at, updated_at = excluded.updated_at,
         deleted_at = excluded.deleted_at, synced_at = excluded.synced_at`,
      [
        userId,
        doc.id,
        entry.kind,
        JSON.stringify(doc),
        doc.createdAt,
        doc.updatedAt,
        doc.deletedAt,
      ],
    );
  }
}
