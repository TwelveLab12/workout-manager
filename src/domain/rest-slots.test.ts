import { describe, expect, it } from "vitest";
import { insertRestAfter, createExercise, createRest, createWorkout } from "./operations";
import { restSlots } from "./rest-slots";
import type { Workout, WorkoutItem } from "./workout";

const T = "2026-10-07T12:00:00.000Z";
const ex = (id: string) => createExercise({ id, now: T, exercise: { name: id } });
const rest = (id: string) => createRest({ id, now: T, durationSec: 60 });
const summary = (items: WorkoutItem[]) =>
  restSlots(items).map((s) => `${s.before.id}>${s.after.id}${s.taken ? " (pause)" : ""}`);

describe("restSlots", () => {
  it("est vide sans exercice ou avec un seul", () => {
    expect(restSlots([])).toEqual([]);
    expect(restSlots([ex("a")])).toEqual([]);
  });

  it("propose chaque enchaînement de deux exercices", () => {
    expect(summary([ex("a"), ex("b"), ex("c")])).toEqual(["a>b", "b>c"]);
  });

  it("marque les enchaînements qui ont déjà une pause", () => {
    expect(summary([ex("a"), rest("r"), ex("b"), ex("c")])).toEqual(["a>b (pause)", "b>c"]);
  });

  it("indique l'exercice après lequel insérer", () => {
    expect(restSlots([ex("a"), ex("b")]).map((s) => s.afterId)).toEqual(["a"]);
  });

  it("ne propose que des emplacements que le domaine accepte", () => {
    const base: Workout = {
      ...createWorkout({ id: "w", date: "2026-10-07", now: T }),
      items: [ex("a"), rest("r"), ex("b"), ex("c"), ex("d")],
    };
    for (const slot of restSlots(base.items)) {
      expect(insertRestAfter(base, slot.afterId, rest("n"), T).ok).toBe(!slot.taken);
    }
  });
});
