import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import {
  addExercise,
  createExercise,
  createRest,
  createSet,
  createWorkout,
  insertRestAfter,
} from "@/domain/operations";
import type { Workout } from "@/domain/workout";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import {
  BACKUP_SCHEMA_VERSION,
  exportBackup,
  importWorkouts,
  parseBackup,
  parseWorkoutDocument,
} from "./backup";

const T0 = "2026-10-07T12:00:00.000Z";
const T1 = "2026-10-07T12:05:00.000Z";
const uuid = () => crypto.randomUUID();

function sampleWorkout(date = "2026-10-07"): Workout {
  const first = createExercise({
    id: uuid(),
    now: T0,
    exercise: { name: "Développé couché", equipment: "Haltère", description: "Pousse fort" },
    sets: [createSet(uuid(), { reps: 8, weight: 62.5, multiplier: 2, done: true })],
  });
  const second = createExercise({ id: uuid(), now: T0, exercise: { name: "Tirage horizontal" } });
  const base = createWorkout({ id: uuid(), date, now: T0, name: "Haut du corps" });
  const withFirst = addExercise(base, first, T0);
  if (!withFirst.ok) throw new Error("fixture");
  const withSecond = addExercise(withFirst.workout, second, T0);
  if (!withSecond.ok) throw new Error("fixture");
  const withRest = insertRestAfter(
    withSecond.workout,
    first.id,
    createRest({ id: uuid(), now: T0, durationSec: 120 }),
    T0,
  );
  if (!withRest.ok) throw new Error("fixture");
  return withRest.workout;
}

/** Sauvegarde valide dont on peut abîmer un champ à la main. */
function backupOf(workouts: unknown[], overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    app: "workout-manager",
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: T0,
    workouts,
    ...overrides,
  });
}

describe("exportBackup / parseBackup", () => {
  it("fait l'aller-retour sans rien perdre", () => {
    const workouts = [sampleWorkout("2026-10-07"), sampleWorkout("2026-10-01")];
    const result = parseBackup(exportBackup(workouts, T1));
    expect(result).toEqual({ ok: true, workouts });
  });

  it("conserve l'instant de fin d'une séance terminée", () => {
    const finished = { ...sampleWorkout(), endedAt: T1 };
    expect(parseBackup(exportBackup([finished], T1))).toEqual({ ok: true, workouts: [finished] });
  });

  it("conserve le drapeau « modèle » (sinon un modèle importé deviendrait une séance)", () => {
    const model: Workout = { ...sampleWorkout(), template: true };
    expect(parseBackup(exportBackup([model], T1))).toEqual({ ok: true, workouts: [model] });
    expect(parseWorkoutDocument(JSON.parse(JSON.stringify(model)))).toMatchObject({
      ok: true,
      workout: { template: true },
    });
  });

  it("conserve la routine d'origine d'une séance (ADR 0047)", () => {
    const linked: Workout = { ...sampleWorkout(), templateId: uuid() };
    expect(parseBackup(exportBackup([linked], T1))).toEqual({ ok: true, workouts: [linked] });
  });

  it("refuse une routine d'origine qui n'est pas un identifiant", () => {
    const raw = { ...JSON.parse(JSON.stringify(sampleWorkout())), templateId: "routine" };
    expect(parseWorkoutDocument(raw)).toMatchObject({ ok: false });
  });

  it("conserve les champs inconnus d'une version plus récente, à tous les niveaux", () => {
    const base = sampleWorkout();
    const raw = JSON.parse(JSON.stringify(base));
    raw.futur = { a: 1 };
    raw.items[0].futur = true;
    raw.items[0].sets[0].futur = "x";
    raw.items[0].exercise.futur = 3;
    const result = parseWorkoutDocument(raw);
    expect(result).toMatchObject({ ok: true });
    expect(result.ok && JSON.parse(JSON.stringify(result.workout))).toEqual(raw);
  });

  it("lit une sauvegarde d'avant la suppression du pas du poids : le champ est ignoré (ADR 0046)", () => {
    const raw = JSON.parse(JSON.stringify(sampleWorkout()));
    raw.items[0].exercise.weightStep = 1.25;
    // Une valeur que l'ancien schéma refusait ne bloque plus l'import : plus rien ne la lit.
    raw.items[2].exercise.weightStep = 0;
    const result = parseBackup(backupOf([raw]));
    expect(result).toMatchObject({ ok: true });
    // Gardé tel quel, comme tout champ inconnu : un appareil pas encore à jour le relit.
    expect(result.ok && JSON.parse(JSON.stringify(result.workouts[0]))).toEqual(raw);
  });

  it("conserve les variantes de série (libellé, poulie, enchaînement sans pause)", () => {
    const base = sampleWorkout();
    const first = base.items[0];
    if (first?.type !== "exercise") throw new Error("fixture");
    const variant = {
      ...base,
      items: [
        {
          ...first,
          sets: first.sets.map((set) => ({
            ...set,
            label: "Haltères alternés",
            cablePositions: [7, 9],
            restSec: 0,
          })),
        },
        ...base.items.slice(1),
      ],
    };
    expect(parseBackup(exportBackup([variant], T1))).toEqual({ ok: true, workouts: [variant] });
  });

  it("écrit l'application, la version et la date d'export", () => {
    expect(JSON.parse(exportBackup([], T1))).toEqual({
      app: "workout-manager",
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: T1,
      workouts: [],
    });
  });

  it("accepte une sauvegarde vide", () => {
    expect(parseBackup(exportBackup([], T1))).toEqual({ ok: true, workouts: [] });
  });
});

