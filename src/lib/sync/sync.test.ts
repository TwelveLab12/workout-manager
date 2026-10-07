// @vitest-environment node
import "fake-indexeddb/auto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createWorkout } from "@/domain/operations";
import type { Workout } from "@/domain/workout";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { PgliteRemoteStore } from "@/test/pglite-remote-store";
import { createSupabaseTestDatabase, type SupabaseTestDatabase } from "@/test/supabase-database";
import { DexieLocalSyncStore } from "./local-sync-store";
import { RemoteError, type PullCursor, type PullPage, type RemoteWorkoutStore } from "./remote";
import { syncOnce } from "./sync";

// Deux appareils (deux bases Dexie) et un serveur (le vrai SQL de la migration, dans PGlite).
// Les horloges sont fixées : « la plus récente gagne » doit se vérifier sans dépendre de l'heure.

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";
const W1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const W2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const W3 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const T0 = "2026-10-07T12:00:00.000Z";
const T1 = "2026-10-07T12:05:00.000Z";
const T2 = "2026-10-07T12:10:00.000Z";
const T3 = "2026-10-07T12:15:00.000Z";

let server: SupabaseTestDatabase;
beforeAll(async () => {
  server = await createSupabaseTestDatabase();
});
afterAll(async () => {
  await server.db.close();
});
beforeEach(async () => {
  await server.reset([ALICE, BOB]);
});

interface Device {
  db: WorkoutDatabase;
  repository: DexieWorkoutRepository;
  local: DexieLocalSyncStore;
}
const devices: Device[] = [];
function device(): Device {
  const db = new WorkoutDatabase(crypto.randomUUID());
  const repository = new DexieWorkoutRepository(db);
  const created = { db, repository, local: new DexieLocalSyncStore(db, repository) };
  devices.push(created);
  return created;
}
afterEach(() => {
  for (const { db } of devices.splice(0)) db.close();
});

const workout = (id: string, over: Partial<Workout> = {}): Workout => ({
  ...createWorkout({ id, date: "2026-10-07", now: T0, name: "Séance" }),
  ...over,
});
const remoteFor = (sub: string) => new PgliteRemoteStore(server, sub);
const sync = (d: Device, sub = ALICE, remote: RemoteWorkoutStore = remoteFor(sub)) =>
  syncOnce({ local: d.local, remote, userId: sub });
const serverNames = async (sub = ALICE) =>
  (
    await server.as<{ id: string; name: string }>(
      sub,
      "select id, data->>'name' as name from public.workouts order by id",
    )
  ).rows;
const localName = async (d: Device, id: string) =>
  (await d.repository.listAllIncludingDeleted()).find((w) => w.id === id)?.name;

/** Un serveur qui délègue, avec de quoi le contrarier. */
class FlakyRemote implements RemoteWorkoutStore {
  pushes = 0;
  private readonly inner: RemoteWorkoutStore;
  private readonly options: { failPushAt?: number; pageLimit?: number; failPull?: boolean };
  constructor(
    inner: RemoteWorkoutStore,
    options: { failPushAt?: number; pageLimit?: number; failPull?: boolean },
  ) {
    this.inner = inner;
    this.options = options;
  }
  pull(after: PullCursor | null, limit: number): Promise<PullPage> {
    if (this.options.failPull) return Promise.reject(new RemoteError("réseau coupé"));
    return this.inner.pull(after, Math.min(limit, this.options.pageLimit ?? limit));
  }
  push(userId: string, w: Workout): Promise<void> {
    this.pushes += 1;
    if (this.pushes === this.options.failPushAt)
      return Promise.reject(new RemoteError("réseau coupé"));
    return this.inner.push(userId, w);
  }
}

describe("premier envoi et lecture sur un second appareil", () => {
  it("envoie toutes les séances locales au serveur", async () => {
    const a = device();
    await a.repository.save(workout(W1));
    await a.repository.save(workout(W2));
    const result = await sync(a);
    expect(result).toMatchObject({ pushed: 2, invalid: 0 });
    expect((await serverNames()).map((r) => r.id)).toEqual([W1, W2]);
  });

  it("un second appareil reçoit tout, sans rien renvoyer", async () => {
    const a = device();
    const b = device();
    await a.repository.save(workout(W1, { name: "Pecs" }));
    await a.repository.save(workout(W2, { name: "Dos" }));
    await sync(a);

    const result = await sync(b);
    expect(result).toMatchObject({ pulled: 2, pushed: 0 });
    expect(await localName(b, W1)).toBe("Pecs");
    expect(await localName(b, W2)).toBe("Dos");
  });

  it("est idempotente : relancer n'envoie rien de plus", async () => {
    const a = device();
    await a.repository.save(workout(W1));
    await sync(a);
    expect(await sync(a)).toMatchObject({ pushed: 0 });
    expect(await sync(a)).toMatchObject({ pushed: 0 });
  });

  it("envoie aussi les séances importées d'une sauvegarde", async () => {
    const a = device();
    await a.repository.saveIfNewer(workout(W1, { name: "Importée" }));
    expect(await sync(a)).toMatchObject({ pushed: 1 });
    expect((await serverNames())[0]?.name).toBe("Importée");
  });
});

