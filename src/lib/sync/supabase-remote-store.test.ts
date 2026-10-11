import { describe, expect, it } from "vitest";
import { createLibraryExercise, SETTINGS_ID } from "@/domain/exercise-library";
import { createWorkout } from "@/domain/operations";
import type { AppSupabaseClient } from "@/lib/supabase/client";
import { RemoteError } from "./remote";
import { SupabaseRemoteStore } from "./supabase-remote-store";

// Le magasin n'est qu'une traduction vers `supabase-js` : on vérifie ce qu'il demande et ce qu'il
// fait de la réponse. Le comportement du serveur lui-même est testé sur le vrai SQL (sync.test.ts).

const T0 = "2026-10-07T12:00:00.000Z";
const W1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const W2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const USER = "11111111-1111-4111-8111-111111111111";

type Call = [method: string, args: unknown[]];

/** Un faux client : enregistre la chaîne d'appels, et répond `result` quand on l'attend. */
function fakeClient(result: { data?: unknown; error?: { message: string } | null }) {
  const calls: Call[] = [];
  const response = { data: result.data ?? null, error: result.error ?? null };
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "order", "limit", "or", "upsert"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, args]);
      return builder;
    };
  }
  builder.then = (resolve: (value: typeof response) => unknown) => resolve(response);
  const client = {
    from: (table: string) => {
      calls.push(["from", [table]]);
      return builder;
    },
  } as unknown as AppSupabaseClient;
  return { client, calls };
}

const workout = (id: string, over: Record<string, unknown> = {}) => ({
  ...createWorkout({ id, date: "2026-10-07", now: T0, name: "Séance" }),
  ...over,
});
const row = (id: string, syncedAt: string, data: unknown = workout(id)) => ({
  id,
  data,
  synced_at: syncedAt,
});
const method = (calls: Call[], name: string) => calls.filter(([m]) => m === name);

describe("SupabaseRemoteStore.pull", () => {
  it("lit la table des séances, de la plus ancienne écriture à la plus récente, par pages", async () => {
    const { client, calls } = fakeClient({ data: [] });
    await new SupabaseRemoteStore(client).pull(null, 200);
    expect(calls).toEqual([
      ["from", ["workouts"]],
      ["select", ["id, data, synced_at"]],
      ["order", ["synced_at", { ascending: true }]],
      ["order", ["id", { ascending: true }]],
      ["limit", [200]],
    ]);
  });

  it("reprend strictement après la position donnée (horloge, puis identifiant)", async () => {
    const { client, calls } = fakeClient({ data: [] });
    await new SupabaseRemoteStore(client).pull(
      { syncedAt: "2026-10-07T12:00:00.123456+00:00", id: W1 },
      50,
    );
    expect(method(calls, "or")).toEqual([
      [
        "or",
        [
          `synced_at.gt."2026-10-07T12:00:00.123456+00:00",and(synced_at.eq."2026-10-07T12:00:00.123456+00:00",id.gt.${W1})`,
        ],
      ],
    ]);
  });

  it("rend les séances reçues avec leur horloge, et la position de la dernière ligne", async () => {
    const { client } = fakeClient({
      data: [
        row(W1, "2026-10-07T12:00:01.000001+00:00"),
        row(W2, "2026-10-07T12:00:02.000002+00:00"),
      ],
    });
    const page = await new SupabaseRemoteStore(client).pull(null, 200);
    expect(page.rows.map((r) => [r.workout.id, r.syncedAt])).toEqual([
      [W1, "2026-10-07T12:00:01.000001+00:00"],
      [W2, "2026-10-07T12:00:02.000002+00:00"],
    ]);
    expect(page.last).toEqual({ syncedAt: "2026-10-07T12:00:02.000002+00:00", id: W2 });
    expect(page.invalid).toBe(0);
    expect(page.hasMore).toBe(false);
  });

  it("annonce une page suivante quand la page est pleine", async () => {
    const { client } = fakeClient({
      data: [row(W1, "2026-10-07T12:00:01+00:00"), row(W2, "2026-10-07T12:00:02+00:00")],
    });
    expect((await new SupabaseRemoteStore(client).pull(null, 2)).hasMore).toBe(true);
  });

  it("écarte les documents invalides en les comptant, mais fait avancer la position quand même", async () => {
    const { client } = fakeClient({
      data: [
        row(W1, "2026-10-07T12:00:01+00:00"),
        row(W2, "2026-10-07T12:00:02+00:00", { ...workout(W2), items: [{ type: "superset" }] }),
      ],
    });
    const page = await new SupabaseRemoteStore(client).pull(null, 200);
    expect(page.rows.map((r) => r.workout.id)).toEqual([W1]);
    expect(page.invalid).toBe(1);
    expect(page.last?.id).toBe(W2);
  });

  it("rejette un document qui viole la règle des pauses, même bien formé", async () => {
    const rest = {
      type: "rest",
      id: W2,
      durationSec: 60,
      createdAt: T0,
      updatedAt: T0,
      deletedAt: null,
    };
    const { client } = fakeClient({
      data: [row(W1, "2026-10-07T12:00:01+00:00", { ...workout(W1), items: [rest] })],
    });
    expect((await new SupabaseRemoteStore(client).pull(null, 200)).invalid).toBe(1);
  });

  it("rend une page vide sans position", async () => {
    const { client } = fakeClient({ data: [] });
    expect(await new SupabaseRemoteStore(client).pull(null, 200)).toEqual({
      rows: [],
      invalid: 0,
      last: null,
      hasMore: false,
    });
  });

  it("remonte une erreur du serveur en RemoteError lisible", async () => {
    const { client } = fakeClient({ error: { message: "JWT expired" } });
    const failure = await new SupabaseRemoteStore(client)
      .pull(null, 200)
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(RemoteError);
    expect((failure as RemoteError).message).toContain("JWT expired");
  });
});

