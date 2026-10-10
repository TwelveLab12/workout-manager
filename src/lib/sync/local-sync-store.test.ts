import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { createWorkout } from "@/domain/operations";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { DexieLocalSyncStore } from "./local-sync-store";

const T0 = "2026-10-07T12:00:00.000Z";
const T1 = "2026-10-07T12:05:00.000Z";
const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";
const W1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const databases: WorkoutDatabase[] = [];
function setup() {
  const db = new WorkoutDatabase(crypto.randomUUID());
  databases.push(db);
  const repository = new DexieWorkoutRepository(db);
  return { db, repository, store: new DexieLocalSyncStore(db, repository) };
}
afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});
const workout = (updatedAt = T0, over = {}) => ({
  ...createWorkout({ id: W1, date: "2026-10-07", now: T0 }),
  updatedAt,
  ...over,
});

describe("DexieLocalSyncStore", () => {
  it("liste aussi les séances supprimées, que la synchro doit envoyer", async () => {
    const { repository, store } = setup();
    await repository.save(workout());
    await repository.delete(W1, T1);
    expect(await repository.list()).toEqual([]);
    expect((await store.listAll()).map((w) => w.deletedAt)).toEqual([T1]);
  });

  it("note la version du serveur à la réception, même si la séance locale est plus récente", async () => {
    const { repository, store } = setup();
    await repository.save(workout(T1, { name: "Locale" }));
    await store.applyRemote(ALICE, workout(T0, { name: "Du serveur" }));

    expect((await repository.get(W1))?.name).toBe("Locale");
    expect((await store.knownRemote(ALICE)).get(W1)).toBe(T0);
  });

  it("remplace la séance locale par une version plus récente du serveur", async () => {
    const { repository, store } = setup();
    await repository.save(workout(T0, { name: "Locale" }));
    await store.applyRemote(ALICE, workout(T1, { name: "Du serveur" }));
    expect((await repository.get(W1))?.name).toBe("Du serveur");
  });

  it("répare une copie locale abîmée de même date (champ « modèle » perdu)", async () => {
    const { repository, store } = setup();
    await repository.save(workout(T1, { name: "Modèle" }));
    await store.applyRemote(ALICE, { ...workout(T1, { name: "Modèle" }), template: true });
    expect((await repository.get(W1))?.template).toBe(true);
  });

  it("garde l'état de synchro et le curseur séparément pour chaque compte", async () => {
    const { store } = setup();
    await store.markSynced(ALICE, W1, T0);
    await store.setCursor(ALICE, "curseur-alice");
    expect(await store.knownRemote(BOB)).toEqual(new Map());
    expect(await store.getCursor(BOB)).toBeNull();
    expect(await store.getCursor(ALICE)).toBe("curseur-alice");
    expect((await store.knownRemote(ALICE)).get(W1)).toBe(T0);
  });

  it("met à jour l'état plutôt que d'en ajouter un second", async () => {
    const { store } = setup();
    await store.markSynced(ALICE, W1, T0);
    await store.markSynced(ALICE, W1, T1);
    expect((await store.knownRemote(ALICE)).get(W1)).toBe(T1);
    expect((await store.knownRemote(ALICE)).size).toBe(1);
  });

  it("n'efface pas l'état de synchro quand une séance locale est remplacée", async () => {
    const { repository, store } = setup();
    await repository.save(workout());
    await store.markSynced(ALICE, W1, T0);
    await repository.save(workout(T1));
    expect((await store.knownRemote(ALICE)).get(W1)).toBe(T0);
  });
});
