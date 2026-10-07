import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { createWorkout } from "@/domain/operations";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { checkConsent, forgetAccount, grantConsent } from "./consent";
import { DexieLocalSyncStore } from "./local-sync-store";

const T0 = "2026-10-07T12:00:00.000Z";
const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";
const W1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const W2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const databases: WorkoutDatabase[] = [];
function setup() {
  const db = new WorkoutDatabase(crypto.randomUUID());
  databases.push(db);
  const repository = new DexieWorkoutRepository(db);
  return { db, repository, local: new DexieLocalSyncStore(db, repository) };
}
afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});
const workout = (id: string) => createWorkout({ id, date: "2026-10-07", now: T0 });

describe("checkConsent", () => {
  it("n'a rien à demander sur un appareil vide : tout est envoyé, sans question", async () => {
    const { db } = setup();
    expect(await checkConsent(db, ALICE)).toEqual({ status: "granted", consent: "send" });
  });

  it("demande quand l'appareil contient des séances et que le compte n'a rien décidé", async () => {
    const { db, repository } = setup();
    await repository.save(workout(W1));
    await repository.save(workout(W2));
    expect(await checkConsent(db, ALICE)).toEqual({
      status: "needed",
      localCount: 2,
      otherAccount: false,
    });
  });

  it("compte aussi les séances supprimées, que le premier envoi emporterait", async () => {
    const { db, repository } = setup();
    await repository.save(workout(W1));
    await repository.delete(W1, "2026-10-07T13:00:00.000Z");
    expect((await checkConsent(db, ALICE)).status).toBe("needed");
  });

  it("ne redemande pas une fois le choix fait", async () => {
    const { db, repository } = setup();
    await repository.save(workout(W1));
    await grantConsent(db, ALICE, "send");
    expect(await checkConsent(db, ALICE)).toEqual({ status: "granted", consent: "send" });
  });

  it("signale un appareil déjà relié à un autre compte", async () => {
    const { db, repository } = setup();
    await repository.save(workout(W1));
    await grantConsent(db, ALICE, "send");
    expect(await checkConsent(db, BOB)).toEqual({
      status: "needed",
      localCount: 1,
      otherAccount: true,
    });
  });

  it("ne prend pas pour « autre compte » le compte lui-même, ni ses curseurs de lecture", async () => {
    const { db, repository, local } = setup();
    await repository.save(workout(W1));
    await local.setCursor(ALICE, "curseur");
    expect(await checkConsent(db, ALICE)).toMatchObject({ status: "needed", otherAccount: false });
  });
});

describe("grantConsent", () => {
  it("« envoyer » laisse les séances à envoyer à la première passe", async () => {
    const { db, repository, local } = setup();
    await repository.save(workout(W1));
    await grantConsent(db, ALICE, "send");
    expect((await local.knownRemote(ALICE)).size).toBe(0);
  });

  it("« garder » note toutes les séances actuelles comme déjà connues : elles ne partent pas", async () => {
    const { db, repository, local } = setup();
    await repository.save(workout(W1));
    await repository.save(workout(W2));
    await repository.delete(W2, "2026-10-07T13:00:00.000Z");
    await grantConsent(db, ALICE, "keep");

    const known = await local.knownRemote(ALICE);
    expect([...known.keys()].sort()).toEqual([W1, W2]);
    const stored = await repository.listAllIncludingDeleted();
    for (const w of stored) expect(known.get(w.id)).toBe(w.updatedAt);
  });

  it("« garder » n'empêche pas d'envoyer une séance modifiée ensuite", async () => {
    const { db, repository, local } = setup();
    await repository.save(workout(W1));
    await grantConsent(db, ALICE, "keep");
    await repository.save({ ...workout(W1), updatedAt: "2026-10-07T14:00:00.000Z" });
    const known = await local.knownRemote(ALICE);
    const [stored] = await local.listAll();
    expect(Date.parse(stored?.updatedAt ?? "")).toBeGreaterThan(Date.parse(known.get(W1) ?? ""));
  });

  it("n'agit que pour le compte donné", async () => {
    const { db, repository, local } = setup();
    await repository.save(workout(W1));
    await grantConsent(db, ALICE, "keep");
    expect((await local.knownRemote(BOB)).size).toBe(0);
  });
});

describe("forgetAccount", () => {
  it("efface l'état de synchro, le curseur et le choix du compte, pas ceux des autres ni les séances", async () => {
    const { db, repository, local } = setup();
    await repository.save(workout(W1));
    await grantConsent(db, ALICE, "keep");
    await grantConsent(db, BOB, "keep");
    await local.setCursor(ALICE, "a");
    await local.setCursor(BOB, "b");

    await forgetAccount(db, ALICE);

    expect((await local.knownRemote(ALICE)).size).toBe(0);
    expect(await local.getCursor(ALICE)).toBeNull();
    expect((await local.knownRemote(BOB)).size).toBe(1);
    expect(await local.getCursor(BOB)).toBe("b");
    expect(await repository.list()).toHaveLength(1);
    // Un futur compte (même identifiant) serait de nouveau interrogé.
    expect((await checkConsent(db, ALICE)).status).toBe("needed");
  });
});