describe("SupabaseRemoteStore.push", () => {
  it("envoie la séance en une ligne, document et colonnes concordants, avec le compte et la clé de conflit", async () => {
    const { client, calls } = fakeClient({});
    const w = workout(W1, {
      updatedAt: "2026-10-07T12:05:00.000Z",
      deletedAt: "2026-10-07T12:05:00.000Z",
    });
    await new SupabaseRemoteStore(client).push(USER, w);
    expect(calls).toEqual([
      ["from", ["workouts"]],
      [
        "upsert",
        [
          {
            user_id: USER,
            id: W1,
            date: "2026-10-07",
            data: w,
            created_at: T0,
            updated_at: "2026-10-07T12:05:00.000Z",
            deleted_at: "2026-10-07T12:05:00.000Z",
          },
          { onConflict: "user_id,id" },
        ],
      ],
    ]);
  });

  it("remonte une erreur du serveur en RemoteError", async () => {
    const { client } = fakeClient({
      error: { message: "new row violates row-level security policy" },
    });
    await expect(new SupabaseRemoteStore(client).push(USER, workout(W1))).rejects.toBeInstanceOf(
      RemoteError,
    );
  });
});

describe("SupabaseRemoteStore : bibliothèque", () => {
  const libraryRow = (id: string, kind: string, data: unknown, syncedAt: string) => ({
    id,
    kind,
    data,
    synced_at: syncedAt,
  });
  const exercise = createLibraryExercise({ id: W1, now: T0, name: "Pec fly" });

  it("lit la table des documents, par pages, dans l'ordre des écritures du serveur", async () => {
    const { client, calls } = fakeClient({ data: [] });
    await new SupabaseRemoteStore(client).pullLibrary(null, 200);
    expect(calls).toEqual([
      ["from", ["library_items"]],
      ["select", ["id, kind, data, synced_at"]],
      ["order", ["synced_at", { ascending: true }]],
      ["order", ["id", { ascending: true }]],
      ["limit", [200]],
    ]);
  });

  it("rend les documents reçus, écarte les illisibles en les comptant", async () => {
    const { client } = fakeClient({
      data: [
        libraryRow(W1, "exercise", exercise, "2026-10-11T12:00:01.000001+00:00"),
        libraryRow(W2, "exercise", { id: W2 }, "2026-10-11T12:00:02.000002+00:00"),
        libraryRow(SETTINGS_ID, "inconnu", {}, "2026-10-11T12:00:03.000003+00:00"),
      ],
    });
    const page = await new SupabaseRemoteStore(client).pullLibrary(null, 200);
    expect(page.rows.map((r) => [r.entry.kind, r.entry.doc.id])).toEqual([["exercise", W1]]);
    expect(page.invalid).toBe(2);
    expect(page.last).toEqual({ syncedAt: "2026-10-11T12:00:03.000003+00:00", id: SETTINGS_ID });
  });

  it("envoie un document en une ligne, sa sorte et ses colonnes concordantes", async () => {
    const { client, calls } = fakeClient({});
    await new SupabaseRemoteStore(client).pushLibrary(USER, { kind: "exercise", doc: exercise });
    expect(calls).toEqual([
      ["from", ["library_items"]],
      [
        "upsert",
        [
          {
            user_id: USER,
            id: W1,
            kind: "exercise",
            data: exercise,
            created_at: T0,
            updated_at: T0,
            deleted_at: null,
          },
          { onConflict: "user_id,id" },
        ],
      ],
    ]);
  });

  it("remonte les erreurs du serveur en RemoteError", async () => {
    const { client } = fakeClient({ error: { message: "relation does not exist" } });
    const store = new SupabaseRemoteStore(client);
    await expect(store.pullLibrary(null, 10)).rejects.toBeInstanceOf(RemoteError);
    await expect(
      store.pushLibrary(USER, { kind: "exercise", doc: exercise }),
    ).rejects.toBeInstanceOf(RemoteError);
  });
});
