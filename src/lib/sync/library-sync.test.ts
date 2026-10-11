// @vitest-environment node
import "fake-indexeddb/auto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  APP_DEFAULTS,
  createLibraryExercise,
  SETTINGS_ID,
  type LibraryExercise,
} from "@/domain/exercise-library";
import {
  listLibrary,
  loadEquipment,
  loadGlobalDefaults,
  removeLibraryExercise,
  saveEquipment,
  saveGlobalDefaults,
  saveLibraryExercise,
} from "@/lib/exercise-library/exercise-library-store";
import { WorkoutDatabase } from "@/lib/repositories/dexie-workout-repository";
import { PgliteRemoteStore } from "@/test/pglite-remote-store";
import { createSupabaseTestDatabase, type SupabaseTestDatabase } from "@/test/supabase-database";
import { syncLibraryOnce } from "./library-sync";
import { DexieLocalLibrarySyncStore } from "./local-library-sync-store";

// Deux appareils (deux bases Dexie) et un serveur (le vrai SQL de la migration, dans PGlite),
// comme sync.test.ts pour les séances. Les écritures locales passent par les vraies fonctions de
// la bibliothèque : elles posent l'horloge des réglages elles-mêmes, qu'on fixe en la simulant.

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";
const E1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const E2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const T0 = "2026-10-11T12:00:00.000Z";
const T1 = "2026-10-11T12:05:00.000Z";
const T2 = "2026-10-11T12:10:00.000Z";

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
  local: DexieLocalLibrarySyncStore;
}
const devices: Device[] = [];
function device(): Device {
  const db = new WorkoutDatabase(crypto.randomUUID());
  const created = { db, local: new DexieLocalLibrarySyncStore(db) };
  devices.push(created);
  return created;
}
afterEach(() => {
  for (const { db } of devices.splice(0)) db.close();
});

const exercise = (id: string, name: string, over: Partial<LibraryExercise> = {}) => ({
  ...createLibraryExercise({ id, now: T0, name }),
  ...over,
});
const sync = (d: Device, sub = ALICE) =>
  syncLibraryOnce({ local: d.local, remote: new PgliteRemoteStore(server, sub), userId: sub });
const serverRows = async (sub = ALICE) =>
  (
    await server.as<{ id: string; kind: string; name: string | null }>(
      sub,
      "select id, kind, data->>'name' as name from public.library_items order by kind, id",
    )
  ).rows;
const names = async (d: Device) =>
  (await listLibrary(d.db))
    .filter((row) => row.deletedAt === null)
    .map((row) => row.name)
    .sort();

describe("exercices", () => {
  it("envoie la bibliothèque locale, et un second appareil la reçoit sans rien renvoyer", async () => {
    const a = device();
    const b = device();
    await saveLibraryExercise(
      a.db,
      exercise(E1, "Pec fly", { variants: [{ id: "v", name: "Haute" }] }),
    );
    await saveLibraryExercise(a.db, exercise(E2, "Dips"));
    expect(await sync(a)).toMatchObject({ pushed: 2, invalid: 0 });
    expect((await serverRows()).map((row) => row.name)).toEqual(["Pec fly", "Dips"]);

    expect(await sync(b)).toMatchObject({ pulled: 2, pushed: 0 });
    expect(await names(b)).toEqual(["Dips", "Pec fly"]);
    expect((await listLibrary(b.db)).find((row) => row.id === E1)?.variants).toEqual([
      { id: "v", name: "Haute" },
    ]);
  });

  it("est idempotente", async () => {
    const a = device();
    await saveLibraryExercise(a.db, exercise(E1, "Pec fly"));
    await sync(a);
    expect(await sync(a)).toMatchObject({ pushed: 0 });
  });

  it("une modification passe d'un appareil à l'autre, la plus récente gagne", async () => {
    const a = device();
    const b = device();
    await saveLibraryExercise(a.db, exercise(E1, "Départ"));
    await sync(a);
    await sync(b);
    await saveLibraryExercise(a.db, exercise(E1, "Version A", { updatedAt: T1 }));
    await saveLibraryExercise(b.db, exercise(E1, "Version B", { updatedAt: T2 }));
    await sync(a);
    await sync(b);
    await sync(a);
    expect((await serverRows())[0]?.name).toBe("Version B");
    expect(await names(a)).toEqual(["Version B"]);
    expect(await names(b)).toEqual(["Version B"]);
  });

  it("une suppression se propage, et une modification plus ancienne ne ressuscite pas l'exercice", async () => {
    const a = device();
    const b = device();
    await saveLibraryExercise(a.db, exercise(E1, "Dips"));
    await sync(a);
    await sync(b);
    await removeLibraryExercise(a.db, E1, T2);
    await saveLibraryExercise(b.db, exercise(E1, "Dips modifié", { updatedAt: T1 }));
    await sync(a);
    await sync(b);
    expect(await names(b)).toEqual([]);
    expect((await listLibrary(b.db))[0]?.deletedAt).toBe(T2);
  });

  it("reprend après un échec en route sans rien perdre", async () => {
    const a = device();
    for (const [id, name] of [
      [E1, "Un"],
      [E2, "Deux"],
    ] as const) {
      await saveLibraryExercise(a.db, exercise(id, name));
    }
    const remote = new PgliteRemoteStore(server, ALICE);
    let pushes = 0;
    const flaky = {
      pullLibrary: remote.pullLibrary.bind(remote),
      pushLibrary: (userId: string, entry: Parameters<typeof remote.pushLibrary>[1]) => {
        pushes += 1;
        return pushes === 2
          ? Promise.reject(new Error("réseau coupé"))
          : remote.pushLibrary(userId, entry);
      },
    };
    await expect(
      syncLibraryOnce({ local: a.local, remote: flaky, userId: ALICE }),
    ).rejects.toThrow();
    expect(await sync(a)).toMatchObject({ pushed: 1 });
    expect(await serverRows()).toHaveLength(2);
  });
});

