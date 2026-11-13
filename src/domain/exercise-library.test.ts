import { describe, expect, it } from "vitest";
import {
  APP_DEFAULTS,
  createLibraryExercise,
  overrideFrom,
  parseGlobalDefaults,
  parseLibraryEntry,
  parseLibraryExercise,
  SETTINGS_ID,
  resolveDefaults,
  seedExercise,
  variantSetValues,
  type ExerciseDefaults,
} from "./exercise-library";

const global: ExerciseDefaults = { ...APP_DEFAULTS, restSec: 90 };

describe("resolveDefaults", () => {
  it("prend le réglage de l'exercice, sinon le global, sinon celui de l'application", () => {
    expect(resolveDefaults(APP_DEFAULTS)).toEqual(APP_DEFAULTS);
    expect(resolveDefaults(global, { reps: 12 })).toEqual({ ...global, reps: 12 });
    expect(resolveDefaults(global, { reps: undefined })).toEqual(global);
  });
});

describe("overrideFrom", () => {
  it("ne garde que les écarts avec le global", () => {
    expect(overrideFrom(global, global)).toEqual({});
    expect(overrideFrom({ ...global, reps: 15, weight: 8 }, global)).toEqual({
      reps: 15,
      weight: 8,
    });
  });

  it("écrit « aucune pause » à 0 quand le global en a une", () => {
    const { restSec: _restSec, ...none } = global;
    expect(overrideFrom(none, global)).toEqual({ restSec: 0 });
    expect(resolveDefaults(global, { restSec: 0 }).restSec).toBe(0);
  });

  it("garde l'aller-retour : résoudre l'écart redonne l'exercice édité", () => {
    const edited: ExerciseDefaults = {
      ...global,
      unit: "lb",
      doubled: true,
      unilateral: true,
    };
    expect(resolveDefaults(global, overrideFrom(edited, global))).toEqual(edited);
  });
});

describe("seedExercise", () => {
  it("applique pause, unilatéral et première série", () => {
    const seeded = seedExercise(
      { name: "Élévation latérale" },
      { ...global, unilateral: true, reps: 12, weight: 6, doubled: true },
    );
    expect(seeded.exercise).toEqual({
      name: "Élévation latérale",
      restSec: 90,
      unilateral: true,
    });
    expect(seeded.doubled).toBe(true);
    expect(seeded.firstSet).toEqual({ reps: 12, weight: 6, unit: "kg", multiplier: 2 });
  });

  it("laisse la fiche d'un exercice de l'historique l'emporter, et l'historique décider des éléments", () => {
    const seeded = seedExercise({ name: "Curl", restSec: 60 }, global, false);
    expect(seeded.exercise).toMatchObject({ restSec: 60 });
    expect(seedExercise({ name: "Curl" }, { ...global, doubled: true }, false).doubled).toBe(false);
  });

  it("n'écrit pas de pause sans réglage, ni de pause à 0", () => {
    expect(seedExercise({ name: "Squat" }, APP_DEFAULTS).exercise).toEqual({ name: "Squat" });
    expect(seedExercise({ name: "Squat" }, { ...global, restSec: 0 }).exercise).toEqual({
      name: "Squat",
    });
  });
});

describe("lecture défensive", () => {
  it("retombe sur les valeurs de l'application pour une valeur absente ou invalide", () => {
    expect(parseGlobalDefaults(undefined)).toEqual(APP_DEFAULTS);
    expect(parseGlobalDefaults({ unit: "stone", reps: -3, weight: "lourd" })).toEqual(APP_DEFAULTS);
    expect(parseGlobalDefaults({ unit: "lb", reps: 10 })).toEqual({
      ...APP_DEFAULTS,
      unit: "lb",
      reps: 10,
    });
  });

  it("écarte un exercice illisible, répare un réglage abîmé", () => {
    expect(parseLibraryExercise({ id: "", name: "x" })).toBeNull();
    const exercise = createLibraryExercise({
      id: "1",
      now: "2026-10-11T10:00:00.000Z",
      name: "Pec fly",
      equipment: "Poulie",
      defaults: { reps: 12 },
    });
    expect(parseLibraryExercise(exercise)).toEqual(exercise);
    expect(parseLibraryExercise({ ...exercise, defaults: { reps: "x", unit: "kg" } })).toEqual({
      ...exercise,
      defaults: { unit: "kg" },
    });
  });

  it("ignore le pas du poids d'une bibliothèque d'avant sa suppression (ADR 0046)", () => {
    expect(parseGlobalDefaults({ unit: "kg", weightStep: 1.25, reps: 10 })).toEqual({
      ...APP_DEFAULTS,
      reps: 10,
    });
    const exercise = createLibraryExercise({
      id: "1",
      now: "2026-10-11T10:00:00.000Z",
      name: "Curl",
      defaults: { reps: 12 },
    });
    expect(
      parseLibraryExercise({ ...exercise, defaults: { reps: 12, weightStep: 0.5 } })?.defaults,
    ).toEqual({ reps: 12 });
  });
});