describe("parseBackup : fichiers refusés", () => {
  it("refuse un texte qui n'est pas du JSON", () => {
    expect(parseBackup("pas du json")).toEqual({
      ok: false,
      errors: ["Le fichier n'est pas un JSON valide."],
    });
  });

  it("refuse un JSON qui n'est pas une sauvegarde de l'application", () => {
    for (const json of ["[]", "null", '{"workouts":[]}', backupOf([], { app: "autre-app" })]) {
      expect(parseBackup(json)).toEqual({
        ok: false,
        errors: ["Ce fichier n'est pas une sauvegarde de Workout Manager."],
      });
    }
  });

  it("refuse une version de sauvegarde inconnue", () => {
    const result = parseBackup(backupOf([], { schemaVersion: BACKUP_SCHEMA_VERSION + 1 }));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors[0]).toContain("Version de sauvegarde non prise en charge");
  });

  it("refuse une séance mal formée en nommant sa position et le champ", () => {
    const broken = { ...sampleWorkout(), date: "hier" };
    const result = parseBackup(backupOf([sampleWorkout(), broken]));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors).toEqual([expect.stringMatching(/^Séance 2, date : /)]);
  });

  it("refuse une série invalide (répétitions négatives)", () => {
    const workout = sampleWorkout();
    const first = workout.items[0];
    if (first?.type !== "exercise") throw new Error("fixture");
    const [set] = first.sets;
    const broken = {
      ...workout,
      items: [{ ...first, sets: [{ ...set, reps: -1 }] }, ...workout.items.slice(1)],
    };
    const result = parseBackup(backupOf([broken]));
    expect(!result.ok && result.errors[0]).toMatch(/^Séance 1, items\.0\.sets\.0\.reps : /);
  });

  it("refuse un type d'élément inconnu", () => {
    const workout = sampleWorkout();
    const broken = { ...workout, items: [{ ...workout.items[0], type: "superset" }] };
    expect(parseBackup(backupOf([broken])).ok).toBe(false);
  });

  it("refuse une séance qui viole la règle des pauses, même bien formée", () => {
    const workout = sampleWorkout();
    const rest = workout.items[1];
    const restFirst = { ...workout, items: [rest, ...workout.items.filter((i) => i !== rest)] };
    const result = parseBackup(backupOf([restFirst]));
    expect(!result.ok && result.errors).toEqual([
      expect.stringContaining("Séance 1 : une pause ne peut pas ouvrir la séance"),
    ]);
  });

  it("n'importe rien si une seule séance est mauvaise (pas d'import partiel)", () => {
    const result = parseBackup(backupOf([sampleWorkout(), { id: "x" }]));
    expect(result.ok).toBe(false);
    expect(result).not.toHaveProperty("workouts");
  });
});

describe("importWorkouts", () => {
  const databases: WorkoutDatabase[] = [];
  afterEach(() => {
    for (const db of databases.splice(0)) db.close();
  });
  function setup() {
    const db = new WorkoutDatabase(uuid());
    databases.push(db);
    return new DexieWorkoutRepository(db);
  }

  it("sauvegarde puis restaure dans une base vide : sauvegarde → import → mêmes séances", async () => {
    const source = setup();
    const workouts = [sampleWorkout("2026-10-07"), sampleWorkout("2026-10-01")];
    for (const workout of workouts) await source.save(workout);

    const parsed = parseBackup(exportBackup(await source.list(), T1));
    if (!parsed.ok) throw new Error(parsed.errors.join("\n"));

    const target = setup();
    expect(await importWorkouts(target, parsed.workouts)).toEqual({
      added: 2,
      updated: 0,
      skipped: 0,
    });
    expect(await target.list()).toEqual(await source.list());
  });

  it("compte ajoutées, mises à jour et ignorées", async () => {
    const repository = setup();
    const unchanged = sampleWorkout();
    const outdated = { ...sampleWorkout(), name: "Ancienne version" };
    await repository.save(unchanged);
    await repository.save(outdated);

    const summary = await importWorkouts(repository, [
      unchanged,
      { ...outdated, name: "Nouvelle version", updatedAt: T1 },
      sampleWorkout(),
    ]);
    expect(summary).toEqual({ added: 1, updated: 1, skipped: 1 });
    expect((await repository.get(outdated.id))?.name).toBe("Nouvelle version");
  });

  it("rejouer deux fois la même sauvegarde ne change rien", async () => {
    const repository = setup();
    const workouts = [sampleWorkout()];
    await importWorkouts(repository, workouts);
    expect(await importWorkouts(repository, workouts)).toEqual({
      added: 0,
      updated: 0,
      skipped: 1,
    });
  });
});

describe("parseWorkoutDocument", () => {
  it("accepte un document de séance valide, comme un fichier de sauvegarde le ferait", () => {
    const workout = sampleWorkout();
    expect(parseWorkoutDocument(JSON.parse(JSON.stringify(workout)))).toEqual({
      ok: true,
      workout,
    });
  });

  it("refuse ce qui n'est pas une séance, sans lever d'exception", () => {
    for (const raw of [null, 42, "séance", [], {}, { id: "x" }]) {
      expect(parseWorkoutDocument(raw).ok).toBe(false);
    }
  });

  it("refuse une séance qui viole la règle des pauses, même bien formée", () => {
    const workout = sampleWorkout();
    const rest = workout.items[1];
    const restFirst = { ...workout, items: [rest, ...workout.items.filter((i) => i !== rest)] };
    const result = parseWorkoutDocument(restFirst);
    expect(!result.ok && result.errors.join(" ")).toContain(
      "une pause ne peut pas ouvrir la séance",
    );
  });

  it("refuse un type d'élément inconnu (un format plus récent que l'application)", () => {
    const workout = sampleWorkout();
    expect(
      parseWorkoutDocument({ ...workout, items: [{ ...workout.items[0], type: "superset" }] }).ok,
    ).toBe(false);
  });
});
