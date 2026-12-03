import { describe, expect, it } from "vitest";
import { addVariant, type VariantToAdd } from "./add-variant";
import { APP_DEFAULTS } from "./exercise-library";
import { createExercise, createSet, createWorkout, finishWorkout } from "./operations";
import type { ExerciseItem, Workout, WorkoutSet } from "./workout";

const T0 = "2026-10-08T10:00:00.000Z";
const T1 = "2026-10-08T11:00:00.000Z";

const workout = (...items: ExerciseItem[]): Workout => ({
  ...createWorkout({ id: "w", date: "2026-10-08", now: T0 }),
  items,
});
const curl = (sets: Partial<WorkoutSet>[]) =>
  createExercise({
    id: "curl",
    now: T0,
    exercise: { name: "Élévation" },
    sets: sets.map((values, i) => createSet(`s${i}`, values)),
  });
const VARIANT_TO_ADD: VariantToAdd = {
  exercise: { name: "Élévation" },
  variant: { id: "v", name: "Assis", reps: 15, cablePosition: 4 },
  defaults: { ...APP_DEFAULTS, reps: 10, weight: 6, restSec: 60 },
  doubled: undefined,
  setId: "neuve",
  itemId: "item",
};
const itemsAfterAddingVariant = (to: Workout, change: Partial<VariantToAdd> = {}) => {
  const result = addVariant(to, { ...VARIANT_TO_ADD, ...change }, T1);
  if (!result.ok) throw new Error("refusé");
  return result.workout.items as ExerciseItem[];
};

describe("addVariant", () => {
  it("ajoute l'exercice avec la série quand il n'est pas dans la séance", () => {
    const [item] = itemsAfterAddingVariant(workout());
    expect(item).toMatchObject({
      id: "item",
      createdAt: T1,
      exercise: { name: "Élévation", restSec: 60 },
      sets: [
        { id: "neuve", reps: 15, weight: 6, label: "Assis", cablePositions: [4], multiplier: 1 },
      ],
    });
  });

  it("compte double un nouvel exercice quand l'historique ou les réglages le disent", () => {
    expect(itemsAfterAddingVariant(workout(), { doubled: true })[0]?.sets[0]?.multiplier).toBe(2);
    const defaults = { ...APP_DEFAULTS, doubled: true };
    expect(itemsAfterAddingVariant(workout(), { defaults })[0]?.sets[0]?.multiplier).toBe(2);
    expect(
      itemsAfterAddingVariant(workout(), { defaults, doubled: false })[0]?.sets[0]?.multiplier,
    ).toBe(1);
  });

  it("ajoute la série à la suite quand l'exercice est déjà là, sans casse ni accents", () => {
    const items = itemsAfterAddingVariant(workout(curl([{ reps: 8 }])), {
      exercise: { name: " elevation " },
    });
    expect(items).toHaveLength(1);
    expect(items[0]?.sets.map((set) => set.id)).toEqual(["s0", "neuve"]);
    expect(items[0]?.sets[1]).toMatchObject({ reps: 15, weight: 6, label: "Assis", done: false });
  });

  it("à la suite, garde l'unité et le multiplicateur de la dernière série", () => {
    const sets = [{ unit: "kg", multiplier: 1 } as const, { unit: "lb", multiplier: 2 } as const];
    const items = itemsAfterAddingVariant(workout(curl(sets)));
    expect(items[0]?.sets.at(-1)).toMatchObject({ unit: "lb", multiplier: 2 });
  });

  it("à la suite d'un exercice sans série, prend ceux des réglages", () => {
    const defaults = { ...APP_DEFAULTS, unit: "lb" as const, doubled: true };
    expect(itemsAfterAddingVariant(workout(curl([])), { defaults })[0]?.sets[0]).toMatchObject({
      unit: "lb",
      multiplier: 2,
    });
  });

  it("ne relie pas la série précédente (aucun enchaînement)", () => {
    expect(itemsAfterAddingVariant(workout(curl([{ restSec: 90 }])))[0]?.sets[0]?.restSec).toBe(90);
  });

  it("rend le refus d'une séance terminée", () => {
    expect(() => itemsAfterAddingVariant(finishWorkout(workout(), T0))).toThrow("refusé");
  });
});