describe("modifications et conflits (la plus récente gagne)", () => {
  it("une modification passe d'un appareil à l'autre", async () => {
    const a = device();
    const b = device();
    await a.repository.save(workout(W1, { name: "Avant" }));
    await sync(a);
    await sync(b);

    await a.repository.save(workout(W1, { name: "Après", updatedAt: T1 }));
    await sync(a);
    expect(await sync(b)).toMatchObject({ pushed: 0 });
    expect(await localName(b, W1)).toBe("Après");
  });

  it("deux appareils qui modifient la même séance hors ligne convergent sur la plus récente", async () => {
    const a = device();
    const b = device();
    await a.repository.save(workout(W1, { name: "Départ" }));
    await sync(a);
    await sync(b);

    await a.repository.save(workout(W1, { name: "Version A", updatedAt: T1 }));
    await b.repository.save(workout(W1, { name: "Version B", updatedAt: T2 }));
    await sync(a); // le serveur a T1
    await sync(b); // B lit T1 (plus ancien que le sien) puis envoie T2
    await sync(a); // A reçoit T2

    expect((await serverNames())[0]?.name).toBe("Version B");
    expect(await localName(a, W1)).toBe("Version B");
    expect(await localName(b, W1)).toBe("Version B");
  });

  it("même résultat quel que soit l'ordre des synchronisations", async () => {
    const a = device();
    const b = device();
    await a.repository.save(workout(W1, { name: "Départ" }));
    await sync(a);
    await sync(b);

    await a.repository.save(workout(W1, { name: "Version A", updatedAt: T1 }));
    await b.repository.save(workout(W1, { name: "Version B", updatedAt: T2 }));
    await sync(b); // le serveur a T2
    await sync(a); // A lit T2, plus récent que sa version : elle est remplacée, rien n'est envoyé

    expect((await serverNames())[0]?.name).toBe("Version B");
    expect(await localName(a, W1)).toBe("Version B");
  });

  it("une suppression se propage et une modification plus ancienne ne ressuscite pas la séance", async () => {
    const a = device();
    const b = device();
    const c = device();
    await a.repository.save(workout(W1, { name: "À supprimer" }));
    await sync(a);
    await sync(b);
    await sync(c);

    await a.repository.delete(W1, T3);
    await c.repository.save(workout(W1, { name: "Modifiée hors ligne", updatedAt: T2 }));
    await sync(a);
    await sync(b);
    expect(await b.repository.get(W1)).toBeUndefined();
    expect((await b.repository.listAllIncludingDeleted()).find((w) => w.id === W1)?.deletedAt).toBe(
      T3,
    );

    await sync(c); // la suppression, plus récente, l'emporte sur l'édition de C
    expect(await c.repository.get(W1)).toBeUndefined();
    const row = await server.as<{ deleted_at: Date | null }>(
      ALICE,
      "select deleted_at from public.workouts",
    );
    expect(row.rows[0]?.deleted_at?.toISOString()).toBe(T3);
  });
});

