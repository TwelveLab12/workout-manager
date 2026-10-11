import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_EQUIPMENT } from "@/domain/equipment";
import { APP_DEFAULTS, createLibraryExercise } from "@/domain/exercise-library";
import { WorkoutDatabase } from "@/lib/repositories/dexie-workout-repository";
import {
  listLibrary,
  loadEquipment,
  loadGlobalDefaults,
  removeLibraryExercise,
  saveEquipment,
  saveGlobalDefaults,
  saveLibraryExercise,
} from "./exercise-library-store";

const T = "2026-10-11T10:00:00.000Z";
const databases: WorkoutDatabase[] = [];
function database() {
  const db = new WorkoutDatabase(crypto.randomUUID());
  databases.push(db);
  return db;
}
afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

describe("bibliothèque d'exercices", () => {
  it("enregistre et relit un exercice", async () => {
    const db = database();
    const exercise = createLibraryExercise({
      id: "a",
      now: T,
      name: "Pec fly",
      equipment: "Poulie",
      defaults: { reps: 12, unit: "kg" },
    });
    await saveLibraryExercise(db, exercise);
    expect(await listLibrary(db)).toEqual([exercise]);
  });

  it("supprime logiquement : la ligne reste, datée", async () => {
    const db = database();
    await saveLibraryExercise(db, createLibraryExercise({ id: "a", now: T, name: "Dips" }));
    await removeLibraryExercise(db, "a", "2026-10-12T10:00:00.000Z");
    expect(await listLibrary(db)).toMatchObject([
      { id: "a", deletedAt: "2026-10-12T10:00:00.000Z", updatedAt: "2026-10-12T10:00:00.000Z" },
    ]);
  });

  it("écarte une ligne illisible sans bloquer les autres", async () => {
    const db = database();
    await saveLibraryExercise(db, createLibraryExercise({ id: "a", now: T, name: "Dips" }));
    await db.exercises.put({ id: "abîmé" } as never);
    expect((await listLibrary(db)).map((row) => row.id)).toEqual(["a"]);
  });
});

describe("réglages globaux", () => {
  it("renvoient les valeurs de l'application tant que rien n'est enregistré", async () => {
    expect(await loadGlobalDefaults(database())).toEqual(APP_DEFAULTS);
  });

  it("se retrouvent après enregistrement", async () => {
    const db = database();
    const defaults = { ...APP_DEFAULTS, unit: "lb" as const, reps: 10, restSec: 90 };
    await saveGlobalDefaults(db, defaults);
    expect(await loadGlobalDefaults(db)).toEqual(defaults);
  });
});

describe("matériel", () => {
  it("propose tout le matériel d'origine tant que rien n'est enregistré", async () => {
    expect(await loadEquipment(database())).toEqual([...DEFAULT_EQUIPMENT]);
  });

  it("garde le choix de l'utilisateur, même vide", async () => {
    const db = database();
    await saveEquipment(db, ["Barre", " Landmine "]);
    expect(await loadEquipment(db)).toEqual(["Barre", "Landmine"]);
    await saveEquipment(db, []);
    expect(await loadEquipment(db)).toEqual([]);
  });
});
