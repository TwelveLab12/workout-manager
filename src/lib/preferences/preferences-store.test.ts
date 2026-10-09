import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_PREFERENCES } from "@/domain/preferences";
import { WorkoutDatabase } from "@/lib/repositories/dexie-workout-repository";
import { loadPreferences, savePreferences } from "./preferences-store";

const databases: WorkoutDatabase[] = [];
function setup() {
  const db = new WorkoutDatabase(crypto.randomUUID());
  databases.push(db);
  return db;
}
afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

describe("preferences-store", () => {
  it("donne les défauts sur une base neuve", async () => {
    expect(await loadPreferences(setup())).toEqual(DEFAULT_PREFERENCES);
  });

  it("relit ce qui a été enregistré", async () => {
    const db = setup();
    const saved = { ...DEFAULT_PREFERENCES, soundEnabled: false, keepScreenAwake: true };
    await savePreferences(db, saved);
    expect(await loadPreferences(db)).toEqual(saved);
  });

  it("tolère une ligne abîmée", async () => {
    const db = setup();
    await db.preferences.put({ key: "main", value: { soundEnabled: "oui" } });
    expect(await loadPreferences(db)).toEqual(DEFAULT_PREFERENCES);
  });

  it("migre une base de version 2 sans toucher aux séances", async () => {
    const name = crypto.randomUUID();
    const { default: Dexie } = await import("dexie");
    const old = new Dexie(name);
    old.version(2).stores({
      workouts: "id, date, updatedAt",
      syncState: "[userId+workoutId], userId",
      syncMeta: "key",
    });
    await old.table("workouts").put({ id: "w1", date: "2026-10-07", updatedAt: "x" });
    old.close();

    const db = new WorkoutDatabase(name);
    databases.push(db);
    expect(await db.workouts.get("w1")).toMatchObject({ id: "w1" });
    expect(await loadPreferences(db)).toEqual(DEFAULT_PREFERENCES);
  });
});
