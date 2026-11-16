import { parseWorkoutDocument } from "@/lib/import-export/backup";
import type { TablesInsert } from "@/lib/supabase/database.types";
import type { AppSupabaseClient } from "@/lib/supabase/client";
import type { Workout } from "@/domain/workout";
import { parseLibraryEntry, type LibraryEntry } from "@/domain/exercise-library";
import {
  RemoteError,
  type LibraryPullPage,
  type PullCursor,
  type PullPage,
  type RemoteLibraryStore,
  type RemoteWorkoutStore,
} from "./remote";

/** Le serveur Supabase de l'ADR 0010, accédé par `supabase-js` sous l'identité du compte connecté. */
export class SupabaseRemoteStore implements RemoteWorkoutStore, RemoteLibraryStore {
  private readonly client: AppSupabaseClient;

  constructor(client: AppSupabaseClient) {
    this.client = client;
  }

  async pull(after: PullCursor | null, limit: number): Promise<PullPage> {
    // La RLS ne laisse voir que les séances du compte : aucun filtre `user_id` à écrire ici.
    let query = this.client
      .from("workouts")
      .select("id, data, synced_at")
      .order("synced_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(limit);
    // Strictement après (horloge, identifiant) : les guillemets protègent les « : » et le « + » de la date.
    if (after) {
      query = query.or(
        `synced_at.gt."${after.syncedAt}",and(synced_at.eq."${after.syncedAt}",id.gt.${after.id})`,
      );
    }

    const { data, error } = await query;
    if (error) throw new RemoteError(`Lecture des séances impossible : ${error.message}`, error);

    const lastRow = data.at(-1);
    const rows: PullPage["rows"] = [];
    let invalid = 0;
    for (const row of data) {
      const parsed = parseWorkoutDocument(row.data);
      if (parsed.ok) rows.push({ workout: parsed.workout, syncedAt: row.synced_at });
      else invalid += 1;
    }
    return {
      rows,
      invalid,
      last: lastRow ? { syncedAt: lastRow.synced_at, id: lastRow.id } : null,
      hasMore: data.length === limit,
    };
  }

  async push(userId: string, workout: Workout): Promise<void> {
    const { error } = await this.client.from("workouts").upsert(
      {
        user_id: userId,
        id: workout.id,
        date: workout.date,
        data: workout as unknown as TablesInsert<"workouts">["data"],
        created_at: workout.createdAt,
        updated_at: workout.updatedAt,
        deleted_at: workout.deletedAt,
      },
      { onConflict: "user_id,id" },
    );
    if (error) throw new RemoteError(`Envoi de la séance impossible : ${error.message}`, error);
  }

  async pullLibrary(after: PullCursor | null, limit: number): Promise<LibraryPullPage> {
    let query = this.client
      .from("library_items")
      .select("id, kind, data, synced_at")
      .order("synced_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(limit);
    if (after) {
      query = query.or(
        `synced_at.gt."${after.syncedAt}",and(synced_at.eq."${after.syncedAt}",id.gt.${after.id})`,
      );
    }

    const { data, error } = await query;
    if (error) {
      throw new RemoteError(`Lecture de la bibliothèque impossible : ${error.message}`, error);
    }

    const lastRow = data.at(-1);
    const rows: LibraryPullPage["rows"] = [];
    let invalid = 0;
    for (const row of data) {
      const entry = parseLibraryEntry(row.kind, row.data);
      if (entry) rows.push({ entry, syncedAt: row.synced_at });
      else invalid += 1;
    }
    return {
      rows,
      invalid,
      last: lastRow ? { syncedAt: lastRow.synced_at, id: lastRow.id } : null,
      hasMore: data.length === limit,
    };
  }

  async pushLibrary(userId: string, entry: LibraryEntry): Promise<void> {
    const { doc } = entry;
    const { error } = await this.client.from("library_items").upsert(
      {
        user_id: userId,
        id: doc.id,
        kind: entry.kind,
        data: doc as unknown as TablesInsert<"library_items">["data"],
        created_at: doc.createdAt,
        updated_at: doc.updatedAt,
        deleted_at: doc.deletedAt,
      },
      { onConflict: "user_id,id" },
    );
    if (error) {
      throw new RemoteError(`Envoi de la bibliothèque impossible : ${error.message}`, error);
    }
  }
}