describe("variantes", () => {
  const now = "2026-10-11T10:00:00.000Z";

  it("se relisent avec l'exercice, sans clé vide", () => {
    const exercise = createLibraryExercise({
      id: "a",
      now,
      name: "Chest fly",
      variants: [
        { id: "v1", name: "Haute", cablePosition: 15, reps: undefined },
        { id: "v2", name: "Basse", weight: 7.5, restSec: 60 },
      ],
    });
    expect(exercise.variants?.[0]).toEqual({ id: "v1", name: "Haute", cablePosition: 15 });
    expect(parseLibraryExercise(exercise)).toEqual(exercise);
  });

  it("n'écrit pas de liste vide, et lit un exercice sans variantes", () => {
    const exercise = createLibraryExercise({ id: "a", now, name: "Squat", variants: [] });
    expect("variants" in exercise).toBe(false);
    expect(parseLibraryExercise(exercise)?.variants).toBeUndefined();
  });

  it("écarte une variante illisible sans perdre l'exercice ni les autres variantes", () => {
    const exercise = createLibraryExercise({ id: "a", now, name: "Chest fly" });
    const parsed = parseLibraryExercise({
      ...exercise,
      variants: [{ id: "v1", name: "Haute" }, { id: "", name: "x" }, { id: "v3", name: "  " }, 4],
    });
    expect(parsed?.variants).toEqual([{ id: "v1", name: "Haute" }]);
    expect(parseLibraryExercise({ ...exercise, variants: "oups" })?.variants).toBeUndefined();
  });

  it("variantSetValues : réglages de la variante, sinon ceux de l'exercice", () => {
    const defaults: ExerciseDefaults = { ...APP_DEFAULTS, reps: 12, weight: 10, doubled: true };
    expect(variantSetValues({ id: "v", name: "Haute" }, defaults)).toEqual({
      reps: 12,
      weight: 10,
      unit: "kg",
      multiplier: 2,
      label: "Haute",
    });
    expect(
      variantSetValues(
        { id: "v", name: "Basse", cablePosition: 3, reps: 15, weight: 0, restSec: 45 },
        defaults,
      ),
    ).toMatchObject({ reps: 15, weight: 0, label: "Basse", cablePositions: [3], restSec: 45 });
  });
});

describe("parseLibraryEntry", () => {
  const now = "2026-10-11T10:00:00.000Z";

  it("relit un exercice et un document de réglages", () => {
    const exercise = createLibraryExercise({ id: "a", now, name: "Squat" });
    expect(parseLibraryEntry("exercise", exercise)).toEqual({ kind: "exercise", doc: exercise });
    const settings = {
      id: SETTINGS_ID,
      defaults: { ...APP_DEFAULTS, reps: 12 },
      equipment: ["Barre"],
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    expect(parseLibraryEntry("settings", settings)).toEqual({ kind: "settings", doc: settings });
  });

  it("répare des réglages abîmés et refuse un document sans identifiant fixe ou d'une sorte inconnue", () => {
    const base = { createdAt: now, updatedAt: now };
    expect(
      parseLibraryEntry("settings", { ...base, id: SETTINGS_ID, defaults: { reps: "x" } }),
    ).toMatchObject({ doc: { defaults: APP_DEFAULTS, equipment: expect.any(Array) } });
    expect(parseLibraryEntry("settings", { ...base, id: "autre" })).toBeNull();
    expect(parseLibraryEntry("inconnue", {})).toBeNull();
    expect(parseLibraryEntry("exercise", null)).toBeNull();
  });
});