describe("lecture incrémentale", () => {
  it("lit par pages et reçoit tout", async () => {
    const a = device();
    const b = device();
    const ids = [
      W1,
      W2,
      W3,
      "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
    ];
    for (const id of ids) await a.repository.save(workout(id));
    await sync(a);

    const result = await sync(b, ALICE, new FlakyRemote(remoteFor(ALICE), { pageLimit: 2 }));
    expect(result.pulled).toBe(5);
    expect((await b.repository.list()).map((w) => w.id).sort()).toEqual([...ids].sort());
  });

  it("ne perd aucune séance quand plusieurs ont exactement la même horloge serveur", async () => {
    const b = device();
    const ids = [W1, W2, W3];
    // Écritures en bloc d'un même instant : le déclencheur est suspendu pour fixer l'horloge.
    await server.db.exec("alter table public.workouts disable trigger workouts_guard");
    for (const id of ids) {
      const w = workout(id, { name: id });
      await server.db.query(
        `insert into public.workouts (user_id, id, date, data, created_at, updated_at, synced_at)
         values ($1, $2, $3, $4::jsonb, $5, $6, '2026-10-07T12:00:00.123456Z')`,
        [ALICE, w.id, w.date, JSON.stringify(w), w.createdAt, w.updatedAt],
      );
    }
    await server.db.exec("alter table public.workouts enable trigger workouts_guard");

    // Pages d'une seule ligne : chaque saut de page tombe au milieu des égalités.
    const result = await sync(b, ALICE, new FlakyRemote(remoteFor(ALICE), { pageLimit: 1 }));
    expect(result.pulled).toBe(3);
    expect((await b.repository.list()).map((w) => w.id).sort()).toEqual(ids);
  });

  it("avance son curseur : la passe suivante ne relit presque rien de neuf", async () => {
    const a = device();
    const b = device();
    await a.repository.save(workout(W1));
    await sync(a);
    await sync(b);
    expect(await b.local.getCursor(ALICE)).not.toBeNull();

    await a.repository.save(workout(W2, { name: "Nouvelle" }));
    await sync(a);
    await sync(b);
    expect(await localName(b, W2)).toBe("Nouvelle");
  });

  it("rattrape une écriture validée en retard, grâce au recoupement de la lecture", async () => {
    const a = device();
    const b = device();
    await a.repository.save(workout(W1));
    await sync(a);
    await sync(b);

    // Une écriture dont l'horloge serveur est antérieure de 2 s au curseur de B (transaction lente).
    await server.db.exec("alter table public.workouts disable trigger workouts_guard");
    const late = workout(W2, { name: "En retard" });
    await server.db.query(
      `insert into public.workouts (user_id, id, date, data, created_at, updated_at, synced_at)
       values ($1, $2, $3, $4::jsonb, $5, $6, now() - interval '2 seconds')`,
      [ALICE, late.id, late.date, JSON.stringify(late), late.createdAt, late.updatedAt],
    );
    await server.db.exec("alter table public.workouts enable trigger workouts_guard");

    await sync(b);
    expect(await localName(b, W2)).toBe("En retard");
  });

  it("écarte un document invalide du serveur sans bloquer les autres, et passe outre au curseur", async () => {
    const a = device();
    const b = device();
    await a.repository.save(workout(W1, { name: "Valide" }));
    await sync(a);
    // Une ligne qui respecte les contraintes de la base mais pas le format de l'application.
    const bad = { ...workout(W3), items: [{ type: "superset", id: "x" }] };
    await server.db.query(
      `insert into public.workouts (user_id, id, date, data, created_at, updated_at)
       values ($1, $2, $3, $4::jsonb, $5, $6)`,
      [ALICE, bad.id, bad.date, JSON.stringify(bad), bad.createdAt, bad.updatedAt],
    );

    const first = await sync(b, ALICE, new FlakyRemote(remoteFor(ALICE), { pageLimit: 1 }));
    expect(first).toMatchObject({ pulled: 1, invalid: 1 });
    expect(await localName(b, W1)).toBe("Valide");
    expect(await localName(b, W3)).toBeUndefined();
  });
});

describe("pannes", () => {
  it("une erreur de lecture ne change rien en local", async () => {
    const a = device();
    await a.repository.save(workout(W1));
    await expect(
      sync(a, ALICE, new FlakyRemote(remoteFor(ALICE), { failPull: true })),
    ).rejects.toBeInstanceOf(RemoteError);
    expect(await a.local.getCursor(ALICE)).toBeNull();
    expect((await a.repository.list()).length).toBe(1);
  });

  it("une coupure en plein envoi laisse le reste à envoyer, et la passe suivante l'achève", async () => {
    const a = device();
    for (const id of [W1, W2, W3]) await a.repository.save(workout(id));

    const flaky = new FlakyRemote(remoteFor(ALICE), { failPushAt: 2 });
    await expect(sync(a, ALICE, flaky)).rejects.toBeInstanceOf(RemoteError);
    expect(await serverNames()).toHaveLength(1);

    expect(await sync(a)).toMatchObject({ pushed: 2 });
    expect(await serverNames()).toHaveLength(3);
  });

  it("une modification faite pendant la coupure est envoyée à la reprise", async () => {
    const a = device();
    await a.repository.save(workout(W1, { name: "Avant" }));
    await sync(a);
    await a.repository.save(workout(W1, { name: "Hors ligne", updatedAt: T1 }));
    await expect(
      sync(a, ALICE, new FlakyRemote(remoteFor(ALICE), { failPull: true })),
    ).rejects.toThrow();
    await sync(a);
    expect((await serverNames())[0]?.name).toBe("Hors ligne");
  });
});

describe("comptes", () => {
  it("un appareil ne reçoit jamais les séances d'un autre compte", async () => {
    const a = device();
    const b = device();
    await a.repository.save(workout(W1, { name: "À Alice" }));
    await sync(a, ALICE);

    expect(await sync(b, BOB)).toMatchObject({ pulled: 0, pushed: 0 });
    expect(await b.repository.list()).toEqual([]);
  });

  it("l'état de synchro est propre à chaque compte : un autre compte sur le même appareil reçoit tout", async () => {
    const a = device();
    await a.repository.save(workout(W1));
    await sync(a, ALICE);
    // Même appareil, autre compte : rien n'est connu de lui, tout est à envoyer (l'interface doit le demander).
    expect(await sync(a, BOB)).toMatchObject({ pushed: 1 });
    expect((await serverNames(BOB)).map((r) => r.id)).toEqual([W1]);
    expect((await serverNames(ALICE)).map((r) => r.id)).toEqual([W1]);
  });
});