describe("réglages", () => {
  it("n'envoie rien tant que rien n'a été réglé", async () => {
    const a = device();
    expect(await sync(a)).toMatchObject({ pushed: 0 });
    expect(await serverRows()).toEqual([]);
  });

  it("envoie les réglages par défaut et le matériel en un seul document", async () => {
    const a = device();
    await saveGlobalDefaults(a.db, { ...APP_DEFAULTS, reps: 12, restSec: 90 });
    await saveEquipment(a.db, ["Barre", "Landmine"]);
    expect(await sync(a)).toMatchObject({ pushed: 1 });
    expect(await serverRows()).toEqual([{ id: SETTINGS_ID, kind: "settings", name: null }]);
  });

  it("un second appareil reçoit les réglages", async () => {
    const a = device();
    const b = device();
    await saveGlobalDefaults(a.db, { ...APP_DEFAULTS, unit: "lb", reps: 10 });
    await saveEquipment(a.db, ["Barre", "Landmine"]);
    await sync(a);
    await sync(b);
    expect(await loadGlobalDefaults(b.db)).toMatchObject({ unit: "lb", reps: 10 });
    expect(await loadEquipment(b.db)).toEqual(["Barre", "Landmine"]);
    // Reçus du serveur : rien à renvoyer.
    expect(await sync(b)).toMatchObject({ pushed: 0 });
  });

  it("les plus récents réglages gagnent, document entier", async () => {
    const a = device();
    const b = device();
    await saveGlobalDefaults(a.db, { ...APP_DEFAULTS, reps: 10 });
    await sync(a);
    await sync(b);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await saveEquipment(b.db, ["Barre"]);
    await sync(b);
    await sync(a);
    expect(await loadEquipment(a.db)).toEqual(["Barre"]);
    expect(await loadGlobalDefaults(a.db)).toMatchObject({ reps: 10 });
  });
});

describe("le serveur", () => {
  it("cloisonne les comptes : Bob ne voit rien de ce qu'Alice a envoyé", async () => {
    const a = device();
    await saveLibraryExercise(a.db, exercise(E1, "Pec fly"));
    await sync(a);
    expect(await serverRows(BOB)).toEqual([]);
    const bob = device();
    expect(await sync(bob, BOB)).toMatchObject({ pulled: 0 });
  });

  it("refuse un document de réglages qui n'a pas l'identifiant fixe, et un autre exercice qui l'aurait", async () => {
    const bad = (kind: string, id: string) =>
      server.as(
        ALICE,
        `insert into public.library_items (id, kind, data, created_at, updated_at)
         values ($1, $2, $3::jsonb, $4, $4)`,
        [id, kind, JSON.stringify({ id, createdAt: T0, updatedAt: T0, deletedAt: null }), T0],
      );
    await expect(bad("settings", E1)).rejects.toThrow();
    await expect(bad("exercise", SETTINGS_ID)).rejects.toThrow();
  });

  it("n'applique pas une écriture plus ancienne que celle en place", async () => {
    const a = device();
    await saveLibraryExercise(a.db, exercise(E1, "Récent", { updatedAt: T2 }));
    await sync(a);
    const old = device();
    await saveLibraryExercise(old.db, exercise(E1, "Ancien", { updatedAt: T1 }));
    // L'appareil lit d'abord (T2 plus récent : il remplace sa copie), rien d'ancien n'est envoyé.
    await sync(old);
    expect((await serverRows())[0]?.name).toBe("Récent");
    expect(await names(old)).toEqual(["Récent"]);
  });
});
