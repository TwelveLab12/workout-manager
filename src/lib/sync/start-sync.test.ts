// @vitest-environment node
import "fake-indexeddb/auto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createWorkout } from "@/domain/operations";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { PgliteRemoteStore } from "@/test/pglite-remote-store";
import { createSupabaseTestDatabase, type SupabaseTestDatabase } from "@/test/supabase-database";
import { startSync, type SyncEnvironment } from "./start-sync";

const ALICE = "11111111-1111-4111-8111-111111111111";
const W1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const W2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

let server: SupabaseTestDatabase;
beforeAll(async () => {
  server = await createSupabaseTestDatabase();
});
afterAll(async () => {
  await server.db.close();
});
beforeEach(async () => {
  await server.reset([ALICE]);
});

const databases: WorkoutDatabase[] = [];
afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

/** Un environnement que le test pilote : réseau, retour sur l'application. */
function fakeEnvironment(online = true) {
  const onlineListeners = new Set<(online: boolean) => void>();
  const visibleListeners = new Set<() => void>();
  const env: SyncEnvironment = {
    isOnline: () => online,
    onOnlineChange: (l) => (onlineListeners.add(l), () => onlineListeners.delete(l)),
    onVisible: (l) => (visibleListeners.add(l), () => visibleListeners.delete(l)),
  };
  return {
    env,
    setOnline(next: boolean) {
      online = next;
      for (const l of onlineListeners) l(next);
    },
    show() {
      for (const l of visibleListeners) l();
    },
    listenerCount: () => onlineListeners.size + visibleListeners.size,
  };
}

function setup(online = true) {
  const db = new WorkoutDatabase(crypto.randomUUID());
  databases.push(db);
  const repository = new DexieWorkoutRepository(db);
  const environment = fakeEnvironment(online);
  const runtime = startSync({
    userId: ALICE,
    db,
    repository,
    remote: new PgliteRemoteStore(server, ALICE),
    env: environment.env,
    controller: { debounceMs: 20, retryBaseMs: 20 },
  });
  return { db, repository, environment, runtime };
}

const workout = (id: string) =>
  createWorkout({ id, date: "2026-10-07", now: "2026-10-07T12:00:00.000Z", name: id });
const serverIds = async () =>
  (await server.as<{ id: string }>(ALICE, "select id from public.workouts order by id")).rows.map(
    (r) => r.id,
  );
const until = async (check: () => Promise<boolean>) => {
  for (let i = 0; i < 100; i++) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("délai dépassé");
};

describe("startSync", () => {
  it("fait une première passe tout de suite : les séances locales partent", async () => {
    const { repository, runtime } = setup();
    await repository.save(workout(W1));
    runtime.controller.requestSync();
    await until(async () => (await serverIds()).length === 1);
    expect(await serverIds()).toEqual([W1]);
    runtime.stop();
  });

  it("envoie chaque nouvelle écriture locale sans qu'on le demande", async () => {
    const { repository, runtime } = setup();
    await until(async () => runtime.controller.getState().lastSyncedAt !== null);
    await repository.save(workout(W2));
    await until(async () => (await serverIds()).includes(W2));
    runtime.stop();
  });

  it("repart quand le réseau revient, et rien ne part tant qu'il est coupé", async () => {
    const { repository, environment, runtime } = setup(false);
    await repository.save(workout(W1));
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(await serverIds()).toEqual([]);
    expect(runtime.controller.getState().status).toBe("offline");

    environment.setOnline(true);
    await until(async () => (await serverIds()).length === 1);
    runtime.stop();
  });

  it("repart quand l'application redevient visible", async () => {
    const { repository, environment, runtime } = setup();
    await until(async () => runtime.controller.getState().lastSyncedAt !== null);
    // Écriture faite « pendant que l'application dormait » : aucune notification reçue.
    await server.as(
      ALICE,
      `insert into public.workouts (id, date, data, created_at, updated_at) values ($1, '2026-10-07', $2::jsonb, $3, $3)`,
      [W2, JSON.stringify(workout(W2)), "2026-10-07T12:00:00.000Z"],
    );
    environment.show();
    await until(async () => (await repository.list()).some((w) => w.id === W2));
    runtime.stop();
  });

  it("débranche tout à l'arrêt : plus aucune écoute, plus aucun envoi", async () => {
    const { repository, environment, runtime } = setup();
    await until(async () => runtime.controller.getState().lastSyncedAt !== null);
    runtime.stop();
    expect(environment.listenerCount()).toBe(0);

    await repository.save(workout(W1));
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(await serverIds()).toEqual([]);
  });
});
