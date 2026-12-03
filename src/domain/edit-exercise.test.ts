import { describe, expect, it } from "vitest";
import { editExercise, isDoubled } from "./edit-exercise";
import { createExercise, createSet, createWorkout, finishWorkout } from "./operations";
import type { Workout } from "./workout";

const T0 = "2026-10-08T10:00:00.000Z";
const T1 = "2026-10-08T11:00:00.000Z";

const exercise = (multipliers: (1 | 2)[]) =>
  createExercise({
    id: "e",
    now: T0,
    exercise: { name: "Curl" },
    sets: multipliers.map((multiplier, i) => createSet(`s${i}`, { multiplier })),
  });
const workout = (multipliers: (1 | 2)[]): Workout => ({
  ...createWorkout({ id: "w", date: "2026-10-08", now: T0 }),
  items: [exercise(multipliers)],
});
const exerciseAfterEditing = (from: (1 | 2)[], doubled: boolean) => {
  const result = editExercise(
    workout(from),
    "e",
    { exercise: { name: "Curl marteau" }, doubled },
    T1,
  );
  if (!result.ok) throw new Error("refusé");
  const item = result.workout.items[0];
  if (item?.type !== "exercise") throw new Error("exercice attendu");
  return { name: item.exercise.name, multipliers: item.sets.map((set) => set.multiplier) };
};

describe("isDoubled", () => {
  it("demande que toutes les séries comptent double", () => {
    expect(isDoubled(exercise([2, 2]))).toBe(true);
    expect(isDoubled(exercise([2, 1]))).toBe(false);
    expect(isDoubled(exercise([]))).toBe(false);
  });
});

describe("editExercise", () => {
  it("change la fiche et garde les multiplicateurs quand l'option ne change pas", () => {
    expect(exerciseAfterEditing([2, 2], true)).toEqual({
      name: "Curl marteau",
      multipliers: [2, 2],
    });
    expect(exerciseAfterEditing([1, 1], false)).toEqual({
      name: "Curl marteau",
      multipliers: [1, 1],
    });
    // Des séries mélangées ne comptent pas comme « 2 éléments » : décocher ne les touche pas.
    expect(exerciseAfterEditing([2, 1], false)).toEqual({
      name: "Curl marteau",
      multipliers: [2, 1],
    });
  });

  it("règle toutes les séries quand l'option change", () => {
    expect(exerciseAfterEditing([1, 1], true).multipliers).toEqual([2, 2]);
    expect(exerciseAfterEditing([2, 2], false).multipliers).toEqual([1, 1]);
    expect(exerciseAfterEditing([2, 1], true).multipliers).toEqual([2, 2]);
  });

  it("regarde les séries de cet exercice, pas celles d'un autre", () => {
    const doubledFirst = { ...exercise([2]), id: "autre" };
    const result = editExercise(
      { ...workout([]), items: [doubledFirst, exercise([1, 1])] },
      "e",
      { exercise: { name: "Curl" }, doubled: true },
      T1,
    );
    expect(result).toMatchObject({
      ok: true,
      workout: { items: [{}, { sets: [{ multiplier: 2 }, { multiplier: 2 }] }] },
    });
  });

  it("accepte un exercice sans série", () => {
    expect(exerciseAfterEditing([], true)).toEqual({ name: "Curl marteau", multipliers: [] });
  });

  it("rend le refus du domaine : séance terminée, exercice inconnu", () => {
    const next = { exercise: { name: "Curl marteau" }, doubled: true };
    const ended = editExercise(finishWorkout(workout([1]), T0), "e", next, T1);
    expect(ended).toMatchObject({ ok: false, issues: [{ code: "workout-ended" }] });
    const unknown = editExercise(workout([1]), "zzz", next, T1);
    expect(unknown).toMatchObject({ ok: false, issues: [{ code: "item-not-found" }] });
  });
});
